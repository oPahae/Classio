import { route } from '../../lib/api';
import { query, withTransaction } from '../../lib/db';
import { id, text, ApiError } from '../../lib/validate';
import { dispatch } from '../../lib/mail';
function ensure(v) {
  if (!v) throw new ApiError(403, 'Accès refusé.');
}
async function groups(user, db) {
  const { role, centerId } = user;
  ensure(['teacher', 'student', 'director'].includes(role));
  if (!centerId) return [];
  const join =
    role === 'teacher'
      ? 'JOIN assignments a ON a.cohortId=g.id AND a.teacherId=?'
      : role === 'student'
        ? "JOIN enrollments a ON a.cohortId=g.id AND a.studentId=? AND a.state='Acceptée'"
        : '';
  const sql =
    'SELECT DISTINCT g.id,g.name,g.courseId,c.name AS course FROM cohorts g JOIN courses c ON c.id=g.courseId ' +
    join +
    ' WHERE g.centerId=? ORDER BY g.name';
  const params = join ? [user.id, centerId] : [centerId];
  return db ? (await db.query(sql, params))[0] : query(sql, params);
}
export default route({
  GET: async (req, res, u) => {
    res.setHeader('Cache-Control', 'no-store');
    const list = await groups(u),
      student = u.role === 'student';
    const items = list.length
      ? await query(
          'SELECT h.*,t.fullName,t.avatarMime FROM homework h JOIN users t ON h.teacherId=t.id WHERE h.cohortId IN (?) ORDER BY h.dueDay,h.id DESC',
          [list.map((g) => g.id)],
        )
      : [];
    const roster = items.length
      ? await query(
          "SELECT DISTINCT h.id, e.studentId,s.fullName,s.avatarMime,x.doneAt,c.answer,c.filename,c.submitted,c.feedback,c.grade,c.corrected,c.revision FROM homework h JOIN enrollments e ON e.cohortId=h.cohortId AND e.state='Acceptée' JOIN users s ON s.id=e.studentId LEFT JOIN homeworkDone x ON x.homeworkId=h.id AND x.studentId=e.studentId LEFT JOIN copies c ON c.homeworkId=h.id AND c.studentId=e.studentId WHERE h.id IN (?)" +
            (student ? ' AND e.studentId=?' : ''),
          [items.map((h) => h.id), ...(student ? [u.id] : [])],
        )
      : [];
    res.json({
      groups: list,
      items: items.map((h) => ({ ...h, roster: roster.filter((x) => x.id === h.id) })),
    });
  },
  POST: async (req, res, u) => {
    const { action, ...v } = req.body;
    const events = await withTransaction(async (db) => {
      const list = await groups(u, db);
      const h = v.id
        ? (await db.query('SELECT * FROM homework WHERE id=? FOR UPDATE', [id(v.id)]))[0][0]
        : null;
      const cohortId = h?.cohortId || id(v.cohortId);
      ensure((!v.id || h) && list.some((g) => g.id === cohortId));
      if (u.role === 'student') {
        ensure(h && action === 'done' && typeof v.done === 'boolean');
        if (
          !v.done &&
          (await db.query('SELECT 1 FROM copies WHERE homeworkId=? AND studentId=?', [h.id, u.id]))[0].length
        )
          throw new ApiError(400, 'Une copie a déjà été déposée.');
        await db.query(
          v.done
            ? 'INSERT IGNORE INTO homeworkDone(homeworkId,studentId) VALUES(?,?)'
            : 'DELETE FROM homeworkDone WHERE homeworkId=? AND studentId=?',
          [h.id, u.id],
        );
        return [];
      }
      ensure(u.role === 'teacher' && (!h || h.teacherId === u.id));
      if (action === 'remove' && h) {
        if ((await db.query('SELECT 1 FROM copies WHERE homeworkId=? LIMIT 1', [h.id]))[0].length)
          throw new ApiError(400, 'Ce devoir contient des copies et doit être conservé.');
        await db.query('DELETE FROM homework WHERE id=?', [h.id]);
        return [];
      }
      ensure(action === 'save');
      if (v.courseId) ensure(list.some((g) => g.id === cohortId && g.courseId === id(v.courseId)));
      await require('../../lib/groupStart').requireGroup(db, u.centerId, cohortId);
      const dueDay = text(v.dueDay, 'Échéance');
      if (
        !/^\d{4}-\d\d-\d\d$/.test(dueDay) ||
        !Number.isFinite(Date.parse(dueDay)) ||
        new Date(dueDay).toISOString().slice(0, 10) !== dueDay
      )
        throw new ApiError(400, 'Échéance invalide.');
      const row = {
        teacherId: u.id,
        cohortId,
        title: text(v.title, 'Titre', { max: 140 }),
        instructions: text(v.instructions, 'Consignes', { max: 6000 }),
        dueDay,
      };
      if (h) await db.query('UPDATE homework SET ? WHERE id=?', [row, h.id]);
      else await db.query('INSERT INTO homework SET ?', row);
      const [students] = await db.query(
        "SELECT DISTINCT studentId FROM enrollments WHERE cohortId=? AND state='Acceptée'",
        [cohortId],
      );
      return [
        [
          students.map((s) => s.studentId),
          h ? 'Devoir modifié' : 'Nouveau devoir',
          row.title + ' · ' + dueDay,
          '/homework',
        ],
      ];
    });
    res.json(await dispatch(events).catch(() => ({ failed: 1 })));
  },
});

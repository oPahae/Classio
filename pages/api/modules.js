import { route } from '../../lib/api';
import { getPool, withTransaction } from '../../lib/db';
import { check, groups, rows, questions, evaluate } from '../../lib/pedagogy';
import { text, id } from '../../lib/validate';
import { receive, sendBuffer } from '../../lib/files';
export const config = { api: { bodyParser: false, responseLimit: false } };
async function scope(db, u, v) {
  const list = await groups(db, u);
  const courses =
    u.role === 'director'
      ? await rows(db, 'SELECT id,name FROM courses WHERE centerId=? ORDER BY name', [u.centerId])
      : Array.from(new Map(list.map((g) => [g.courseId, { id: g.courseId, name: g.course }])).values());
  const courseId = v.courseId ? id(v.courseId) : courses[0]?.id;
  check(!courseId || courses.some((c) => c.id === courseId));
  const gs = list.filter((g) => g.courseId === courseId);
  const group = v.group ? id(v.group) : gs[0]?.id;
  check(!group || gs.some((g) => g.id === group));
  return { courses, courseId, groups: gs, group };
}
async function find(db, courseId, activityId) {
  const [a] = await rows(
    db,
    'SELECT a.id,a.title,a.kind,a.filename,a.questions,a.author,a.unitId FROM activities a JOIN units m ON m.id=a.unitId WHERE a.id=? AND m.courseId=? AND m.archived=0 AND a.archived=0',
    [id(activityId), courseId],
  );
  check(a);
  return a;
}
export default route({
  GET: async (req, res, u) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const db = getPool(),
      s = await scope(db, u, req.query),
      { courseId, group } = s;
    if (req.query.file) {
      const a = await find(db, courseId, req.query.file);
      check(a.filename);
      const [f] = await rows(db, 'SELECT content FROM activities WHERE id=?', [a.id]);
      return sendBuffer(req, res, {
        name: a.filename,
        buffer: f.content,
        inline: true,
        video: a.kind === 'Vidéo',
      });
    }
    const units = courseId
      ? await rows(db, 'SELECT * FROM units WHERE courseId=? AND archived=0 ORDER BY position,id', [courseId])
      : [];
    const activities = units.length
      ? await rows(
          db,
          'SELECT id,unitId,title,kind,filename,author,questions FROM activities WHERE unitId IN (?) AND archived=0 ORDER BY id',
          [units.map((m) => m.id)],
        )
      : [];
    for (const a of activities)
      if (a.questions)
        a.questions = JSON.parse(a.questions).map(({ prompt, options }) => ({ prompt, options }));
    const roster = group
      ? await rows(
          db,
          "SELECT DISTINCT u.id,u.fullName,u.avatarMime FROM enrollments e JOIN users u ON u.id=e.studentId WHERE e.cohortId=? AND e.state='Acceptée'" +
            (u.role === 'student' ? ' AND u.id=?' : '') +
            ' ORDER BY fullName',
          [group, ...(u.role === 'student' ? [u.id] : [])],
        )
      : [];
    const progress =
      roster.length && activities.length
        ? await rows(
            db,
            'SELECT * FROM completions WHERE cohortId=? AND studentId IN (?) AND activityId IN (?)',
            [group, roster.map((x) => x.id), activities.map((x) => x.id)],
          )
        : [];
    res.json({ ...s, units, activities, roster, progress });
  },
  POST: async (req, res, u) => {
    check(['teacher', 'student', 'director'].includes(u.role));
    const files = await receive(req, res, 'study'),
      v = req.body;
    const result = await withTransaction(async (db) => {
      const { courseId, group } = await scope(db, u, v);
      check(courseId && v.courseId);
      const action = v.action;
      if (u.role === 'student') {
        check(group && v.group && !files.length && ['attempt', 'read'].includes(action));
        const a = await find(db, courseId, v.activityId);
        let result = { score: 100 };
        if (a.kind === 'Quiz') {
          check(action === 'attempt');
          let answers;
          try {
            answers = JSON.parse(v.answers);
          } catch {
            check(false, 'Réponses invalides.');
          }
          result = evaluate(JSON.parse(a.questions), answers);
        } else check(action === 'read');
        await db.query(
          'INSERT INTO completions(activityId,studentId,cohortId,score) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE score=GREATEST(score,VALUES(score)),attempts=attempts+1',
          [a.id, u.id, group, result.score],
        );
        return result;
      }
      if (action === 'unit' && !v.unitId) {
        await db.query('INSERT INTO units SET ?', {
          courseId,
          author: u.id,
          title: text(v.title, 'Titre', { max: 160 }),
          description: text(v.description, 'Description', { required: false, max: 3000 }),
          position: id(v.position),
        });
        return {};
      }
      const [m] = await rows(db, 'SELECT * FROM units WHERE id=? AND courseId=? AND archived=0 FOR UPDATE', [
        id(v.unitId),
        courseId,
      ]);
      check(m);
      if (action === 'archiveActivity') {
        const a = await find(db, courseId, v.activityId);
        check(a.unitId === m.id && (u.role === 'director' || a.author === u.id));
        await db.query('UPDATE activities SET archived=1 WHERE id=?', [a.id]);
      } else if (action === 'unit' || action === 'archiveUnit') {
        check(u.role === 'director' || m.author === u.id);
        if (action === 'archiveUnit') {
          check(
            u.role === 'director' ||
              !(
                await rows(db, 'SELECT id FROM activities WHERE unitId=? AND author<>? AND archived=0', [
                  m.id,
                  u.id,
                ])
              ).length,
            'Seule la direction peut retirer ce module partagé.',
          );
          await db.query('UPDATE units SET archived=1 WHERE id=?', [m.id]);
        } else
          await db.query('UPDATE units SET title=?,description=?,position=? WHERE id=?', [
            text(v.title, 'Titre', { max: 160 }),
            text(v.description, 'Description', { required: false, max: 3000 }),
            id(v.position),
            m.id,
          ]);
      } else {
        const activity = { author: u.id, unitId: m.id, title: text(v.title, 'Titre', { max: 160 }) };
        if (action === 'quiz') {
          let q;
          try {
            q = JSON.parse(v.questions);
          } catch {
            check(false, 'Quiz invalide.');
          }
          activity.kind = 'Quiz';
          activity.questions = JSON.stringify(questions(q));
        } else {
          const f = files[0];
          check(
            action === 'file' &&
              files.length === 1 &&
              ['mp4', 'mp3', 'm4a', 'ogg', 'pdf', 'webm'].includes(f.extension),
            'Choisissez une vidéo, un audio ou un PDF.',
          );
          Object.assign(activity, {
            kind: f.extension === 'pdf' ? 'PDF' : ['mp4', 'webm'].includes(f.extension) ? 'Vidéo' : 'Audio',
            filename: f.originalName,
            content: f.buffer,
          });
        }
        await db.query('INSERT INTO activities SET ?', activity);
      }
      return {};
    });
    res.json(result);
  },
});

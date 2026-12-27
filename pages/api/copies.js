import { route } from '../../lib/api';
import { withTransaction, getPool } from '../../lib/db';
import { check, groups, rows } from '../../lib/pedagogy';
import { text, id } from '../../lib/validate';
import { receive, sendBuffer } from '../../lib/files';
import { dispatch } from '../../lib/mail';
export const config = { api: { bodyParser: false, responseLimit: false } };
async function access(db, u, v, lock) {
  const sid = u.role === 'student' ? u.id : id(v.studentId);
  const [h] = await rows(
    db,
    "SELECT h.*,a.teacherId currentTeacher FROM homework h JOIN assignments a ON a.cohortId=h.cohortId JOIN enrollments e ON e.cohortId=h.cohortId AND e.state='Acceptée' WHERE h.id=? AND e.studentId=?" +
      (lock ? ' FOR UPDATE' : ''),
    [id(v.homeworkId), sid],
  );
  check(h && (await groups(db, u, h.cohortId)).length);
  return { sid, h };
}
export default route({
  GET: async (req, res, u) => {
    const db = getPool(),
      { sid, h } = await access(db, u, req.query, false);
    const [f] = await rows(
      db,
      'SELECT filename name,content FROM copies WHERE homeworkId=? AND studentId=?',
      [h.id, sid],
    );
    check(f?.name);
    res.setHeader('Cache-Control', 'private, no-store');
    sendBuffer(req, res, { name: f.name, buffer: f.content, inline: false });
  },
  POST: async (req, res, u) => {
    check(['student', 'teacher'].includes(u.role));
    const files = await receive(req, res, 'study'),
      v = req.body;
    const event = await withTransaction(async (db) => {
      const { sid, h } = await access(db, u, v, true);
      const [old] = await rows(
        db,
        'SELECT revision,corrected FROM copies WHERE homeworkId=? AND studentId=? FOR UPDATE',
        [h.id, sid],
      );
      check(Number(v.revision) === (old?.revision || 0), 'La copie a changé. Actualisez la page.');
      if (u.role === 'student') {
        check(!old?.corrected, 'Cette copie est déjà corrigée.');
        const answer = text(v.answer, 'Réponse', { max: 12000, required: false });
        check(files.length <= 1 && (answer || files.length), 'Ajoutez une réponse ou un fichier.');
        const data = {
          answer,
          revision: (old?.revision || 0) + 1,
          submitted: new Date(),
          filename: files[0]?.originalName || null,
          content: files[0]?.buffer || null,
        };
        if (old) await db.query('UPDATE copies SET ? WHERE homeworkId=? AND studentId=?', [data, h.id, sid]);
        else await db.query('INSERT INTO copies SET ?', { ...data, homeworkId: h.id, studentId: sid });
        await db.query('INSERT IGNORE INTO homeworkDone(homeworkId,studentId) VALUES (?,?)', [h.id, sid]);
        return [[h.currentTeacher], 'Copie déposée', h.title, '/homework'];
      }
      check(old && h.currentTeacher === u.id && !files.length);
      const feedback = text(v.feedback, 'Correction', { max: 6000 });
      const grade = v.grade === '' ? null : Number(v.grade);
      check(
        grade === null || (/^\d{1,2}(\.\d{1,2})?$/.test(v.grade) && grade <= 20),
        'La note doit être comprise entre 0 et 20.',
      );
      await db.query(
        'UPDATE copies SET feedback=?,grade=?,corrected=UTC_TIMESTAMP(),reviewer=?,revision=revision+1 WHERE homeworkId=? AND studentId=?',
        [feedback, grade, u.id, h.id, sid],
      );
      return [[sid], 'Devoir corrigé', h.title, '/homework'];
    });
    await dispatch([event]).catch(() => {});
    res.json({ ok: true });
  },
});

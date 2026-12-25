import { route } from '../../lib/api';
import { issue, verify, status } from '../../lib/checkin';
import { check } from '../../lib/pedagogy';
import { queryOne } from '../../lib/db';
import { mutate } from '../../lib/school';
import { id } from '../../lib/validate';
import QRCode from 'qrcode';
export default route({
  GET: async (req, res, u) => {
    check(u.role === 'student' && u.centerId);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({
      image: await QRCode.toDataURL(issue(u), { width: 320, margin: 4, color: { dark: '#073e32' } }),
    });
  },
  POST: async (req, res, u) => {
    check(['teacher', 'director'].includes(u.role));
    const sid = verify(req.body.token, u.centerId),
      lessonId = id(req.body.lessonId);
    const l = await queryOne(
      "SELECT l.*,s.fullName FROM lessons l JOIN enrollments e ON e.cohortId=l.cohortId AND e.state='Acceptée' JOIN users s ON s.id=e.studentId WHERE l.id=? AND l.centerId=? AND e.studentId=?",
      [lessonId, u.centerId, sid],
    );
    check(l && (u.role === 'director' || u.id === l.teacherId), 'Étudiant ou séance hors de votre groupe.');
    const state = status(l);
    const old = await queryOne('SELECT state FROM attendance WHERE lessonId=? AND studentId=?', [
      lessonId,
      sid,
    ]);
    check(!old, 'Présence déjà renseignée. Utilisez la feuille pour la modifier.');
    await mutate(u, { k: 'roll', input: { lessonId, items: [{ studentId: sid, before: null, state }] } });
    res.json({ name: l.fullName, state });
  },
});

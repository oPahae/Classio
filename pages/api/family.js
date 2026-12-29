import { route, ApiError } from '../../lib/api';
import { query, queryOne } from '../../lib/db';
import { family, ticket } from '../../lib/family';
import { setAuthCookie } from '../../lib/auth';
import { hit } from '../../lib/rateLimit';
import { load } from '../../lib/finance';
import { id, email } from '../../lib/validate';
import { check } from '../../lib/pedagogy';
import bcrypt from 'bcrypt';
const dummy = bcrypt.hashSync('classio-parent', 12);
async function current(req) {
  const p = await family(req);
  if (!p) throw new ApiError(401, 'Connectez-vous à votre espace parent.');
  return p;
}
export default route({
  POST: {
    public: true,
    handler: async (req, res) => {
      const v = req.body;
      if (v.action === 'login') {
        const address = email(v.email);
        if (!hit('family:' + req.socket.remoteAddress + ':' + address, 8, 900000).allowed)
          throw new ApiError(429, 'Réessayez dans 15 minutes.');
        const row = await queryOne(
          "SELECT a.* FROM familyAccounts a JOIN parents p ON p.id=a.parentId JOIN centers c ON c.id=p.centerId WHERE a.login=? AND a.enabled=1 AND c.state='Actif'",
          [address],
        );
        const valid = await bcrypt.compare(String(v.password || ''), row?.passwordHash || dummy);
        if (!valid || !row) throw new ApiError(401, 'Adresse ou mot de passe incorrect.');
        setAuthCookie(res, ticket(row));
        return res.json({ redirect: '/family' });
      }
      const parent = await current(req);
      check(v.action === 'read');
      await query(
        'UPDATE familyLetters SET opened=COALESCE(opened,UTC_TIMESTAMP()) WHERE id=? AND parentId=?',
        [id(v.id), parent.id],
      );
      res.json({ ok: true });
    },
  },
  GET: {
    public: true,
    handler: async (req, res) => {
      res.setHeader('Cache-Control', 'private, no-store');
      const p = await current(req);
      const children = await query(
        "SELECT s.id,s.fullName FROM kin k JOIN users s ON s.id=k.studentId AND s.centerId=k.centerId WHERE k.parentId=? AND k.centerId=? AND s.role='student' ORDER BY s.fullName",
        [p.id, p.centerId],
      );
      const letters = await query(
        'SELECT id,subject,body,sent,opened FROM familyLetters WHERE parentId=? ORDER BY id DESC',
        [p.id],
      );
      const childId = req.query.child ? id(req.query.child) : children[0]?.id;
      if (!childId) return res.json({ children, letters });
      check(children.some((x) => x.id === childId));
      const params = [childId, p.centerId];
      const [attendance, results, homework, money] = await Promise.all([
        query(
          'SELECT l.dayDate,l.starts,c.name,a.state FROM attendance a JOIN lessons l ON l.id=a.lessonId JOIN cohorts g ON g.id=l.cohortId JOIN courses c ON c.id=g.courseId WHERE a.studentId=? AND a.centerId=? ORDER BY l.dayDate DESC,l.starts DESC',
          params,
        ),
        query(
          "SELECT x.name,x.dayDate,x.scale,r.score,r.note,c.name course FROM results r JOIN exams x ON x.id=r.examId JOIN cohorts g ON g.id=x.cohortId JOIN courses c ON c.id=g.courseId WHERE r.studentId=? AND r.centerId=? AND r.state='Publiée' ORDER BY x.dayDate DESC",
          params,
        ),
        query(
          "SELECT DISTINCT h.id,h.title,h.instructions,h.dueDay,c.name course,d.doneAt,k.submitted,k.grade,k.feedback FROM homework h JOIN cohorts g ON g.id=h.cohortId JOIN courses c ON c.id=g.courseId JOIN enrollments e ON e.cohortId=g.id LEFT JOIN homeworkDone d ON d.homeworkId=h.id AND d.studentId=e.studentId LEFT JOIN copies k ON k.homeworkId=h.id AND k.studentId=e.studentId WHERE e.studentId=? AND e.centerId=? AND e.state IN ('Acceptée','Terminée') ORDER BY h.dueDay DESC",
          params,
        ),
        load({ role: 'student', id: childId, centerId: p.centerId }),
      ]);
      const bills = money.bills
        .filter((b) => b.id)
        .map(({ id, courseName, due, dues }) => ({ id, courseName, due, dues }));
      res.json({ children, letters, childId, attendance, results, homework, bills });
    },
  },
});

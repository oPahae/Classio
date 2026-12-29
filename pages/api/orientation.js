import { route } from '../../lib/api';
import { query } from '../../lib/db';
import { id } from '../../lib/validate';
import { check } from '../../lib/pedagogy';
export default route({
  GET: {
    roles: ['director'],
    handler: async (req, res, u) => {
      res.setHeader('Cache-Control', 'private, no-store');
      const student = id(req.query.student),
        course = id(req.query.course);
      check(
        (
          await query("SELECT id FROM users WHERE id=? AND role='student' AND centerId=?", [
            student,
            u.centerId,
          ])
        ).length,
      );
      const tests = await query(
        'SELECT s.id,s.sent,s.total,s.band,p.id paperId,p.courseId,p.title,c.name course FROM levelScripts s JOIN levelPapers p ON p.id=s.paperId LEFT JOIN courses c ON c.id=p.courseId WHERE p.centerId=? AND s.studentId=? ORDER BY (p.courseId=?) DESC,s.sent DESC',
        [u.centerId, student, course],
      );
      const links = await query(
        "SELECT t.paperId,t.band,g.name FROM levelTargets t JOIN cohorts g ON g.id=t.cohortId WHERE g.centerId=? AND g.courseId=? AND g.state='Actif' AND g.lastDay>=? AND g.capacity>(SELECT COUNT(DISTINCT studentId) FROM enrollments WHERE cohortId=g.id AND state='Acceptée')",
        [u.centerId, course, new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' })],
      );
      res.json(
        tests.map((t) => ({
          ...t,
          suggestions: links.filter((l) => l.paperId === t.paperId && l.band === t.band).map((l) => l.name),
        })),
      );
    },
  },
});

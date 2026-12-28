import { route } from '../../lib/api';
import { query } from '../../lib/db';
import { check } from '../../lib/pedagogy';
export default route({
  GET: {
    roles: ['super_admin'],
    handler: async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const month = req.query.month || '';
      check(!month || /^\d{4}-(0[1-9]|1[0-2])$/.test(month), 'Mois invalide.');
      const period = (column) => (month ? ' AND DATE_FORMAT(' + column + ",'%Y-%m')='" + month + "'" : '');
      const [centers, courses, teachers, entries, attendance, results, hours, cash, expenses, paid, quiz] =
        await Promise.all([
          query('SELECT id,name FROM centers ORDER BY name'),
          query('SELECT id,centerId,name FROM courses ORDER BY name'),
          query("SELECT id,centerId,fullName name FROM users WHERE role='teacher' ORDER BY name"),
          query(
            "SELECT e.centerId,e.courseId,a.teacherId,COUNT(*) enrolled,SUM(e.state='Abandonnée') dropped FROM enrollments e LEFT JOIN assignments a ON a.cohortId=e.cohortId WHERE e.state IN ('Acceptée','Terminée','Abandonnée') AND COALESCE(e.transferred,0)=0" +
              period('e.registered') +
              ' GROUP BY e.centerId,e.courseId,a.teacherId',
          ),
          query(
            "SELECT l.centerId,g.courseId,l.teacherId,COUNT(*) marks,SUM(t.state IN ('Présent','En retard')) present FROM attendance t JOIN lessons l ON l.id=t.lessonId JOIN cohorts g ON g.id=l.cohortId WHERE l.state<>'Annulée'" +
              period('l.dayDate') +
              ' GROUP BY l.centerId,g.courseId,l.teacherId',
          ),
          query(
            "SELECT e.centerId,g.courseId,a.teacherId,SUM(20*r.score/e.scale*e.weight) points,SUM(e.weight) weights FROM results r JOIN exams e ON e.id=r.examId JOIN cohorts g ON g.id=e.cohortId LEFT JOIN assignments a ON a.cohortId=g.id WHERE r.state='Publiée' AND e.scale>0" +
              period('e.dayDate') +
              ' GROUP BY e.centerId,g.courseId,a.teacherId',
          ),
          query(
            "SELECT l.centerId,g.courseId,l.teacherId,SUM(TIME_TO_SEC(TIMEDIFF(l.ends,l.starts))/60) minutes FROM lessons l JOIN cohorts g ON g.id=l.cohortId WHERE l.state='Terminée' AND l.teacherPresent=1" +
              period('l.dayDate') +
              ' GROUP BY l.centerId,g.courseId,l.teacherId',
          ),
          query(
            "SELECT e.centerId,e.courseId,a.teacherId,SUM(IF(x.kind='payment',x.amount,-x.amount)) revenue FROM ledger x JOIN bills b ON b.id=x.billId JOIN enrollments e ON e.id=b.enrollmentId LEFT JOIN assignments a ON a.cohortId=e.cohortId WHERE x.kind IN ('payment','refund')" +
              period('x.dayDate') +
              ' GROUP BY e.centerId,e.courseId,a.teacherId',
          ),
          query(
            'SELECT centerId,SUM(amount) expenses FROM costs WHERE 1=1' +
              period('dayDate') +
              ' GROUP BY centerId',
          ),
          query(
            'SELECT l.centerId,g.courseId,l.teacherId,SUM(p.amount) paid FROM (SELECT amount,paid,lessonId FROM sharePayments UNION ALL SELECT amount,paid,lessonId FROM earnings WHERE paid IS NOT NULL) p JOIN lessons l ON l.id=p.lessonId JOIN cohorts g ON g.id=l.cohortId WHERE 1=1' +
              period('p.paid') +
              ' GROUP BY l.centerId,g.courseId,l.teacherId',
          ),
          query(
            "SELECT g.centerId,g.courseId,b.teacherId,SUM(x.score) quizPoints,COUNT(*) quizzes FROM completions x JOIN activities t ON t.id=x.activityId JOIN units m ON m.id=t.unitId JOIN cohorts g ON g.id=x.cohortId LEFT JOIN assignments b ON b.cohortId=g.id WHERE t.kind='Quiz' AND t.archived=0 AND m.archived=0" +
              period('x.updatedAt') +
              ' GROUP BY g.centerId,g.courseId,b.teacherId',
          ),
        ]);
      res.json({
        centers,
        courses,
        teachers,
        rows: [...entries, ...attendance, ...results, ...hours, ...cash, ...expenses, ...paid, ...quiz],
      });
    },
  },
});

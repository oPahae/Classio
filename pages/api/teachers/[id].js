import { route } from '../../../lib/api';
import { query, queryOne } from '../../../lib/db';
import { avatarUrl } from '../../../lib/auth';
import { ApiError, id as parseId } from '../../../lib/validate';

export default route({
  GET: {
    roles: ['student', 'teacher'],
    handler: async (req, res, user) => {
      const teacherId = parseId(req.query.id, 'Professeur');
      if (user.role === 'teacher' && user.id !== teacherId) throw new ApiError(403, 'Accès refusé.');
      if(user.role==='student'&&!await queryOne('SELECT id FROM subscriptions WHERE studentId=? AND teacherId=?',[user.id,teacherId]))throw new ApiError(403,'Accès refusé.')
      const teacher = await queryOne(
        `SELECT u.id, u.fullName, u.avatarMime, u.updatedAt, tp.specialty, tp.bio
         FROM users u JOIN teacherProfiles tp ON tp.userId = u.id
         WHERE u.id = ? AND u.role = 'teacher'`,
        [teacherId]
      );
      if (!teacher) throw new ApiError(404, 'Professeur introuvable.');
      const summary = await queryOne('SELECT AVG(rating) AS average, COUNT(*) AS total FROM reviews WHERE teacherId = ?', [teacherId]);
      const distributionRows = await query(
        'SELECT rating, COUNT(*) AS total FROM reviews WHERE teacherId = ? GROUP BY rating',
        [teacherId]
      );
      const distribution = [0, 0, 0, 0, 0];
      distributionRows.forEach((row) => {
        distribution[row.rating - 1] = Number(row.total);
      });
      const reviewRows = await query(
        `SELECT r.id, r.studentId, r.rating, r.comment, r.createdAt, r.updatedAt, u.fullName, u.avatarMime, u.updatedAt AS userUpdatedAt
         FROM reviews r JOIN users u ON u.id = r.studentId
         WHERE r.teacherId = ?
         ORDER BY r.updatedAt DESC
         LIMIT 100`,
        [teacherId]
      );
      const subscribers = await queryOne("SELECT COUNT(*) AS total FROM subscriptions WHERE teacherId = ? AND status = 'active'", [teacherId]);
      let subscription = 'none';
      if (user.role === 'student') {
        const row = await queryOne('SELECT status FROM subscriptions WHERE studentId = ? AND teacherId = ?', [user.id, teacherId]);
        if (row) subscription = row.status;
      }
      res.status(200).json({
        teacher: {
          id: teacher.id,
          fullName: teacher.fullName,
          specialty: teacher.specialty,
          bio: teacher.bio,
          avatarUrl: avatarUrl(teacher.id, teacher.avatarMime, teacher.updatedAt),
          ratingAvg: summary.average ? Number(Number(summary.average).toFixed(2)) : 0,
          ratingCount: Number(summary.total),
          subscribers: Number(subscribers.total),
          distribution,
          subscription,
          isSubscribed: subscription === 'active'
        },
        reviews: reviewRows.map((row) => ({
          id: row.id,
          studentId: row.studentId,
          studentName: row.fullName,
          studentAvatarUrl: avatarUrl(row.studentId, row.avatarMime, row.userUpdatedAt),
          rating: row.rating,
          comment: row.comment,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          isMine: row.studentId === user.id
        }))
      });
    }
  }
});

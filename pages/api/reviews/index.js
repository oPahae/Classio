import { route } from '../../../lib/api';
import { query, queryOne } from '../../../lib/db';
import { avatarUrl } from '../../../lib/auth';
import { isSubscribed } from '../../../lib/queries';
import { notify } from '../../../lib/notify';
import { ApiError, id as parseId, text } from '../../../lib/validate';

export default route({
  GET: {
    roles: ['student'],
    handler: async (req, res, user) => {
      const rows = await query(
        `SELECT r.id, r.teacherId, r.rating, r.comment, r.createdAt, r.updatedAt, u.fullName, u.avatarMime, u.updatedAt AS userUpdatedAt, tp.specialty,
                EXISTS(SELECT 1 FROM subscriptions s WHERE s.studentId = r.studentId AND s.teacherId = r.teacherId AND s.status = 'active') AS isSubscribed
         FROM reviews r JOIN users u ON u.id = r.teacherId JOIN teacherProfiles tp ON tp.userId = u.id
         WHERE r.studentId = ? ORDER BY r.updatedAt DESC`,
        [user.id]
      );
      res.status(200).json({
        reviews: rows.map((row) => ({
          id: row.id,
          teacherId: row.teacherId,
          teacherName: row.fullName,
          specialty: row.specialty,
          teacherAvatarUrl: avatarUrl(row.teacherId, row.avatarMime, row.userUpdatedAt),
          rating: row.rating,
          comment: row.comment,
          updatedAt: row.updatedAt,
          isSubscribed: Boolean(row.isSubscribed)
        }))
      });
    }
  },
  POST: {
    roles: ['student'],
    handler: async (req, res, user) => {
      const body = req.body || {};
      const teacherId = parseId(body.teacherId, 'Professeur');
      const rating = Number(body.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ApiError(400, 'La note doit être comprise entre 1 et 5.');
      const comment = text(body.comment, 'Le commentaire', { max: 1000, required: false });
      if (!(await isSubscribed(user.id, teacherId))) {
        throw new ApiError(403, 'Vous devez faire partie de son groupe pour l\'évaluer.');
      }
      const existing = await queryOne('SELECT id FROM reviews WHERE studentId = ? AND teacherId = ?', [user.id, teacherId]);
      await query(
        `INSERT INTO reviews (studentId, teacherId, rating, comment) VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment)`,
        [user.id, teacherId, rating, comment || null]
      );
      await notify([teacherId], {
        type: 'review',
        title: existing ? 'Évaluation modifiée' : 'Nouvelle évaluation',
        body: `${user.fullName} vous a attribué ${rating}/5.`,
        link: '/teacher/profile'
      });
      res.status(existing ? 200 : 201).json({ ok: true });
    }
  },
  DELETE: {
    roles: ['student'],
    handler: async (req, res, user) => {
      const teacherId = parseId(req.query.teacherId, 'Professeur');
      await query('DELETE FROM reviews WHERE studentId = ? AND teacherId = ?', [user.id, teacherId]);
      res.status(200).json({ ok: true });
    }
  }
});

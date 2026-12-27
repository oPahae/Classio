import { route } from '../../../lib/api';
import { query, queryOne } from '../../../lib/db';
import { avatarUrl } from '../../../lib/auth';
import { notify, emitTo } from '../../../lib/notify';
import { ApiError, id as parseId } from '../../../lib/validate';

export default route({
  GET: {
    roles: ['student'],
    handler: async (req, res, user) => {
      const rows = await query(
        `SELECT u.id, u.fullName, u.avatarMime, u.updatedAt, tp.specialty, tp.bio, s.status, s.createdAt AS requestedAt, s.respondedAt,
                COALESCE(r.average, 0) AS ratingAvg, COALESCE(r.total, 0) AS ratingCount,
                (SELECT COUNT(*) FROM messages m JOIN conversations c ON c.id = m.conversationId
                 WHERE c.studentId = s.studentId AND c.teacherId = s.teacherId AND m.senderId = s.teacherId AND m.readAt IS NULL) AS unread,
                (SELECT COUNT(*) FROM meetings mt WHERE mt.teacherId = s.teacherId AND EXISTS(SELECT 1 FROM members mb WHERE mb.cohortId=mt.cohortId AND mb.studentId=s.studentId AND mb.teacherId=s.teacherId) AND mt.status = 'live') AS liveMeetings
         FROM subscriptions s
         JOIN users u ON u.id = s.teacherId
         JOIN teacherProfiles tp ON tp.userId = u.id
         LEFT JOIN (SELECT teacherId, AVG(rating) AS average, COUNT(*) AS total FROM reviews GROUP BY teacherId) r ON r.teacherId = u.id
         WHERE s.studentId = ?
         ORDER BY s.id DESC`,
        [user.id]
      );
      const format = (row) => ({
        id: row.id,
        fullName: row.fullName,
        specialty: row.specialty,
        bio: row.bio,
        avatarUrl: avatarUrl(row.id, row.avatarMime, row.updatedAt),
        subscribedAt: row.respondedAt || row.requestedAt,
        requestedAt: row.requestedAt,
        respondedAt: row.respondedAt,
        ratingAvg: Number(Number(row.ratingAvg).toFixed(2)),
        ratingCount: Number(row.ratingCount),
        unread: Number(row.unread),
        liveMeetings: Number(row.liveMeetings)
      });
      res.status(200).json({
        teachers: rows.filter((row) => row.status === 'active').map(format),
        pending: rows.filter((row) => row.status === 'pending').map(format),
        rejected: rows.filter((row) => row.status === 'rejected').map(format)
      });
    }
  },
});

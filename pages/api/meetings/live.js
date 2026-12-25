import { route } from '../../../lib/api';
import { query } from '../../../lib/db';

export default route({
  GET: {
    roles: ['student'],
    handler: async (req, res, user) => {
      const meetings = await query(
        `SELECT m.id, m.title, m.description, m.code, m.startedAt, m.teacherId, u.avatarMime,u.fullName AS teacherName
         FROM meetings m
         JOIN members s ON s.teacherId = m.teacherId AND s.studentId = ? AND s.cohortId=m.cohortId
         JOIN users u ON u.id = m.teacherId
         WHERE m.status = 'live' ORDER BY m.startedAt DESC`,
        [user.id],
      );
      res.status(200).json({ meetings });
    },
  },
});

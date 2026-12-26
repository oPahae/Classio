import { route } from '../../../lib/api';
import { query } from '../../../lib/db';
import { formatMessages } from '../../../lib/formatMessages';
import { id } from '../../../lib/validate';

export default route({
  GET: {
    roles: ['teacher', 'student'],
    handler: async (req, res, user) => {
      const peer = user.role === 'teacher' ? 'c.studentId' : 'c.teacherId';
      const owner = user.role === 'teacher' ? 'c.teacherId' : 'c.studentId';
      const before = req.query.before ? id(req.query.before) : null;
      const term = String(req.query.q || '')
        .trim()
        .slice(0, 150);
      const rows = await query(
        `SELECT m.*, f.favorite, u.fullName, u.id AS peerId
         FROM messageFlags f JOIN messages m ON m.id=f.messageId
         JOIN conversations c ON c.id=m.conversationId
         JOIN subscriptions s ON s.studentId=c.studentId AND s.teacherId=c.teacherId AND s.status='active'
         JOIN users u ON u.id=${peer}
         WHERE f.userId=? AND ${owner}=? AND f.favorite=1 AND f.hidden=0 AND m.deletedAt IS NULL
         ${before ? 'AND m.id < ?' : ''}
         ${term ? 'AND (LOCATE(?,m.body)>0 OR LOCATE(?,u.fullName)>0 OR EXISTS (SELECT 1 FROM messageAttachments a WHERE a.messageId=m.id AND LOCATE(?,a.originalName)>0))' : ''}
         ORDER BY m.id DESC LIMIT 31`,
        [user.id, user.id, ...(before ? [before] : []), ...(term ? [term, term, term] : [])],
      );
      const items = await formatMessages(rows.slice(0, 30), user.id);
      res.json({
        messages: items.map((m, i) => ({ ...m, peerId: rows[i].peerId, fullName: rows[i].fullName })),
        hasMore: rows.length > 30,
      });
    },
  },
});

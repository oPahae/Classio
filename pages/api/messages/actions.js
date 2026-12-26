import { route } from '../../../lib/api';
import { withTransaction } from '../../../lib/db';
import { ApiError, id } from '../../../lib/validate';
export default route({
  POST: {
    roles: ['teacher', 'student'],
    handler: async (req, res, u) => {
      const { action, value } = req.body;

      const data = await withTransaction(async (db) => {
        let cid = req.body.conversationId;
        if (!cid && action === 'archive') {
          const peer = id(req.body.peerId);
          const pair = u.role === 'teacher' ? [peer, u.id] : [u.id, peer];
          const [[s]] = await db.query(
            "SELECT studentId FROM subscriptions WHERE studentId=? AND teacherId=? AND status='active'",
            pair,
          );
          if (!s) throw new ApiError(403, 'Conversation inaccessible.');
          await db.query('INSERT IGNORE INTO conversations(studentId,teacherId) VALUES (?,?)', pair);
          cid = (await db.query('SELECT id FROM conversations WHERE studentId=? AND teacherId=?', pair))[0][0].id;
        }
        cid = id(cid);
        const [[c]] = await db.query(
          "SELECT c.* FROM conversations c JOIN subscriptions s ON c.studentId=s.studentId AND c.teacherId=s.teacherId AND s.status='active' WHERE c.id=? AND ? IN (c.studentId,c.teacherId) FOR UPDATE",
          [cid, u.id],
        );
        if (!c) throw new ApiError(403, 'Conversation inaccessible.');
        const change = { conversationId: cid, action, value: !!value };
        if (action === 'archive' || action === 'clear') {
          if (action === 'clear')
            await db.query(
              'INSERT INTO messageFlags(userId,messageId,hidden) SELECT ?,id,1 FROM messages WHERE conversationId=? ON DUPLICATE KEY UPDATE hidden=1,favorite=0',
              [u.id, cid],
            );
          await db.query(
            action === 'archive' && value
              ? 'INSERT IGNORE INTO chatArchive(userId,conversationId) VALUES (?,?)'
              : 'DELETE FROM chatArchive WHERE userId=? AND conversationId=?',
            [u.id, cid],
          );
          return change;
        }
        const mid = id(req.body.messageId);
        const [[m]] = await db.query(
          'SELECT m.senderId,m.deletedAt FROM messages m LEFT JOIN messageFlags f ON f.messageId=m.id AND f.userId=? WHERE m.id=? AND m.conversationId=? AND COALESCE(f.hidden,0)=0 FOR UPDATE',
          [u.id, mid, cid],
        );
        if (!m) throw new ApiError(404, 'Message introuvable.');
        if (m.deletedAt && action !== 'hide') throw new ApiError(400, 'Ce message a été supprimé.');
        if (action === 'everyone') {
          if (m.senderId !== u.id) throw new ApiError(403, 'Seul l’auteur peut retirer ce message.');
          await db.query('DELETE FROM messageAttachments WHERE messageId=?', [mid]);
          await db.query('UPDATE messageFlags SET favorite=0 WHERE messageId=?', [mid]);
          await db.query(
            'UPDATE messages SET body=NULL,replyTo=NULL,deletedAt=UTC_TIMESTAMP(),readAt=COALESCE(readAt,UTC_TIMESTAMP()) WHERE id=?',
            [mid],
          );
          change.peer = c.studentId === u.id ? c.teacherId : c.studentId;
        } else if (action === 'hide' || action === 'favorite') {
          const hide = action === 'hide' ? 1 : 0,
            star = !hide && value ? 1 : 0;
          await db.query(
            'INSERT INTO messageFlags(userId,messageId,hidden,favorite) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE hidden=?,favorite=?',
            [u.id, mid, hide, star, hide, star],
          );
        } else throw new ApiError(400, 'Action inconnue.');
        return { ...change, messageId: mid };
      });
      if (data.peer) global.io?.to('user:' + data.peer).emit('chat:change', data);
      global.io?.to('user:' + u.id).emit('chat:change', data);
      res.json(data);
    },
  },
});

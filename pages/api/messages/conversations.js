import { route } from '../../../lib/api';
import { query } from '../../../lib/db';
import { avatarUrl } from '../../../lib/auth';

export default route({
  GET: async (req, res, user) => {
    const isStudent = user.role === 'student';
    const peerColumn = isStudent ? 's.teacherId' : 's.studentId';
    const meColumn = isStudent ? 's.studentId' : 's.teacherId';
    const rows = await query(
      `SELECT u.id, u.fullName, u.avatarMime, u.updatedAt, tp.specialty, c.id AS conversationId, lastMsg.createdAt AS lastMessageAt,
              ar.userId AS archived, lastMsg.deletedAt,lastMsg.body AS lastBody, lastMsg.senderId AS lastSenderId,
              (SELECT COUNT(*) FROM messages m LEFT JOIN messageFlags f ON f.messageId=m.id AND f.userId=? WHERE m.conversationId=c.id AND m.senderId=u.id AND m.readAt IS NULL AND COALESCE(f.hidden,0)=0) AS unread,
              (SELECT COUNT(*) FROM messageAttachments a WHERE a.messageId=lastMsg.id) AS lastAttachments
       FROM subscriptions s
       JOIN users u ON u.id = ${peerColumn}
       LEFT JOIN teacherProfiles tp ON tp.userId = u.id
       LEFT JOIN conversations c ON c.studentId = s.studentId AND c.teacherId = s.teacherId
       LEFT JOIN chatArchive ar ON ar.conversationId=c.id AND ar.userId=?
       LEFT JOIN messages lastMsg ON lastMsg.id=(SELECT MAX(m.id) FROM messages m LEFT JOIN messageFlags f ON f.userId=? AND f.messageId=m.id WHERE m.conversationId=c.id AND COALESCE(f.hidden,0)=0)
       WHERE ${meColumn} = ? AND s.status = 'active'
       ORDER BY lastMsg.createdAt IS NULL, lastMsg.createdAt DESC, u.fullName ASC`,
      [user.id, user.id, user.id, user.id],
    );
    res.status(200).json({
      contacts: rows.map((row) => ({
        id: row.id,
        archived: !!row.archived,
        fullName: row.fullName,
        specialty: row.specialty,
        avatarUrl: avatarUrl(row.id, row.avatarMime, row.updatedAt),
        conversationId: row.conversationId,
        lastMessageAt: row.lastMessageAt,
        unread: Number(row.unread),
        lastPreview: row.deletedAt
          ? 'Ce message a été supprimé'
          : row.conversationId
            ? row.lastBody || (Number(row.lastAttachments) ? 'Pièce jointe' : '')
            : '',
        lastFromMe: !row.deletedAt && row.lastSenderId === user.id,
      })),
    });
  },
});

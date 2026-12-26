import { formatMessages } from '../../../lib/formatMessages';
import { route } from '../../../lib/api';
import { getPool, query, queryOne, withTransaction } from '../../../lib/db';
import { receive, TYPES, IMAGE_EXTENSIONS, AUDIO_EXTENSIONS } from '../../../lib/files';
import { isSubscribed } from '../../../lib/queries';
import { ApiError, id as parseId, text } from '../../../lib/validate';

export const config = { api: { bodyParser: false } };

async function resolvePair(user, peerId) {
  if (!['teacher', 'student'].includes(user.role)) throw new ApiError(403, 'Accès refusé.');
  const peer = await queryOne('SELECT id, role FROM users WHERE id = ?', [peerId]);
  if (!peer || peer.role === user.role) throw new ApiError(404, 'Interlocuteur introuvable.');
  const studentId = user.role === 'student' ? user.id : peerId;
  const teacherId = user.role === 'teacher' ? user.id : peerId;
  if (!(await isSubscribed(studentId, teacherId))) {
    throw new ApiError(403, 'La messagerie est réservée aux étudiants inscrits et à leur professeur.');
  }
  return { studentId, teacherId };
}

async function markRead(user, peerId, conversationId) {
  const [result] = await getPool().query(
    'UPDATE messages SET readAt = NOW() WHERE conversationId = ? AND senderId = ? AND readAt IS NULL AND NOT EXISTS (SELECT 1 FROM messageFlags f WHERE f.messageId=messages.id AND f.userId=? AND f.hidden=1)',
    [conversationId, peerId, user.id],
  );
  if (result.affectedRows && global.io) {
    global.io.to(`user:${peerId}`).emit('message:read', { conversationId, readerId: user.id });
  }
}

export default route({
  GET: async (req, res, user) => {
    const peerId = parseId(req.query.peerId, 'Interlocuteur');
    const { studentId, teacherId } = await resolvePair(user, peerId);
    const conversation = await queryOne('SELECT id FROM conversations WHERE studentId = ? AND teacherId = ?', [
      studentId,
      teacherId,
    ]);
    if (!conversation) {
      res.status(200).json({ conversationId: null, messages: [], hasMore: false });
      return;
    }
    const favorites = req.query.favorites === '1';
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 50);
    const before = parseInt(req.query.before, 10) || 0;
    const rows = await query(
      `SELECT m.*, f.favorite FROM messages m LEFT JOIN messageFlags f ON f.messageId=m.id AND f.userId=?
       WHERE m.conversationId=? AND COALESCE(f.hidden,0)=0 AND (?=0 OR f.favorite=1) AND (?=0 OR m.id<?) ORDER BY m.id DESC LIMIT ?`,
      [user.id, conversation.id, favorites ? 1 : 0, before, before, limit + 1],
    );
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit).reverse();
    if (!before && !favorites) await markRead(user, peerId, conversation.id);
    res
      .status(200)
      .json({ conversationId: conversation.id, messages: await formatMessages(page, user.id), hasMore });
  },
  PATCH: async (req, res, user) => {
    const peerId = parseId(req.query.peerId, 'Interlocuteur');
    const { studentId, teacherId } = await resolvePair(user, peerId);
    const conversation = await queryOne('SELECT id FROM conversations WHERE studentId = ? AND teacherId = ?', [
      studentId,
      teacherId,
    ]);
    if (conversation) await markRead(user, peerId, conversation.id);
    res.status(200).json({ ok: true });
  },
  POST: async (req, res, user) => {
    const files = await receive(req, res, 'attachments');
    try {
      const peerId = parseId(req.query.peerId, 'Interlocuteur');
      const { studentId, teacherId } = await resolvePair(user, peerId);
      const body = text((req.body || {}).body, 'Le message', { max: 4000, required: false });
      if (!body && !files.length) throw new ApiError(400, 'Le message est vide.');
      const messageId = await withTransaction(async (connection) => {
        await connection.query('INSERT IGNORE INTO conversations (studentId, teacherId) VALUES (?, ?)', [
          studentId,
          teacherId,
        ]);
        const [[conversation]] = await connection.query(
          'SELECT id FROM conversations WHERE studentId = ? AND teacherId = ?',
          [studentId, teacherId],
        );
        const replyTo = req.body?.replyTo ? parseId(req.body.replyTo, 'Message') : null;
        if (
          replyTo &&
          !(
            await connection.execute(
              'SELECT id FROM messages m WHERE id=? AND conversationId=? AND m.deletedAt IS NULL AND NOT EXISTS (SELECT 1 FROM messageFlags f WHERE f.messageId=m.id AND f.userId=? AND f.hidden=1)',
              [replyTo, conversation.id, user.id],
            )
          )[0].length
        )
          throw new ApiError(400, 'La réponse doit rester dans la conversation.');
        const [result] = await connection.query(
          'INSERT INTO messages (replyTo,conversationId, senderId, body) VALUES (?, ?, ?, ?)',
          [replyTo, conversation.id, user.id, body || null],
        );
        for (const file of files) {
          await connection.query(
            'INSERT INTO messageAttachments (messageId, originalName, mimeType, sizeBytes, data, kind) VALUES (?, ?, ?, ?, ?, ?)',
            [
              result.insertId,
              file.originalName,
              TYPES[file.extension],
              file.size,
              file.buffer,
              IMAGE_EXTENSIONS.includes(file.extension)
                ? 'image'
                : AUDIO_EXTENSIONS.includes(file.extension)
                  ? 'audio'
                  : 'file',
            ],
          );
        }
        await connection.query('UPDATE conversations SET lastMessageAt = NOW() WHERE id = ?', [conversation.id]);
        return result.insertId;
      });
      const rows = await query(
        'SELECT id, conversationId, senderId, body, replyTo, readAt, createdAt FROM messages WHERE id = ?',
        [messageId],
      );
      const [message] = await formatMessages(rows, user.id);
      if (global.io) {
        const [peerMessage] = await formatMessages(rows, peerId);
        global.io.to(`user:${peerId}`).emit('message:new', { ...peerMessage, senderName: user.fullName });
        global.io.to(`user:${user.id}`).emit('message:new', message);
      }
      res.status(201).json({ message });
    } catch (error) {
      throw error;
    }
  },
});

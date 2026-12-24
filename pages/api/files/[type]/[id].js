import { route } from '../../../../lib/api';
import { queryOne } from '../../../../lib/db';
import { sendBuffer } from '../../../../lib/files';
import { isSubscribed } from '../../../../lib/queries';
import { ApiError, id as parseId } from '../../../../lib/validate';

async function serveAvatar(req, res, user) {
  const userId = parseId(req.query.id, 'Utilisateur');
  const row = await queryOne('SELECT avatarMime, avatarData FROM users WHERE id = ? AND (centerId=? OR id=?)', [
    userId,
    user.centerId,
    user.id,
  ]);
  if (!row || !row.avatarData) throw new ApiError(404, 'Photo introuvable.');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', row.avatarMime);
  res.setHeader('Content-Length', row.avatarData.length);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(200).end(row.avatarData);
}

async function serveDocument(req, res, user) {
  const documentId = parseId(req.query.id, 'Document');
  const document = await queryOne('SELECT cohortId,teacherId, originalName, data FROM documents WHERE id = ?', [
    documentId,
  ]);
  if (!document) throw new ApiError(404, 'Document introuvable.');
  const allowed =
    (user.role === 'teacher' && user.id === document.teacherId) ||
    (user.role === 'student' && (await isSubscribed(user.id, document.teacherId, document.cohortId)));
  if (!allowed) throw new ApiError(403, 'Accès refusé.');
  sendBuffer(req, res, { buffer: document.data, name: document.originalName, inline: req.query.inline === '1' });
}

async function serveAttachment(req, res, user) {
  const attachmentId = parseId(req.query.id, 'Pièce jointe');
  const row = await queryOne(
    `SELECT a.originalName, a.data, c.studentId, c.teacherId
     FROM messageAttachments a JOIN messages m ON m.id = a.messageId JOIN conversations c ON c.id = m.conversationId
     WHERE a.id = ? AND NOT EXISTS (SELECT 1 FROM messageFlags f WHERE f.messageId=m.id AND f.userId=? AND f.hidden=1)`,
    [attachmentId, user.id],
  );
  if (!row) throw new ApiError(404, 'Pièce jointe introuvable.');
  if (
    !(await isSubscribed(row.studentId, row.teacherId)) ||
    (user.id !== row.studentId && user.id !== row.teacherId)
  )
    throw new ApiError(403, 'Accès refusé.');
  sendBuffer(req, res, { buffer: row.data, name: row.originalName, inline: req.query.inline === '1' });
}

export const config = { api: { responseLimit: false } };

export default async function handler(req, res) {
  if (req.query.type === 'avatar') return route({ GET: { handler: serveAvatar } })(req, res);
  if (req.query.type === 'document') return route({ GET: serveDocument })(req, res);
  if (req.query.type === 'attachment') return route({ GET: serveAttachment })(req, res);
  return res.status(404).json({ error: 'Ressource introuvable.' });
}

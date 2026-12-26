import { query } from './db';

export async function formatMessages(rows, uid) {
  if (!rows.length) return [];
  const replies = rows.filter((r) => r.replyTo).map((r) => r.replyTo);
  const originals = replies.length
    ? await query(
        'SELECT id,conversationId,senderId,LEFT(body,200) AS body FROM messages m WHERE m.deletedAt IS NULL AND id IN (?) AND NOT EXISTS (SELECT 1 FROM messageFlags f WHERE f.messageId=m.id AND f.userId=? AND f.hidden=1)',
        [replies, uid],
      )
    : [];
  const attachments = await query(
    'SELECT id, messageId, originalName, mimeType, sizeBytes, kind FROM messageAttachments WHERE messageId IN (?) ORDER BY id ASC',
    [rows.map((row) => row.id)],
  );
  return rows.map((row) => ({
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    body: row.deletedAt ? null : row.body,
    deleted: !!row.deletedAt,
    favorite: !!row.favorite,
    reply: originals.find((x) => x.id === row.replyTo && x.conversationId === row.conversationId) || null,
    createdAt: row.createdAt,
    readAt: row.readAt,
    attachments: attachments
      .filter((item) => item.messageId === row.id)
      .map((item) => ({
        id: item.id,
        name: item.originalName,
        mimeType: item.mimeType,
        sizeBytes: Number(item.sizeBytes),
        kind: item.kind,
        url: `/api/files/attachment/${item.id}`,
      })),
  }));
}


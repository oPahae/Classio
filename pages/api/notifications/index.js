import { route } from '../../../lib/api';
import { query, queryOne } from '../../../lib/db';

export default route({
  GET: async (req, res, user) => {
    const items = await query(
      'SELECT id, type, title, body, link, isRead, createdAt FROM notifications WHERE userId = ? ORDER BY id DESC LIMIT 20',
      [user.id]
    );
    const unread = await queryOne('SELECT COUNT(*) AS total FROM notifications WHERE userId = ? AND isRead = 0', [user.id]);
    res.status(200).json({
      notifications: items.map((item) => ({ ...item, isRead: Boolean(item.isRead) })),
      unread: Number(unread.total)
    });
  },
  PATCH: async (req, res, user) => {
    const body = req.body || {};
    if (body.all) {
      await query('UPDATE notifications SET isRead = 1 WHERE userId = ?', [user.id]);
    } else {
      await query('UPDATE notifications SET isRead = 1 WHERE userId = ? AND id = ?', [user.id, Number(body.id) || 0]);
    }
    res.status(200).json({ ok: true });
  }
});

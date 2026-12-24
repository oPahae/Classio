import { route } from '../../../lib/api';
import { queryOne } from '../../../lib/db';
import { unreadTotal } from '../../../lib/queries';

export default route({
  GET: async (req, res, user) => {
    let pendingRequests = 0;
    if (user.role === 'teacher') {
      const row = await queryOne(
        "SELECT COUNT(*) AS total FROM subscriptions WHERE teacherId = ? AND status = 'pending'",
        [user.id],
      );
      pendingRequests = Number(row.total);
    }
    res.status(200).json({ unread: await unreadTotal(user), pendingRequests });
  },
});

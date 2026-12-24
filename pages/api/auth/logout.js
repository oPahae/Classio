import { route } from '../../../lib/api';
import { clearAuthCookie } from '../../../lib/auth';

export default route({
  POST: {
    public: true,
    handler: async (req, res) => {
      clearAuthCookie(res);
      res.status(200).json({ ok: true });
    }
  }
});

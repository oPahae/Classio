import { route } from '../../lib/api';
import { load, change } from '../../lib/finance';
import { paypal } from '../../lib/paypal';
export default route({
  GET: async (req, res, u) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await load(u));
  },
  POST: async (req, res, u) => {
    const x = req.body || {};
    if (['checkout', 'capture'].includes(x.action)) return res.json(await paypal(u, x));
    await change(u, x);
    res.json({ ok: true });
  },
});

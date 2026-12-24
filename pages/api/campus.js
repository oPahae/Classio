import { route, ApiError } from '../../lib/api';
import { data, mutate } from '../../lib/school';
import { dispatch } from '../../lib/mail';
export const config = { api: { bodyParser: { sizeLimit: '8mb' }, responseLimit: false } };
export default route({
  GET: async (req, res, u) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await data(u));
  },
  POST: async (req, res, u) => {
    try {
      const events = await mutate(u, req.body);
      res.json({ ...(await dispatch(events).catch(() => ({ failed: 1 }))), completed: events.completed });
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') throw new ApiError(409, 'Cet enregistrement ou cet email existe déjà.');
      if (e.code === 'ER_ROW_IS_REFERENCED_2') throw new ApiError(409, 'Cette fiche est encore utilisée.');
      throw e;
    }
  },
});

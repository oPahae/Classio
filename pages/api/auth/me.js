import { route } from '../../../lib/api';

export default route({
  GET: async (req, res, user) => {
    res.status(200).json({ user });
  }
});

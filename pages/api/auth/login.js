import { accounts } from '../../../lib/accounts';
import { ticket } from '../../../lib/family';
import bcrypt from 'bcrypt';
import { route } from '../../../lib/api';
import { queryOne } from '../../../lib/db';
import { signToken, setAuthCookie, loadUser, toPublicUser } from '../../../lib/auth';
import { hit, reset } from '../../../lib/rateLimit';
import { ApiError, text } from '../../../lib/validate';

const dummyHash = bcrypt.hashSync('classio-dummy-password', 12);

export default route({
  POST: {
    public: true,
    handler: async (req, res) => {
      const body = req.body || {};
      const address = text(body.email, "L'adresse email", { max: 190 }).toLowerCase();
      const given = typeof body.password === 'string' ? body.password : '';
      if (!given) throw new ApiError(400, 'Le mot de passe est obligatoire.');
      const key = `login:${req.socket.remoteAddress}:${address}`;
      const limit = hit(key, 8, 15 * 60 * 1000);
      if (!limit.allowed) {
        throw new ApiError(
          429,
          `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfter / 60)} minute(s).`,
        );
      }
      const { user: row, parent } = await accounts(address);
      const [valid, familyValid] = await Promise.all([
        bcrypt.compare(given, row?.passwordHash || dummyHash),
        bcrypt.compare(given, parent?.passwordHash || dummyHash),
      ]);
      const normal = row && valid,
        family = parent && familyValid;
      if (!normal && !family) throw new ApiError(401, 'Email ou mot de passe incorrect.');
      reset(key);
      if (normal && family && !['user', 'parent'].includes(body.space)) return res.json({ choose: true });
      if (family && (!normal || body.space === 'parent')) {
        setAuthCookie(res, ticket(parent));
        return res.json({ redirect: '/family' });
      }
      const loaded = await loadUser(row.id);
      if (!loaded || row.sessionVersion !== loaded.sessionVersion)
        throw new ApiError(403, 'Connexion à renouveler.');
      const user = toPublicUser(loaded);
      setAuthCookie(res, signToken(loaded));
      res.json({ user, redirect: '/campus/dashboard' });
    },
  },
});

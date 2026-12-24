import { route, ApiError } from '../../../lib/api';
import { accounts } from '../../../lib/accounts';
import { email, password } from '../../../lib/validate';
import { hit } from '../../../lib/rateLimit';
import { transport } from '../../../lib/mail';
import { query, withTransaction } from '../../../lib/db';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import bcrypt from 'bcrypt';
const digest = (address, kind, id, code, hash) =>
  createHmac('sha256', process.env.JWT_SECRET)
    .update(JSON.stringify([address, kind, id, code, hash]))
    .digest('hex');
export default route({
  POST: {
    public: true,
    handler: async (req, res) => {
      const v = req.body,
        address = email(v.email);
      const request = v.action === 'request';
      if (!request && v.action !== 'reset') throw new ApiError(400, 'Action invalide.');
      const prefix = 'recovery:' + v.action + ':';
      if (
        !hit(prefix + address, request ? 4 : 15, 900000).allowed ||
        !hit(prefix + 'ip:' + req.socket.remoteAddress, 80, 900000).allowed
      )
        throw new ApiError(429, 'Trop de tentatives. Réessayez dans 15 minutes.');
      res.setHeader('Cache-Control', 'no-store');
      const { user, parent } = await accounts(address);
      if (request) {
        if (!transport)
          throw new ApiError(503, 'Envoi de codes indisponible. Le serveur SMTP doit être configuré.');
        const codes = [];
        for (const [kind, account] of [
          ['user', user],
          ['parent', parent],
        ]) {
          if (!account) continue;
          const code = String(randomInt(100000, 1000000)),
            accountId = account.id || account.parentId;
          const hash = digest(address, kind, accountId, code, account.passwordHash);
          await query(
            'REPLACE INTO recoveryCodes(email,kind,accountId,digest,expires) VALUES(?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE))',
            [address, kind, accountId, hash],
          );
          codes.push({ kind, code, hash });
        }
        if (codes.length) {
          const body = codes
            .map((x) => (x.kind === 'parent' ? 'Espace parent' : 'Espace principal') + ' · ' + x.code)
            .join('\n');
          try {
            await transport.sendMail({
              from: process.env.SMTP_FROM || process.env.SMTP_USER,
              to: address,
              subject: 'Classio · Code de récupération',
              text:
                'Voici votre code de récupération valable 10 minutes.\n\n' +
                body +
                '\n\nNe communiquez ce code à personne. Si vous n’avez pas demandé ce changement, ignorez ce message.',
            });
          } catch {
            await query('DELETE FROM recoveryCodes WHERE email=? AND digest IN (?)', [
              address,
              codes.map((x) => x.hash),
            ]);
            throw new ApiError(503, 'Envoi temporairement indisponible. Contactez le centre.');
          }
        }
        return res.json({ ok: true });
      }
      const next = password(v.password);
      if (!/^\d{6}$/.test(v.code)) throw new ApiError(400, 'Saisissez les six chiffres.');
      const ok = await withTransaction(async (db) => {
        const [codes] = await db.query(
          'SELECT * FROM recoveryCodes WHERE email=? AND expires>UTC_TIMESTAMP() AND failures<5 FOR UPDATE',
          [address],
        );
        const found = codes.find((x) => {
          const a = x.kind === 'parent' ? parent : user;
          return (
            a &&
            (a.id || a.parentId) === x.accountId &&
            timingSafeEqual(
              Buffer.from(x.digest),
              Buffer.from(digest(address, x.kind, x.accountId, String(v.code), a.passwordHash)),
            )
          );
        });
        if (!found) {
          await db.query('UPDATE recoveryCodes SET failures=failures+1 WHERE email=? AND failures<5', [
            address,
          ]);
          return false;
        }
        const family = found.kind === 'parent',
          hash = await bcrypt.hash(next, 12);
        const [changed] = await db.query(
          family
            ? 'UPDATE familyAccounts SET passwordHash=?,revision=revision+1 WHERE parentId=? AND login=? AND passwordHash=? AND enabled=1'
            : "UPDATE users SET passwordHash=?,sessionVersion=sessionVersion+1 WHERE id=? AND email=? AND passwordHash=? AND state='Actif'",
          [hash, found.accountId, address, (family ? parent : user).passwordHash],
        );
        await db.query('DELETE FROM recoveryCodes WHERE email=?', [address]);
        return !!changed.affectedRows;
      });
      if (!ok)
        throw new ApiError(400, 'Code invalide ou expiré. Après cinq erreurs, demandez un nouveau code.');
      res.json({ ok: true });
    },
  },
});

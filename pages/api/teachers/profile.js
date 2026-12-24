import bcrypt from 'bcrypt';
import { route } from '../../../lib/api';
import { query, queryOne, withTransaction } from '../../../lib/db';
import { loadUser, toPublicUser } from '../../../lib/auth';
import { receive, TYPES } from '../../../lib/files';
import { ApiError, text, email } from '../../../lib/validate';

export const config = { api: { bodyParser: false } };

export default route({
  PUT: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const files = await receive(req, res, 'avatar');
      {
        const body = req.body || {};
        const fullName = text(body.fullName, 'Le nom complet', { min: 2, max: 100 });
        const specialty = text(body.specialty, 'La spécialité', { required: false, max: 100 });
        const bio = text(body.bio, 'La biographie', { required: false, max: 1500 });
        const address = email(body.email);
        const current = await queryOne('SELECT passwordHash, email FROM users WHERE id = ?', [user.id]);
        if (address !== current.email) {
          const given = typeof body.currentPassword === 'string' ? body.currentPassword : '';
          if (!given || !(await bcrypt.compare(given, current.passwordHash))) {
            throw new ApiError(403, 'Le mot de passe actuel est requis pour modifier votre adresse email.');
          }
          const taken = await queryOne('SELECT id FROM users WHERE email = ? AND id <> ?', [address, user.id]);
          if (taken) throw new ApiError(409, 'Cette adresse email est déjà utilisée.');
        }
        const sets = ['fullName = ?', 'email = ?'];
        const values = [fullName, address];
        if (files[0]) {
          sets.push('avatarMime = ?', 'avatarData = ?');
          values.push(TYPES[files[0].extension], files[0].buffer);
        } else if (body.removeAvatar === 'true') {
          sets.push('avatarMime = NULL', 'avatarData = NULL');
        }
        try {
          await withTransaction(async (connection) => {
            await connection.query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...values, user.id]);
            await connection.query('UPDATE teacherProfiles SET specialty = ?, bio = ? WHERE userId = ?', [
              specialty,
              bio,
              user.id,
            ]);
          });
        } catch (error) {
          if (error && error.code === 'ER_DUP_ENTRY')
            throw new ApiError(409, 'Cette adresse email est déjà utilisée.');
          throw error;
        }
        res.status(200).json({ user: toPublicUser(await loadUser(user.id)) });
      }
    },
  },
});

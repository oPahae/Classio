import { route } from '../../lib/api';
import { query } from '../../lib/db';
import { id, text, ApiError } from '../../lib/validate';
export default route({
  GET: {
    roles: ['super_admin'],
    handler: async (req, res) => {
      res.setHeader('Cache-Control', 'private, no-store');
      res.json(
        await query(
          'SELECT f.*,u.fullName,u.role,u.email,c.name AS centerName FROM feedback f JOIN users u ON u.id=f.authorId LEFT JOIN centers c ON c.id=u.centerId ORDER BY f.id DESC',
        ),
      );
    },
  },
  POST: {
    roles: ['student', 'teacher', 'director', 'receptionist'],
    handler: async (req, res, u) => {
      const { title, body, kind } = req.body;
      if (!['Bug', 'Suggestion', 'Avis'].includes(kind)) throw new ApiError(400, 'Type invalide.');
      await query('INSERT INTO feedback SET ?', {
        authorId: u.id,
        title: text(title, 'Objet', { max: 140 }),
        body: text(body, 'Description', { max: 4000 }),
        kind,
      });
      res.json({ ok: true });
    },
  },
  PATCH: {
    roles: ['super_admin'],
    handler: async (req, res) => {
      const { state } = req.body;
      if (!['Nouveau', 'En cours', 'Traité'].includes(state)) throw new ApiError(400, 'Statut invalide.');
      await query('UPDATE feedback SET state=? WHERE id=?', [state, id(req.body.id)]);
      res.json({ ok: true });
    },
  },
});

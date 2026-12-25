import { route } from '../../../lib/api';
import { queryOne } from '../../../lib/db';
import { isSubscribed } from '../../../lib/queries';
import { ApiError, text } from '../../../lib/validate';

function normalize(value) {
  const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return raw.length === 8 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
}

export default route({
  POST: {
    roles: ['student'],
    handler: async (req, res, user) => {
      const code = normalize(text((req.body || {}).code, 'Le code de réunion', { max: 20 }));
      const meeting = await queryOne('SELECT id,cohortId, teacherId, title, status FROM meetings WHERE code = ?', [
        code,
      ]);
      if (!meeting) throw new ApiError(404, 'Aucune réunion ne correspond à ce code.');
      if (!(await isSubscribed(user.id, meeting.teacherId, meeting.cohortId))) {
        throw new ApiError(403, 'Accès réservé au groupe.');
      }
      if (meeting.status === 'ended') throw new ApiError(410, 'Cette réunion est terminée.');
      if (meeting.status !== 'live')
        throw new ApiError(409, "La réunion n'a pas encore démarré. Réessayez dans quelques instants.");
      res.status(200).json({ meetingId: meeting.id, title: meeting.title });
    },
  },
});

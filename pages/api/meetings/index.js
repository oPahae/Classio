import crypto from 'crypto';
import { route } from '../../../lib/api';
import { query, queryOne } from '../../../lib/db';
import { ApiError, text } from '../../../lib/validate';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode() {
  let raw = '';
  for (let index = 0; index < 8; index += 1) raw += alphabet[crypto.randomInt(alphabet.length)];
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export default route({
  GET: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const meetings = await query(
        `SELECT m.id,m.cohortId,m.lessonId, m.title, m.description, m.code, m.status, m.startedAt, m.endedAt, m.createdAt,
                (SELECT COUNT(DISTINCT mp.userId) FROM meetingParticipants mp WHERE mp.meetingId = m.id AND mp.userId <> m.teacherId) AS participants
         FROM meetings m WHERE m.teacherId = ?
         ORDER BY FIELD(m.status, 'live', 'scheduled', 'ended'), m.id DESC`,
        [user.id],
      );
      res
        .status(200)
        .json({ meetings: meetings.map((row) => ({ ...row, participants: Number(row.participants) })) });
    },
  },
  POST: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const body = req.body || {};
      const lesson = await queryOne(
        "SELECT * FROM lessons WHERE id=? AND teacherId=? AND state='Programmée' AND mode<>'Présentiel'",
        [Number(body.lessonId) || 0, user.id],
      );
      if (!lesson) throw new ApiError(400, 'Choisissez une séance en ligne ou hybride.');
      const title = text(body.title, 'Le titre', { min: 3, max: 150 });
      const description = text(body.description, 'La description', { max: 1000, required: false });
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const code = makeCode();
        try {
          const result = await query(
            'INSERT INTO meetings (lessonId,cohortId,teacherId, title, description, code) VALUES (?, ?, ?, ?, ?, ?)',
            [lesson.id, lesson.cohortId, user.id, title, description || null, code],
          );
          const meeting = await queryOne(
            'SELECT id, title, description, code, status, createdAt FROM meetings WHERE id = ?',
            [result.insertId],
          );
          res.status(201).json({ meeting });
          return;
        } catch (error) {
          if (!error || error.code !== 'ER_DUP_ENTRY') throw error;
        }
      }
      throw new ApiError(500, 'Impossible de générer un code unique. Réessayez.');
    },
  },
});

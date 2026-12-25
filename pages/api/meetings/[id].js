import { route } from '../../../lib/api';
import { requireGroup } from '../../../lib/groupStart';
import { query, queryOne, withTransaction } from '../../../lib/db';
import { isSubscribed } from '../../../lib/queries';
import { notify, emitTo } from '../../../lib/notify';
import { ApiError, id as parseId } from '../../../lib/validate';

async function loadMeeting(meetingId) {
  const meeting = await queryOne(
    `SELECT m.id,m.cohortId,m.lessonId, m.teacherId, m.title, m.description, m.code, m.status, m.startedAt, m.endedAt, u.avatarMime,u.fullName AS teacherName
     FROM meetings m JOIN users u ON u.id = m.teacherId WHERE m.id = ?`,
    [meetingId],
  );
  if (!meeting) throw new ApiError(404, 'Réunion introuvable.');
  return meeting;
}

async function ownedMeeting(req, user) {
  const meeting = await loadMeeting(parseId(req.query.id, 'Réunion'));
  if (meeting.teacherId !== user.id) throw new ApiError(403, 'Vous ne pouvez gérer que vos propres réunions.');
  return meeting;
}

export default route({
  GET: {
    roles: ['teacher', 'student'],
    handler: async (req, res, user) => {
      const meeting = await loadMeeting(parseId(req.query.id, 'Réunion'));
      const isHost = user.role === 'teacher' && meeting.teacherId === user.id;
      if (user.role === 'teacher' && !isHost) throw new ApiError(403, 'Accès refusé.');
      if (user.role === 'student' && !(await isSubscribed(user.id, meeting.teacherId, meeting.cohortId))) {
        throw new ApiError(403, 'Accès réservé au groupe.');
      }
      const payload = {
        id: meeting.id,
        lessonId: meeting.lessonId,
        title: meeting.title,
        description: meeting.description,
        status: meeting.status,
        startedAt: meeting.startedAt,
        endedAt: meeting.endedAt,
        teacherAvatar: meeting.avatarMime ? '/api/files/avatar/' + meeting.teacherId : null,
        teacherName: meeting.teacherName,
        teacherId: meeting.teacherId,
        isHost,
      };
      if (isHost) {
        payload.code = meeting.code;
        payload.attendees = await query(
          `SELECT u.id, u.fullName, u.avatarMime, MIN(mp.joinedAt) AS firstJoinedAt, MAX(COALESCE(mp.leftAt, mp.joinedAt)) AS lastSeenAt
           FROM meetingParticipants mp JOIN users u ON u.id = mp.userId
           WHERE mp.meetingId = ? AND mp.userId <> ? GROUP BY u.id, u.fullName,u.avatarMime ORDER BY firstJoinedAt ASC`,
          [meeting.id, user.id],
        );
      }
      res.status(200).json({ meeting: payload });
    },
  },
  PATCH: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const meeting = await ownedMeeting(req, user);
      const action = (req.body || {}).action;
      if (action === 'start') {
        if (
          !(await queryOne(
            "SELECT 1 FROM lessons l JOIN assignments a ON a.cohortId=l.cohortId AND a.teacherId=l.teacherId WHERE l.id=? AND l.teacherId=? AND l.state<>'Annulée'",
            [meeting.lessonId, user.id],
          ))
        )
          throw new ApiError(403, 'Séance indisponible.');
        if (meeting.status === 'ended') throw new ApiError(409, 'Cette réunion est terminée.');
        if (meeting.status === 'scheduled') {
          await withTransaction(async (db) => {
            await db.query('SELECT id FROM centers WHERE id=? FOR UPDATE', [user.centerId]);
            await requireGroup(db, user.centerId, meeting.cohortId, true);
            const [changed] = await db.query(
              "UPDATE meetings SET status = 'live', startedAt = NOW() WHERE id = ? AND status = 'scheduled'",
              [meeting.id],
            );
            if (!changed.affectedRows) throw new ApiError(409, 'Cette réunion a déjà changé de statut.');
          });
          const subscribers = await query('SELECT studentId FROM members WHERE teacherId=? AND cohortId=?', [
            user.id,
            meeting.cohortId,
          ]);
          await notify(
            subscribers.map((row) => row.studentId),
            {
              type: 'meeting',
              title: 'Réunion en direct',
              body: `${user.fullName} a démarré « ${meeting.title} ».`,
              link: '/student/meetings',
            },
          );
          emitTo(
            subscribers.map((row) => row.studentId),
            'meeting:changed',
            { meetingId: meeting.id, status: 'live' },
          );
        }
        res.status(200).json({ status: 'live' });
        return;
      }
      if (action === 'end') {
        if (meeting.status !== 'live') throw new ApiError(409, "Cette réunion n'est pas en cours.");
        await query("UPDATE meetings SET status = 'ended', endedAt = NOW() WHERE id = ?", [meeting.id]);
        await query('UPDATE meetingParticipants SET leftAt = NOW() WHERE meetingId = ? AND leftAt IS NULL', [
          meeting.id,
        ]);
        if (global.meetingHub) global.meetingHub.endRoom(meeting.id);
        const audience = await query('SELECT studentId FROM members WHERE teacherId=? AND cohortId=?', [
          user.id,
          meeting.cohortId,
        ]);
        emitTo(
          audience.map((row) => row.studentId),
          'meeting:changed',
          { meetingId: meeting.id, status: 'ended' },
        );
        res.status(200).json({ status: 'ended' });
        return;
      }
      throw new ApiError(400, 'Action invalide.');
    },
  },
  DELETE: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const meeting = await ownedMeeting(req, user);
      if (meeting.status === 'live') throw new ApiError(409, 'Terminez la réunion avant de la supprimer.');
      await query('DELETE FROM meetings WHERE id = ?', [meeting.id]);
      res.status(200).json({ ok: true });
    },
  },
});

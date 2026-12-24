const crypto = require('crypto');
const cookie = require('cookie');
const { query, queryOne } = require('./db');
const { COOKIE_NAME, getUserFromToken } = require('./auth');
const { TYPES, extensionOf, sniffBuffer } = require('./files');
const { limits } = require('./config');

function attachSocketServer(io) {
  const rooms = new Map();

  function roomName(meetingId) {
    return `meeting:${meetingId}`;
  }

  function snapshot(room, exceptSocketId) {
    return [...room.participants.values()]
      .filter((item) => item.socketId !== exceptSocketId)
      .map((item) => ({ ...item }));
  }

  async function leaveMeeting(socket) {
    const meetingId = socket.data.meetingId;
    if (!meetingId) return;
    socket.data.meetingId = null;
    socket.leave(roomName(meetingId));
    const room = rooms.get(meetingId);
    if (!room) return;
    const participant = room.participants.get(socket.id);
    if (!participant) return;
    room.participants.delete(socket.id);
    io.to(roomName(meetingId)).emit('meeting:peerLeft', {
      socketId: socket.id,
      userId: participant.userId,
      name: participant.name,
    });
    if (participant.recordId) {
      try {
        await query('UPDATE meetingParticipants SET leftAt = NOW() WHERE id = ?', [participant.recordId]);
      } catch (error) {
        console.error(error);
      }
    }
  }

  function endRoom(meetingId) {
    const room = rooms.get(Number(meetingId));
    io.to(roomName(Number(meetingId))).emit('meeting:ended');
    if (!room) return;
    for (const socketId of room.participants.keys()) {
      const target = io.sockets.sockets.get(socketId);
      if (target) {
        target.leave(roomName(Number(meetingId)));
        target.data.meetingId = null;
      }
    }
    rooms.delete(Number(meetingId));
  }

  global.meetingHub = {
    endRoom,
    removeStudent(meetingId, userId) {
      const room = rooms.get(Number(meetingId));
      if (!room) return;
      for (const [socketId, p] of room.participants)
        if (p.userId === userId) {
          const target = io.sockets.sockets.get(socketId);
          if (target) {
            target.emit('meeting:kicked');
            void leaveMeeting(target);
          }
        }
    },
  };

  io.use(async (socket, next) => {
    try {
      const header = socket.handshake.headers.cookie;
      const token = header ? cookie.parse(header)[COOKIE_NAME] : null;
      const user = await getUserFromToken(token);
      if (!user) return next(new Error('unauthorized'));
      socket.data.user = user;
      return next();
    } catch (error) {
      return next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user.id}`);

    function currentRoom() {
      const meetingId = socket.data.meetingId;
      if (!meetingId) return null;
      const room = rooms.get(meetingId);
      if (!room || !room.participants.has(socket.id)) return null;
      return { meetingId, room, me: room.participants.get(socket.id) };
    }

    socket.on('meeting:join', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        const meetingId = Number(payload && payload.meetingId);
        if (!Number.isInteger(meetingId) || meetingId <= 0)
          return reply({ ok: false, error: 'Réunion invalide.' });
        const meeting = await queryOne('SELECT id, cohortId,teacherId, title, status FROM meetings WHERE id = ?', [
          meetingId,
        ]);
        if (!meeting) return reply({ ok: false, error: 'Réunion introuvable.' });
        const isHost = user.role === 'teacher' && meeting.teacherId === user.id;
        if (!isHost && user.role !== 'student') return reply({ ok: false, error: 'Accès refusé.' });
        if (user.role === 'student') {
          const subscription = await queryOne(
            'SELECT 1 FROM members WHERE studentId = ? AND teacherId = ? AND cohortId=?',
            [user.id, meeting.teacherId, meeting.cohortId],
          );
          if (!subscription) return reply({ ok: false, error: 'Accès réservé au groupe.' });
        }
        if (meeting.status !== 'live') {
          return reply({
            ok: false,
            error:
              meeting.status === 'ended' ? 'Cette réunion est terminée.' : "La réunion n'a pas encore démarré.",
          });
        }
        let room = rooms.get(meetingId);
        if (!room) {
          room = { participants: new Map(), banned: new Set(), teacherId: meeting.teacherId };
          rooms.set(meetingId, room);
        }
        if (room.banned.has(user.id)) return reply({ ok: false, error: 'Vous avez été exclu de cette réunion.' });
        await leaveMeeting(socket);
        const result = await query('INSERT INTO meetingParticipants (meetingId, userId) VALUES (?, ?)', [
          meetingId,
          user.id,
        ]);
        const participant = {
          socketId: socket.id,
          userId: user.id,
          name: user.fullName,
          role: user.role,
          avatarUrl: user.avatarUrl,
          isHost,
          handRaised: false,
          handAt: null,
          micOn: true,
          camOn: true,
          screenStreamId: null,
          recordId: result.insertId,
        };
        room.participants.set(socket.id, participant);
        socket.data.meetingId = meetingId;
        socket.join(roomName(meetingId));
        socket.to(roomName(meetingId)).emit('meeting:peerJoined', { participant });
        return reply({
          ok: true,
          selfId: socket.id,
          isHost,
          title: meeting.title,
          participants: snapshot(room, socket.id),
        });
      } catch (error) {
        console.error(error);
        return reply({ ok: false, error: 'Impossible de rejoindre la réunion.' });
      }
    });

    socket.on('meeting:leave', async (payload, ack) => {
      await leaveMeeting(socket);
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('webrtc:signal', (payload) => {
      const context = currentRoom();
      if (!context || !payload || typeof payload.to !== 'string') return;
      if (!context.room.participants.has(payload.to)) return;
      io.to(payload.to).emit('webrtc:signal', { from: socket.id, data: payload.data });
    });

    socket.on('meeting:media', (payload) => {
      const context = currentRoom();
      if (!context) return;
      context.me.micOn = Boolean(payload && payload.micOn);
      context.me.camOn = Boolean(payload && payload.camOn);
      socket.to(roomName(context.meetingId)).emit('meeting:media', {
        socketId: socket.id,
        micOn: context.me.micOn,
        camOn: context.me.camOn,
      });
    });

    socket.on('meeting:screen', (payload) => {
      const context = currentRoom();
      if (!context) return;
      const sharing = Boolean(payload && payload.sharing);
      context.me.screenStreamId = sharing && typeof payload.streamId === 'string' ? payload.streamId : null;
      socket.to(roomName(context.meetingId)).emit('meeting:screen', {
        socketId: socket.id,
        streamId: context.me.screenStreamId,
        name: context.me.name,
      });
    });

    socket.on('meeting:hand', (payload) => {
      const context = currentRoom();
      if (!context) return;
      const raised = Boolean(payload && payload.raised);
      context.me.handRaised = raised;
      context.me.handAt = raised ? Date.now() : null;
      io.to(roomName(context.meetingId)).emit('meeting:hand', {
        socketId: socket.id,
        raised,
        at: context.me.handAt,
        name: context.me.name,
      });
    });

    socket.on('meeting:lowerHand', (payload) => {
      const context = currentRoom();
      if (!context || !context.me.isHost) return;
      const target = context.room.participants.get(payload && payload.target);
      if (!target) return;
      target.handRaised = false;
      target.handAt = null;
      io.to(roomName(context.meetingId)).emit('meeting:hand', {
        socketId: target.socketId,
        raised: false,
        at: null,
        name: target.name,
      });
    });

    socket.on('meeting:forceMute', (payload) => {
      const context = currentRoom();
      if (!context || !context.me.isHost) return;
      const target = context.room.participants.get(payload && payload.target);
      if (!target || target.isHost) return;
      io.to(target.socketId).emit('meeting:forceMute');
    });

    socket.on('meeting:kick', async (payload) => {
      const context = currentRoom();
      if (!context || !context.me.isHost) return;
      const target = context.room.participants.get(payload && payload.target);
      if (!target || target.isHost) return;
      context.room.banned.add(target.userId);
      io.to(target.socketId).emit('meeting:kicked');
      const targetSocket = io.sockets.sockets.get(target.socketId);
      if (targetSocket) await leaveMeeting(targetSocket);
    });

    socket.on('meeting:chat', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const context = currentRoom();
      if (!context) return reply({ ok: false, error: "Vous n'êtes pas dans la réunion." });
      const textValue = payload && typeof payload.text === 'string' ? payload.text.trim().slice(0, 2000) : '';
      let file = null;
      if (payload && payload.file) {
        const name = String(payload.file.name || '')
          .replace(/[\\/\u0000-\u001f]/g, '_')
          .slice(-200);
        const extension = extensionOf(name);
        const data = Buffer.isBuffer(payload.file.data) ? payload.file.data : Buffer.from(payload.file.data || []);
        if (!TYPES[extension]) return reply({ ok: false, error: 'Type de fichier non autorisé.' });
        if (!data.length || data.length > limits.meetingFile) {
          return reply({
            ok: false,
            error: `Fichier trop volumineux (maximum ${Math.round(limits.meetingFile / 1048576)} Mo).`,
          });
        }
        if (!sniffBuffer(data, extension))
          return reply({ ok: false, error: 'Le contenu du fichier ne correspond pas à son type.' });
        file = { name, mime: TYPES[extension], size: data.length, data };
      }
      if (!textValue && !file) return reply({ ok: false, error: 'Message vide.' });
      io.to(roomName(context.meetingId)).emit('meeting:chat', {
        id: crypto.randomUUID(),
        from: {
          socketId: socket.id,
          userId: user.id,
          name: user.fullName,
          role: user.role,
          avatarUrl: user.avatarUrl,
        },
        text: textValue,
        file,
        at: Date.now(),
      });
      return reply({ ok: true });
    });

    socket.on('disconnect', () => {
      leaveMeeting(socket);
    });
  });
}

module.exports = { attachSocketServer };

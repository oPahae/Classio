const { getPool } = require('./db');

async function notify(userIds, { type, title, body, link }) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return;
  const values = ids.map((userId) => [userId, type, title, body || null, link || null]);
  const [insert] = await getPool().query(
    'INSERT INTO notifications (userId, type, title, body, link) VALUES ?',
    [values],
  );
  if (global.io) {
    ids.forEach((userId, index) => {
      global.io
        .to(`user:${userId}`)
        .emit('notification:new', {
          id: insert.insertId + index,
          type,
          title,
          body: body || null,
          link: link || null,
        });
    });
  }
}

function emitTo(userIds, event, payload) {
  if (!global.io) return;
  [...new Set(userIds)]
    .filter(Boolean)
    .forEach((userId) => global.io.to(`user:${userId}`).emit(event, payload || {}));
}

module.exports = { notify, emitTo };

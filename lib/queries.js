const { query, queryOne } = require('./db');

async function isSubscribed(studentId, teacherId, group) {
  if (group !== undefined)
    return !!(await queryOne('SELECT 1 FROM members WHERE studentId=? AND teacherId=? AND cohortId=?', [
      studentId,
      teacherId,
      group,
    ]));
  const row = await queryOne(
    "SELECT id FROM subscriptions WHERE studentId = ? AND teacherId = ? AND status = 'active'",
    [studentId, teacherId],
  );
  return Boolean(row);
}

async function unreadTotal(user) {
  const column = user.role === 'student' ? 'c.studentId' : 'c.teacherId';
  const row = await queryOne(
    `SELECT COUNT(*) AS total
     FROM messages m
     JOIN conversations c ON c.id = m.conversationId
     JOIN subscriptions s ON s.studentId = c.studentId AND s.teacherId = c.teacherId AND s.status = 'active'
     WHERE ${column} = ? AND m.senderId <> ? AND m.readAt IS NULL AND NOT EXISTS (SELECT 1 FROM messageFlags f WHERE f.messageId=m.id AND f.userId=? AND f.hidden=1)`,
    [user.id, user.id, user.id],
  );
  return Number(row.total);
}

async function teacherRating(teacherId) {
  const row = await queryOne('SELECT AVG(rating) AS average, COUNT(*) AS total FROM reviews WHERE teacherId = ?', [
    teacherId,
  ]);
  return { ratingAvg: row.average ? Number(Number(row.average).toFixed(2)) : 0, ratingCount: Number(row.total) };
}

module.exports = { isSubscribed, unreadTotal, teacherRating, query };

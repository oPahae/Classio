const crypto = require('crypto');
const { check } = require('./pedagogy');
function sign(body) {
  return crypto
    .createHmac('sha256', process.env.JWT_SECRET)
    .update('classio-presence:' + body)
    .digest('base64url');
}
function issue(u, now = Date.now()) {
  const body = [u.centerId, u.id, now].join('.');
  return body + '.' + sign(body);
}
function verify(token, center, now = Date.now()) {
  check(typeof token === 'string' && /^\d+\.\d+\.\d{13}\.[\w-]{43}$/.test(token), 'QR code invalide.');
  const [c, s, t, sig] = token.split('.');
  check(
    +c === center && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sign([c, s, t].join('.')))),
    'Code invalide pour ce centre.',
  );
  check(+t <= now && now - t <= 90000, 'Code expiré. Actualisez le QR code.');
  return +s;
}
function status(lesson, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Africa/Casablanca',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const minutes = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const time = +parts.hour * 60 + Number(parts.minute),
    start = minutes(lesson.starts);
  check(
    lesson.state === 'Programmée' &&
      lesson.dayDate === [parts.year, parts.month, parts.day].join('-') &&
      time >= start - 15 &&
      time < minutes(lesson.ends),
    'Scan disponible à partir de 15 minutes avant la séance et jusqu’à sa fin.',
  );
  return time > start ? 'En retard' : 'Présent';
}
module.exports = { issue, verify, status };

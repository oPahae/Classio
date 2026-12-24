const { query } = require('./db');
const { notify } = require('./notify');
const env = process.env;
const transport = env.SMTP_HOST
  ? require('nodemailer').createTransport({
      host: env.SMTP_HOST,
      port: +env.SMTP_PORT || 587,
      secure: +env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      connectionTimeout: 5000,
    })
  : null;
async function dispatch(events) {
  let failed = 0;
  for (const [ids, title, body, link] of events) {
    if (!ids.length) continue;
    await notify(ids, {
      type: 'campus',
      title,
      body,
      link:
        link ||
        (title.startsWith('Inscription')
          ? '/campus/enrollments'
          : title.startsWith('Absence')
            ? '/campus/attendance'
            : title.startsWith('Résultat')
              ? '/campus/results'
              : /Séance|cours/.test(title)
                ? '/campus/lessons'
                : /examen/i.test(title)
                  ? '/campus/exams'
                  : '/campus/dashboard'),
    });
    if (!transport) continue;
    let targets = await query("SELECT email FROM users WHERE id IN (?) AND state='Actif'", [ids]);
    if (title === 'Absence signalée')
      targets.push(
        ...(await query(
          'SELECT p.email FROM kin k JOIN parents p ON p.id=k.parentId WHERE k.studentId IN (?)',
          [ids],
        )),
      );
    await Promise.all(
      [...new Set(targets.map((t) => t.email).filter(Boolean))].map((to) =>
        transport
          .sendMail({
            from: env.SMTP_FROM || env.SMTP_USER,
            to,
            subject: 'Classio · ' + title,
            text:
              'Bonjour,\n\n' +
              title +
              '\n' +
              body +
              '\n\nVotre espace : ' +
              (env.NEXT_PUBLIC_APP_URL || '') +
              '/login\n\nL’équipe Classio',
          })
          .catch(() => {
            failed++;
          }),
      ),
    );
  }
  return { failed };
}
async function reminders() {
  const now = new Date().toLocaleString('sv-SE', { timeZone: 'Africa/Casablanca' });
  for (const l of await query(
    "SELECT l.* FROM lessons l JOIN centers c ON c.id=l.centerId WHERE c.state='Actif' AND l.state='Programmée' AND l.reminded=0 AND TIMESTAMP(l.dayDate,l.starts) BETWEEN ? AND DATE_ADD(?, INTERVAL 1 HOUR)",
    [now, now],
  )) {
    const claim = await query('UPDATE lessons SET reminded=1 WHERE id=? AND reminded=0', [l.id]);
    if (!claim.affectedRows) continue;
    const roster = await query("SELECT studentId FROM enrollments WHERE cohortId=? AND state='Acceptée'", [
      l.cohortId,
    ]);
    await dispatch([
      [[l.teacherId, ...roster.map((r) => r.studentId)], 'Rappel de cours', l.dayDate + ' à ' + l.starts],
    ]);
  }
}
module.exports = { dispatch, reminders, transport };

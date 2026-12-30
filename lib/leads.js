const { check, rows } = require('./pedagogy');
const { text, email, id } = require('./validate');
const { channels } = require('./growth');
const { randomBytes } = require('crypto');
const { today } = require('./availability');
const root = () => (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
const random = () => randomBytes(24).toString('hex');
function contact(v) {
  const fullName = text(v.fullName, 'Nom', { max: 100 }),
    phone = text(v.phone, 'Téléphone', { required: false, max: 32 }).replace(/[ ().-]/g, '');
  check(
    !phone || /^(?:0[5-8]\d{8}|(?:\+|00)212[5-8]\d{8}|\+(?!212)[1-9]\d{7,14})$/.test(phone),
    'Numéro invalide.',
  );
  if (v.email) check(typeof v.email === 'string' && !/[<>,;:"]/.test(v.email), 'Adresse email invalide.');
  check(v.email || phone, 'Précisez un email ou un téléphone.');
  return {
    fullName,
    phone: phone || null,
    email: v.email ? email(v.email) : null,
    needs: text(v.needs, 'Besoins', { max: 3000, required: false }),
  };
}
async function course(db, c, value) {
  const [f] = await rows(db, "SELECT * FROM courses WHERE centerId=? AND id=? AND state='Actif'", [
    c,
    id(value),
  ]);
  check(f, 'Formation indisponible.');
  return f;
}
async function log(db, p, actor, kind, note, dueAt = null) {
  return rows(db, 'INSERT INTO crmHistory SET ?', { prospectId: p, actor, kind, note, dueAt });
}
async function capture(db, c, v, actor = null, campaign = null) {
  const channel = campaign?.channel || (actor ? v.channel : 'Site web');
  check(channels.includes(channel), 'Canal inconnu.');
  const data = contact(v);
  const courseId = campaign?.courseId || v.courseId || null;
  const f = courseId ? await course(db, c, courseId) : null;
  const [old] = await rows(
    db,
    "SELECT id FROM prospects WHERE centerId=? AND enrollmentId IS NULL AND stage<>'Perdu' AND (email=? OR (email IS NULL AND phone=?)) ORDER BY id DESC LIMIT 1 FOR UPDATE",
    [c, data.email, data.phone],
  );
  if (old && !actor) {
    await log(
      db,
      old.id,
      null,
      'Nouvelle demande',
      [channel, f?.name, data.fullName, data.email, data.phone, data.needs].filter(Boolean).join(' · '),
    );
    return old.id;
  }
  check(!old, 'Une fiche existe déjà. Retrouvez-la dans Prospects.');
  const r = await rows(db, 'INSERT INTO prospects SET ?', {
    ...data,
    courseId: f?.id || null,
    channel,
    campaignId: campaign?.id || null,
    centerId: c,
    assignee: actor,
  });
  await log(
    db,
    r.insertId,
    actor,
    'Premier contact',
    [channel, campaign?.title, f?.name].filter(Boolean).join(' · '),
  );
  return r.insertId;
}
async function campaignByToken(db, key) {
  const [m] = await rows(
    db,
    "SELECT m.id,m.centerId,m.courseId,m.title,m.body,m.channel,c.name center FROM campaigns m JOIN centers c ON c.id=m.centerId WHERE token=? AND m.starts<=? AND m.ends>=? AND m.status IN ('Active','En cours','Envoyée','Partielle') AND c.state='Actif'",
    [text(key, 'Lien', { max: 32 }), today(), today()],
  );
  check(m, 'Campagne indisponible ou terminée.');
  return m;
}
module.exports = { course, log, capture, contact, root, random, campaignByToken };

const { query, withTransaction } = require('./db');
const { rows } = require('./pedagogy');
const { notify } = require('./notify');
const { today } = require('./availability');
const { root } = require('./leads');
const { transport } = require('./mail');
function facebook(c) {
  const page = process.env['FB_PAGE_ID_' + c],
    key = process.env['FB_PAGE_TOKEN_' + c],
    v = process.env.FB_GRAPH_VERSION;
  return /^\d+$/.test(page) && key && /^v\d+\.\d+$/.test(v) ? { page, key, v } : null;
}
const link = (m) => root() + '/contact?c=' + m.token;
async function activate(id) {
  const m = await withTransaction(async (db) => {
    const [m] = await rows(
      db,
      "SELECT m.* FROM campaigns m JOIN centers c ON m.centerId=c.id WHERE c.state='Actif' AND m.id=? AND m.status='Planifiée' AND m.starts<=? AND m.ends>=? FOR UPDATE",
      [id, today(), today()],
    );
    if (!m) return;
    const mail = m.channel === 'Email';
    if (mail) {
      const filter =
        m.audience === 'Tous'
          ? ''
          : m.audience === 'Prospects'
            ? " AND EXISTS(SELECT 1 FROM prospects p WHERE p.centerId=s.centerId AND p.email=s.email AND p.enrollmentId IS NULL AND p.stage<>'Perdu')"
            : " AND EXISTS(SELECT 1 FROM users u WHERE u.email=s.email AND u.centerId=s.centerId AND u.role='student' AND u.state='Actif')";
      await db.query(
        'INSERT INTO deliveries(campaignId,subscriberId) SELECT ?,id FROM mailingList s WHERE centerId=? AND active=1' +
          filter,
        [id, m.centerId],
      );
    }
    await db.query('UPDATE campaigns SET status=? WHERE id=?', [
      mail || m.autoPost ? 'En cours' : 'Active',
      id,
    ]);
    return m;
  });
  if (m?.autoPost) {
    let publication = null;
    try {
      const { page, key, v } = facebook(m.centerId);
      const r = await fetch('https://graph.facebook.com/' + v + '/' + page + '/feed', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key },
        body: new URLSearchParams({ message: m.body, link: link(m) }),
        signal: AbortSignal.timeout(15000),
      });
      if (r.ok) publication = (await r.json()).id || null;
    } catch {}
    await query("UPDATE campaigns SET status=?,publication=? WHERE id=? AND status='En cours'", [
      publication ? 'Active' : 'Échec',
      publication,
      id,
    ]);
  }
}
async function deliver(m) {
  if (!transport) return;
  const batch = await query(
    "SELECT subscriberId FROM deliveries WHERE campaignId=? AND status='En attente' LIMIT 30",
    [m.id],
  );
  for (const { subscriberId: s } of batch) {
    const claim = await query(
      "UPDATE deliveries d JOIN campaigns m ON m.id=d.campaignId SET d.status='Traitement',d.sent=UTC_TIMESTAMP() WHERE m.id=? AND m.status='En cours' AND d.subscriberId=? AND d.status='En attente'",
      [m.id, s],
    );
    if (!claim.affectedRows) continue;
    const [sub] = await query('SELECT email,token FROM mailingList WHERE id=? AND centerId=? AND active=1', [
      s,
      m.centerId,
    ]);
    let state = 'Ignoré';
    if (sub && !/[<>,;:"]/.test(sub.email))
      try {
        await transport.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: sub.email,
          subject: m.title,
          text: [
            m.center,
            m.body,
            link(m),
            'Se désabonner de ce centre · ' + root() + '/contact?action=stop&token=' + sub.token,
          ].join('\n\n'),
        });
        state = 'Envoyé';
      } catch {
        state = 'Échec';
      }
    await query('UPDATE deliveries SET status=?,sent=UTC_TIMESTAMP() WHERE campaignId=? AND subscriberId=?', [
      state,
      m.id,
      s,
    ]);
  }
  const [a] = await query(
    "SELECT SUM(status IN ('En attente','Traitement')) pending,SUM(status='Échec') errors,SUM(status='Envoyé') ok FROM deliveries WHERE campaignId=?",
    [m.id],
  );
  if (!Number(a.pending))
    await query("UPDATE campaigns SET status=? WHERE id=? AND status='En cours'", [
      Number(a.errors) ? 'Partielle' : Number(a.ok) ? 'Envoyée' : 'Sans destinataire',
      m.id,
    ]);
}
async function tick() {
  if (global.classioSending) return;
  global.classioSending = true;
  try {
    await query(
      "UPDATE deliveries SET status='Échec' WHERE status='Traitement' AND sent<UTC_TIMESTAMP()-INTERVAL 30 MINUTE",
    );
    for (const h of await query(
      "SELECT h.id,p.id pid,p.fullName,h.note,p.centerId,p.assignee FROM crmHistory h JOIN prospects p ON p.id=h.prospectId JOIN centers c ON c.id=p.centerId WHERE c.state='Actif' AND h.done IS NULL AND h.dueAt<=UTC_TIMESTAMP() AND h.reminded=0 LIMIT 100",
    )) {
      const ids = await query(
        "SELECT id FROM users WHERE centerId=? AND state='Actif' AND (role='director' OR id=?)",
        [h.centerId, h.assignee],
      );
      if (
        ids.length &&
        (await query('UPDATE crmHistory SET reminded=1 WHERE id=? AND reminded=0 AND done IS NULL', [h.id]))
          .affectedRows
      )
        await notify(
          ids.map((x) => x.id),
          {
            type: 'campus',
            title: 'Relance · ' + h.fullName,
            body: h.note.slice(0, 180),
            link: '/crm?id=' + h.pid,
          },
        ).catch(() => query('UPDATE crmHistory SET reminded=0 WHERE id=?', [h.id]));
    }
    await query(
      "UPDATE campaigns SET status='Terminée' WHERE ends<? AND status IN ('Active','Planifiée','En cours','Envoyée','Partielle')",
      [today()],
    );
    for (const m of await query("SELECT id FROM campaigns WHERE status='Planifiée' AND starts<=?", [today()]))
      await activate(m.id);
    for (const m of await query(
      "SELECT m.*,c.name center FROM campaigns m JOIN centers c ON c.id=m.centerId WHERE m.status='En cours' AND m.channel='Email' AND c.state='Actif'",
    ))
      await deliver(m);
  } finally {
    global.classioSending = false;
  }
}
module.exports = { tick, link, facebook, activate };

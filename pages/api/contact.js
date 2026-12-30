import { route, ApiError } from '../../lib/api';
import { query, getPool, withTransaction } from '../../lib/db';
import { check, rows } from '../../lib/pedagogy';
import { id, email } from '../../lib/validate';
import { capture, campaignByToken, random, root } from '../../lib/leads';
import { hit } from '../../lib/rateLimit';
import { transport } from '../../lib/mail';
import { notify } from '../../lib/notify';
export default route({
  GET: {
    public: true,
    handler: async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const m = req.query.c ? await campaignByToken(getPool(), req.query.c) : null;
      if (m && hit('visit:' + m.id + ':' + req.socket.remoteAddress, 1, 1800000).allowed)
        await query('UPDATE campaigns SET visits=visits+1 WHERE id=?', [m.id]);
      const centers = await query("SELECT id,name,city FROM centers WHERE state='Actif' ORDER BY name");
      const courses = await query(
        "SELECT f.id,f.name,f.centerId,f.levelText FROM courses f JOIN centers c ON c.id=f.centerId WHERE c.state='Actif' AND f.state='Actif' ORDER BY f.name",
      );
      res.json({ centers, courses, campaign: m, smtp: !!transport });
    },
  },
  POST: {
    public: true,
    handler: async (req, res) => {
      const v = req.body;
      if (!hit('contact:' + req.socket.remoteAddress, 15, 900000).allowed)
        throw new ApiError(429, 'Réessayez plus tard.');
      if (['confirm', 'stop'].includes(v.action)) {
        check(typeof v.token === 'string' && /^[a-f0-9]{48}$/.test(v.token), 'Lien invalide.');
        const r = await query('UPDATE mailingList SET active=?,token=? WHERE token=? AND active=?', [
          v.action === 'confirm' ? 1 : 0,
          random(),
          v.token,
          v.action === 'confirm' ? 0 : 1,
        ]);
        check(r.affectedRows, 'Lien expiré ou déjà utilisé.');
        return res.json({ ok: true });
      }
      const c = id(v.centerId);
      check(v.consent === true, 'Acceptez de transmettre votre demande au centre.');
      const lead = await withTransaction(async (db) => {
        const [center] = await rows(db, "SELECT name FROM centers WHERE id=? AND state='Actif' FOR UPDATE", [
          c,
        ]);
        check(center);
        const m = v.c ? await campaignByToken(db, v.c) : null;
        check(!m || m.centerId === c);
        const leadId = await capture(db, c, v, null, m);
        let confirm;
        if (v.marketing && v.email && transport) {
          const address = email(v.email);
          const [s] = await rows(db, 'SELECT * FROM mailingList WHERE centerId=? AND email=? FOR UPDATE', [
            c,
            address,
          ]);
          if (!s?.active) {
            confirm = random();
            await db.query(
              'INSERT INTO mailingList(centerId,email,token) VALUES(?,?,?) ON DUPLICATE KEY UPDATE token=VALUES(token)',
              [c, address, confirm],
            );
          }
        }
        return { leadId, confirm, center: center.name };
      });
      const staff = await query(
        "SELECT id FROM users WHERE centerId=? AND state='Actif' AND role IN ('director','receptionist')",
        [c],
      );
      await notify(
        staff.map((x) => x.id),
        {
          type: 'campus',
          title: 'Nouvelle demande',
          body: 'Un prospect souhaite être contacté.',
          link: '/crm?id=' + lead.leadId,
        },
      ).catch(() => {});
      let confirmation = false;
      if (lead.confirm)
        try {
          await transport.sendMail({
            from: process.env.SMTP_FROM || process.env.SMTP_USER,
            to: email(v.email),
            subject: 'Confirmer votre abonnement · ' + lead.center,
            text:
              'Pour recevoir les offres de ' +
              lead.center +
              ', confirmez votre choix sur ' +
              root() +
              '/contact?action=confirm&token=' +
              lead.confirm +
              '\nSinon, ignorez ce message.',
          });
          confirmation = true;
        } catch {}
      res.json({ ok: true, confirmation });
    },
  },
});

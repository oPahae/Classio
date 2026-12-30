import { route } from '../../lib/api';
import { query, withTransaction } from '../../lib/db';
import { rows, check } from '../../lib/pedagogy';
import { course, random } from '../../lib/leads';
import { text, id } from '../../lib/validate';
import { cents } from '../../lib/money';
import { stats, social } from '../../lib/growth';
import { today } from '../../lib/availability';
import { transport } from '../../lib/mail';
import { facebook, link, activate, tick } from '../../lib/outreach';
const roles = ['director'];
const valid = (d) =>
  typeof d === 'string' &&
  /^20\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().startsWith(d);
export default route({
  GET: {
    roles,
    handler: async (req, res, u) => {
      const c = u.centerId;
      const campaigns = await query(
        "SELECT m.*, (SELECT COUNT(*) FROM deliveries WHERE campaignId=m.id AND status='Envoyé') sent,(SELECT COUNT(*) FROM deliveries WHERE campaignId=m.id AND status='Échec') errors,(SELECT COUNT(*) FROM deliveries WHERE campaignId=m.id) targets FROM campaigns m WHERE centerId=? ORDER BY id DESC",
        [c],
      );
      const data = stats(
        await query(
          'SELECT p.campaignId,e.state enrollmentState,e.acceptedAt FROM prospects p LEFT JOIN enrollments e ON e.id=p.enrollmentId WHERE p.centerId=? AND campaignId IS NOT NULL',
          [c],
        ),
        'campaignId',
      );
      const coupons = await query(
        'SELECT k.*,u.fullName,(SELECT COUNT(*) FROM couponUses WHERE couponId=k.id) used FROM coupons k LEFT JOIN users u ON u.id=k.ownerId WHERE k.centerId=? ORDER BY k.id DESC',
        [c],
      );
      const courses = await query("SELECT id,name FROM courses WHERE centerId=? AND state='Actif'", [c]);
      const [a] = await query('SELECT COUNT(*) n FROM mailingList WHERE active=1 AND centerId=?', [c]);
      res.json({
        campaigns: campaigns.map((m) => ({ ...m, link: link(m), ...data.find((x) => x.key === m.id) })),
        coupons,
        courses,
        subscribers: a.n,
        smtp: !!transport,
        facebook: !!facebook(c),
        today: today(),
      });
    },
  },
  POST: {
    roles,
    handler: async (req, res, u) => {
      const c = u.centerId,
        v = req.body;
      const result = await withTransaction(async (db) => {
        await db.query('SELECT id FROM centers WHERE id=? FOR UPDATE', [c]);
        if (v.action === 'toggle') {
          const x = await rows(db, 'UPDATE coupons SET enabled=1-enabled WHERE id=? AND centerId=?', [
            id(v.id),
            c,
          ]);
          check(x.affectedRows);
          return {};
        }
        if (['launch', 'stop'].includes(v.action)) {
          const [m] = await rows(db, 'SELECT * FROM campaigns WHERE id=? AND centerId=? FOR UPDATE', [
            id(v.id),
            c,
          ]);
          check(m);
          if (v.action === 'launch') {
            check(m.status === 'Brouillon' && m.ends >= today(), 'Vérifiez les dates du brouillon.');
            if (m.courseId) await course(db, c, m.courseId);
            if (m.channel === 'Email') check(transport, 'Configurez le serveur SMTP.');
            if (m.autoPost) check(facebook(c), 'Page Facebook non configurée.');
          } else check(!['Terminée', 'Arrêtée'].includes(m.status));
          await db.query('UPDATE campaigns SET status=? WHERE id=?', [
            v.action === 'launch' ? 'Planifiée' : 'Arrêtée',
            m.id,
          ]);
          return { id: m.id };
        }
        check(
          valid(v.starts) && valid(v.ends) && v.ends >= v.starts && v.ends >= today(),
          'Vérifiez les dates.',
        );
        const common = {
          centerId: c,
          courseId: v.courseId ? (await course(db, c, v.courseId)).id : null,
          starts: v.starts,
          ends: v.ends,
        };
        if (v.action === 'coupon') {
          const code = text(v.code, 'Code', { max: 32 }).toUpperCase();
          check(
            /^[A-Z0-9_-]{3,32}$/.test(code) && !/^(BONUS|PAR)-/.test(code),
            'Choisissez un code de 3 à 32 caractères sans espace ni préfixe réservé.',
          );
          check(
            cents(v.percentOff) >= 100 && cents(v.percentOff) <= 9900 && id(v.maxUses) <= 1000000,
            'Vérifiez la réduction et le plafond.',
          );
          check(
            !(await rows(db, 'SELECT id FROM coupons WHERE code=? AND centerId=?', [code, c])).length,
            'Code déjà utilisé.',
          );
          await db.query('INSERT INTO coupons SET ?', {
            ...common,
            kind: 'Promotion',
            code,
            percentOff: Number(v.percentOff),
            maxUses: id(v.maxUses),
          });
          return {};
        }
        check(v.action === 'save' && [...social, 'Email', 'Site web', 'Autre'].includes(v.channel));
        check(['Tous', 'Étudiants', 'Prospects'].includes(v.audience));
        check(!Number(v.budget || 0) || cents(v.budget), 'Budget invalide.');
        const data = {
          ...common,
          title: text(v.title, 'Titre', { max: 140 }),
          body: text(v.body, 'Message', { max: 4000 }),
          budget: cents(v.budget),
          channel: v.channel,
          audience: v.audience,
          autoPost: v.channel === 'Facebook' && v.autoPost ? 1 : 0,
        };
        if (v.id) {
          const r = await rows(
            db,
            "UPDATE campaigns SET ? WHERE centerId=? AND id=? AND status='Brouillon'",
            [data, c, id(v.id)],
          );
          check(r.affectedRows, 'Brouillon indisponible.');
          return { id: v.id };
        }
        return {
          id: (await rows(db, 'INSERT INTO campaigns SET ?', { ...data, token: random().slice(0, 32) }))
            .insertId,
        };
      });
      if (v.action === 'launch') {
        await activate(result.id);
        tick().catch(() => {});
      }
      res.json(result);
    },
  },
});

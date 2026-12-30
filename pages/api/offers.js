import { route } from '../../lib/api';
import { query, withTransaction } from '../../lib/db';
import { rows, check } from '../../lib/pedagogy';
import { today, shift } from '../../lib/availability';
import { random } from '../../lib/leads';
import { token, validate } from '../../lib/perks';
import { id } from '../../lib/validate';
const roles = ['student'];
const eligible = (u) => [
  "SELECT id FROM enrollments WHERE studentId=? AND centerId=? AND state IN ('Acceptée','Terminée') LIMIT 1",
  [u.id, u.centerId],
];
export default route({
  GET: {
    roles,
    handler: async (req, res, u) => {
      const codes = await query(
        'SELECT k.*, (SELECT COUNT(*) FROM couponUses WHERE couponId=k.id) used,(SELECT COUNT(*) FROM couponUses WHERE couponId=k.id AND rewardId IS NOT NULL) validated FROM coupons k WHERE ownerId=? AND centerId=? AND ends>=? AND enabled=1 ORDER BY id DESC',
        [u.id, u.centerId, today()],
      );
      const [s] = await query('SELECT active FROM mailingList WHERE email=? AND centerId=?', [
        u.email,
        u.centerId,
      ]);
      res.json({
        codes,
        eligible: !!(await query(...eligible(u))).length,
        active: !!s?.active,
        center: !!u.centerId,
      });
    },
  },
  POST: {
    roles,
    handler: async (req, res, u) => {
      const result = await withTransaction(async (db) => {
        const [me] = await rows(db, 'SELECT * FROM users WHERE id=? FOR UPDATE', [u.id]);
        if (req.body.action === 'preview') {
          const [f] = await rows(
            db,
            "SELECT f.* FROM courses f JOIN centers c ON f.centerId=c.id WHERE f.id=? AND c.state='Actif' AND f.state='Actif'",
            [id(req.body.courseId)],
          );
          check(f && (!me.centerId || me.centerId === f.centerId));
          const { q, coupon } = await validate(db, f.centerId, u.id, f, req.body.code);
          return { ...q, percent: coupon.percentOff };
        }
        check(me.centerId, 'Sélectionnez votre centre en vous inscrivant à une formation.');
        if (req.body.action === 'subscribe') {
          check(!/[<>,;:"]/.test(me.email), 'Adresse email invalide.');
          await db.query(
            'INSERT INTO mailingList(centerId,email,token,active) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE active=VALUES(active), token=VALUES(token)',
            [me.centerId, me.email, random(), req.body.active === true ? 1 : 0],
          );
        } else {
          check(req.body.action === 'refer' && (await rows(db, ...eligible(me))).length);
          check(
            !(
              await rows(
                db,
                "SELECT id FROM coupons WHERE ownerId=? AND centerId=? AND kind='Parrainage' AND ends>=?",
                [me.id, me.centerId, today()],
              )
            ).length,
            'Code existant ou suspendu par le centre.',
          );
          await db.query('INSERT INTO coupons SET ?', {
            centerId: me.centerId,
            kind: 'Parrainage',
            code: 'PAR-' + token(),
            ownerId: me.id,
            percentOff: 10,
            maxUses: 1000000,
            starts: today(),
            ends: shift(today(), 365),
          });
        }
        return { ok: true };
      });
      res.json(result);
    },
  },
});

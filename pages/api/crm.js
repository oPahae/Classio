import { route, ApiError } from '../../lib/api';
import { query, withTransaction } from '../../lib/db';
import { check, rows } from '../../lib/pedagogy';
import { id, text } from '../../lib/validate';
import { course, capture, contact, log } from '../../lib/leads';
import { stages, stats } from '../../lib/growth';
import { saveUser, clean } from '../../lib/school';
import { reserve, sync } from '../../lib/perks';
import { dispatch, transport } from '../../lib/mail';
import { quote, dh } from '../../lib/money';
import { issue } from '../../lib/finance';
import { today } from '../../lib/availability';
const staff = ['director', 'receptionist'];
export default route({
  GET: {
    roles: staff,
    handler: async (req, res, u) => {
      const c = u.centerId;
      const list = await query(
        'SELECT p.*,e.studentId,e.state enrollmentState,e.acceptedAt,m.title campaign,usr.fullName owner FROM prospects p LEFT JOIN enrollments e ON e.id=p.enrollmentId LEFT JOIN campaigns m ON m.id=p.campaignId LEFT JOIN users usr ON usr.id=p.assignee WHERE p.centerId=? ORDER BY p.id DESC',
        [c],
      );
      const history = await query(
        'SELECT h.*,u.fullName author FROM crmHistory h JOIN prospects p ON p.id=h.prospectId LEFT JOIN users u ON u.id=h.actor WHERE p.centerId=? ORDER BY h.id DESC',
        [c],
      );
      const courses = await query(
        "SELECT id,name,mode,levelText,hours,hourlyRate,promoPercent FROM courses WHERE centerId=? AND state='Actif' ORDER BY name",
        [c],
      );
      const groups = await query(
        "SELECT g.id,g.name,g.courseId,g.capacity,(SELECT COUNT(*) FROM enrollments WHERE cohortId=g.id AND state='Acceptée') occupied FROM cohorts g WHERE g.centerId=? AND g.state='Actif' AND g.lastDay>=?",
        [c, today()],
      );
      const team = await query(
        "SELECT id,fullName FROM users WHERE role IN ('director','receptionist') AND centerId=? AND state='Actif'",
        [c],
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json({ list, history, courses, groups, team, channels: stats(list), smtp: !!transport });
    },
  },
  POST: {
    roles: staff,
    handler: async (req, res, u) => {
      const c = u.centerId,
        v = req.body;
      let mail,
        events = [];
      const result = await withTransaction(async (db) => {
        await db.query('SELECT id FROM centers WHERE id=? FOR UPDATE', [c]);
        if (v.action === 'create') return { id: await capture(db, c, v, u.id) };
        const [p] = await rows(db, 'SELECT * FROM prospects WHERE id=? AND centerId=? FOR UPDATE', [
          id(v.id),
          c,
        ]);
        check(p);
        const add = (k, n, d) => log(db, p.id, u.id, k, n, d);
        if (v.action === 'done') {
          const r = await rows(
            db,
            'UPDATE crmHistory SET done=UTC_TIMESTAMP() WHERE id=? AND prospectId=? AND dueAt IS NOT NULL AND done IS NULL',
            [id(v.historyId), p.id],
          );
          check(r.affectedRows, 'Relance déjà traitée.');
          await db.query(
            "UPDATE prospects SET stage='Contacté' WHERE id=? AND stage='À relancer' AND NOT EXISTS (SELECT 1 FROM crmHistory WHERE prospectId=? AND dueAt IS NOT NULL AND done IS NULL)",
            [p.id, p.id],
          );
          await add('Relance traitée', text(v.note, 'Compte rendu', { max: 2000 }));
        } else if (v.action === 'contact') {
          check(['Appel', 'Email', 'Rencontre', 'Réseau social', 'Note'].includes(v.kind));
          await add(v.kind, text(v.note, 'Note', { max: 3000 }));
          await db.query("UPDATE prospects SET stage='Contacté' WHERE id=? AND stage='Nouveau'", [p.id]);
        } else {
          check(!p.enrollmentId, 'Ce prospect est déjà rattaché à une inscription.');
          if (v.action === 'edit') {
            const data = contact(v);
            check(stages.includes(v.stage));
            const assignee = id(v.assignee);
            check(
              (
                await rows(
                  db,
                  "SELECT id FROM users WHERE centerId=? AND id=? AND role IN ('director','receptionist') AND state='Actif'",
                  [c, assignee],
                )
              ).length,
            );
            await db.query('UPDATE prospects SET ? WHERE id=?', [
              {
                ...data,
                assignee,
                stage: v.stage,
                courseId: v.courseId ? (await course(db, c, v.courseId)).id : null,
              },
              p.id,
            ]);
            if (v.stage === 'Perdu')
              await db.query(
                'UPDATE crmHistory SET done=UTC_TIMESTAMP() WHERE prospectId=? AND dueAt IS NOT NULL AND done IS NULL',
                [p.id],
              );
            await add('Fiche modifiée', v.stage + ' · ' + data.needs);
          } else if (v.action === 'follow') {
            const due = new Date(v.dueAt);
            check(Number.isFinite(+due) && due.getTime() > Date.now(), 'Choisissez une date future.');
            await add('Relance', text(v.note, 'Objet', { max: 500 }), due);
            await db.query("UPDATE prospects SET stage='À relancer',assignee=? WHERE id=?", [u.id, p.id]);
          } else if (v.action === 'offer') {
            const f = await course(db, c, v.courseId),
              q = quote(f);
            const note = [
              f.name,
              f.mode,
              f.levelText,
              f.hours && f.hours + ' h',
              q.total ? dh(q.total) : 'Tarif à confirmer',
              text(v.note, 'Détails', { required: false, max: 1500 }),
            ]
              .filter(Boolean)
              .join(' · ');
            if (v.send) {
              check(p.email && transport, 'Adresse ou serveur SMTP manquant.');
              mail = { to: p.email, subject: 'Proposition de formation · ' + f.name, text: note };
            }
            await db.query("UPDATE prospects SET courseId=?,stage='Offre proposée' WHERE id=?", [f.id, p.id]);
            await add('Proposition', note);
          } else if (v.action === 'convert') {
            check(v.confirm === true && p.email, 'Vérifiez l’email et confirmez la demande du prospect.');
            const f = await course(db, c, v.courseId);
            const [existing] = await rows(
              db,
              'SELECT id,centerId,role,state FROM users WHERE email=? FOR UPDATE',
              [p.email],
            );
            let studentId;
            if (existing) {
              check(
                existing.centerId === c && existing.role === 'student' && existing.state === 'Actif',
                'Compte indisponible pour ce centre. Si le compte est sans centre, invitez l’étudiant à demander cette formation dans son espace.',
              );
              studentId = existing.id;
            } else {
              check(v.password, 'Indiquez un mot de passe provisoire pour le nouveau compte.');
              const data = clean('students', {
                name: p.fullName,
                email: p.email,
                password: v.password,
                phone: p.phone || '',
                goal: p.needs,
                state: 'Actif',
                consent: 'Accord enregistré',
              });
              studentId = await saveUser(db, 'students', data, null, c);
            }
            const [prior] = await rows(
              db,
              "SELECT id FROM enrollments WHERE courseId=? AND studentId=? AND state IN ('En attente','Acceptée') FOR UPDATE",
              [f.id, studentId],
            );
            let enrollmentId = prior?.id;
            if (prior) {
              check(
                !(await rows(db, 'SELECT id FROM prospects WHERE enrollmentId=?', [prior.id])).length,
                'Cette inscription est déjà liée à un prospect.',
              );
              check(
                !v.cohortId && !v.code,
                'Inscription existante. Laissez le groupe et le code vides pour la rattacher.',
              );
            } else {
              const coupon = await reserve(db, c, studentId, f, v.code);
              const row = { centerId: c, studentId, courseId: f.id, state: 'En attente' };
              if (v.cohortId) {
                const [g] = await rows(
                  db,
                  "SELECT * FROM cohorts WHERE id=? AND centerId=? AND courseId=? AND state='Actif' AND lastDay>=? FOR UPDATE",
                  [id(v.cohortId), c, f.id, today()],
                );
                check(g, 'Groupe indisponible.');
                const [n] = await rows(
                  db,
                  "SELECT COUNT(*) n FROM enrollments WHERE cohortId=? AND state='Acceptée'",
                  [g.id],
                );
                check(n.n < g.capacity, 'Groupe complet.');
                Object.assign(row, { cohortId: g.id, state: 'Acceptée', acceptedAt: new Date() });
              }
              enrollmentId = (await rows(db, 'INSERT INTO enrollments SET ?', row)).insertId;
              await sync(db, enrollmentId, row, coupon, events);
              if (row.cohortId && Number(f.hourlyRate)) await issue(db, enrollmentId, c, {}, events, true);
              events.push([[studentId], 'Inscription · ' + row.state, f.name, '/campus/enrollments']);
            }
            await db.query("UPDATE prospects SET enrollmentId=?,stage='Inscription',courseId=? WHERE id=?", [
              enrollmentId,
              f.id,
              p.id,
            ]);
            await db.query(
              'UPDATE crmHistory SET done=UTC_TIMESTAMP() WHERE prospectId=? AND dueAt IS NOT NULL AND done IS NULL',
              [p.id],
            );
            await add(
              'Inscription',
              f.name + ' · #' + enrollmentId + (existing ? ' · compte existant' : ' · compte créé'),
            );
            return { enrollmentId };
          } else throw new ApiError(400, 'Action inconnue.');
        }
        return { id: p.id };
      });
      if (mail) {
        let sent = true;
        try {
          await transport.sendMail({ ...mail, from: process.env.SMTP_FROM || process.env.SMTP_USER });
        } catch {
          sent = false;
        }
        await query('INSERT INTO crmHistory SET ?', {
          prospectId: result.id,
          actor: u.id,
          kind: 'Email',
          note: sent ? 'Proposition envoyée' : 'Échec d’envoi de la proposition',
        });
        result.failed = !sent;
      }
      if (events.length) await dispatch(events).catch(() => {});
      res.json(result);
    },
  },
});

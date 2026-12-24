const { query, withTransaction } = require('./db');
const { id, ApiError } = require('./validate');
const { today } = require('./availability');
const { balance, cents, sum, quote, dh } = require('./money');
const { dispatch } = require('./mail');
const check = (v, msg) => {
  if (!v) throw new ApiError(msg ? 400 : 403, msg || 'Accès refusé.');
};
const rows = async (db, s, p) => (await db.query(s, p))[0];
const one = async (...args) => (await rows(...args))[0];
const label = (v) => (typeof v === 'string' ? v.trim().slice(0, 240) : '');
function day(v) {
  check(
    /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v,
    'Date invalide.',
  );
  return v;
}
const base = ` FROM enrollments e JOIN users u ON u.id=e.studentId JOIN courses f ON f.id=e.courseId
 JOIN centers z ON z.id=e.centerId LEFT JOIN cohorts g ON g.id=e.cohortId LEFT JOIN bills b ON b.enrollmentId=e.id LEFT JOIN couponUses cu ON cu.enrollmentId=e.id LEFT JOIN coupons cp ON cp.id=cu.couponId `;
const select =
  `SELECT e.id enrollmentId,e.centerId,e.studentId,e.courseId,e.cohortId,e.state,u.fullName,u.avatarMime,z.name centerName,z.address,z.phone,g.name groupName,
 f.name,f.levelText,f.hours courseHours,f.hourlyRate,GREATEST(COALESCE(cu.percentOff,0),COALESCE(f.promoPercent,0)) promoPercent,IF(cu.percentOff>=COALESCE(f.promoPercent,0),cp.code,NULL) couponCode,b.id,b.courseName,b.hours,b.rate,b.issued,b.gross,b.discount,b.promotion` +
  base;
async function issue(db, enrollmentId, centerId, input, events, automatic = false) {
  const e = await one(db, select + 'WHERE e.id=? AND e.centerId=? AND e.transferred=0 FOR UPDATE', [
    enrollmentId,
    centerId,
  ]);
  check(e);
  if (e.id && automatic) return;
  check(!e.id && !['Refusée', 'Annulée'].includes(e.state), 'Facturation indisponible.');
  const q = quote({ ...e, hours: e.courseHours });
  check(q.total > 0 && q.total <= 99999999999, 'Complétez le volume horaire et le tarif de la formation.');
  const date = day(input.date || today());
  const record = {
    enrollmentId,
    courseName: e.name,
    rate: e.hourlyRate,
    hours: e.courseHours,
    gross: q.gross,
    discount: q.discount,
    promotion: q.discount ? (e.couponCode?'Code '+e.couponCode+' · ':'Promotion ') + e.promoPercent + ' %' : null,
    issued: today(),
  };
  const result = await rows(db, 'INSERT INTO bills SET ?', [record]);
  await rows(db, 'INSERT INTO dues SET ?', [{ billId: result.insertId, dueDate: date, amount: q.total }]);
  events.push([
    [e.studentId],
    'Nouvelle facture',
    e.name + ' · ' + dh(q.total) + ' · Échéance du ' + date,
    '/finance',
  ]);
  return result.insertId;
}
async function detail(db, b) {
  const entries = await rows(db, 'SELECT * FROM ledger WHERE billId=? ORDER BY id', [b.id]);
  const plan = await rows(db, 'SELECT * FROM dues WHERE billId=? ORDER BY dueDate,id', [b.id]);
  return { ...b, entries, ...balance(b, entries, plan, today()) };
}
async function payroll(db, centerId) {
  const lessons = await rows(
    db,
    `SELECT l.id,l.cohortId,l.teacherId,l.dayDate,l.starts,l.ends,g.name groupName,f.name courseName,u.fullName,u.avatarMime,
 t.sharePercent,p.amount previousAmount,p.paid previousDate,TIME_TO_SEC(TIMEDIFF(l.ends,l.starts))/60 duration
 FROM lessons l JOIN users u ON u.id=l.teacherId JOIN teacherProfiles t ON t.userId=l.teacherId
 JOIN cohorts g ON g.id=l.cohortId JOIN courses f ON f.id=g.courseId LEFT JOIN earnings p ON p.lessonId=l.id
 WHERE l.centerId=? AND l.state='Terminée' AND l.teacherPresent=1 AND l.dayDate<=?
 ORDER BY l.dayDate,l.starts,l.id`,
    [centerId, today()],
  );
  const receipts = await rows(
    db,
    `SELECT e.cohortId,b.id billId,b.hours,x.dayDate,IF(x.kind='refund',-x.amount,x.amount) amount
 FROM ledger x JOIN bills b ON b.id=x.billId JOIN enrollments e ON e.id=b.enrollmentId
 WHERE e.centerId=? AND e.cohortId IS NOT NULL AND x.kind IN ('payment','refund') ORDER BY x.dayDate,x.id`,
    [centerId],
  );
  const payments = await rows(
    db,
    `SELECT p.lessonId,p.paid,p.amount,p.sharePercent FROM sharePayments p JOIN lessons l ON l.id=p.lessonId WHERE l.centerId=? ORDER BY p.id`,
    [centerId],
  );
  return require('./shares').allocate(lessons, receipts, payments);
}
async function guardLesson(db, old, row) {
  if (
    ['teacherId', 'starts', 'ends', 'dayDate', 'state', 'teacherPresent'].some(
      (k) => row[k] !== undefined && row[k] !== old[k],
    )
  ) {
    const paid =
      (await one(db, 'SELECT paid FROM earnings WHERE lessonId=? FOR UPDATE', [old.id])) ||
      (await one(db, 'SELECT paid FROM sharePayments WHERE lessonId=? LIMIT 1 FOR UPDATE', [old.id]));
    check(!paid?.paid, 'Cette séance a été réglée. Ses horaires, sa présence et son professeur sont verrouillés.');
  }
}
async function load(u) {
  const { role, centerId: c, id: uid } = u;
  const d = { today: today() };
  if (role === 'super_admin') {
    d.centers = await query('SELECT id,name FROM centers ORDER BY name');
    d.licenses = await query(
      'SELECT l.*,c.name FROM licenses l JOIN centers c ON c.id=l.centerId ORDER BY monthKey DESC,l.id DESC',
    );
    return d;
  }
  if (role === 'teacher' || role === 'director') {
    d.work = await payroll(require('./db').getPool(), c);
    if (role === 'teacher') {
      d.sharePercent =
        (await query('SELECT sharePercent FROM teacherProfiles WHERE userId=?', [uid]))[0]?.sharePercent ?? null;
      d.work = d.work.filter((l) => l.teacherId === uid).map(({ changes, ...item }) => item);
      return d;
    }
    d.costs = await query('SELECT * FROM costs WHERE centerId=? ORDER BY dayDate DESC,id DESC', [c]);
    d.assignments = await query(
      'SELECT a.cohortId,u.fullName,t.sharePercent FROM assignments a JOIN users u ON u.id=a.teacherId JOIN teacherProfiles t ON t.userId=u.id WHERE a.centerId=?',
      [c],
    );
  }
  check(['student', 'director', 'receptionist'].includes(role));
  const student = role === 'student';
  const items = await query(
    select +
      "WHERE e.centerId=? AND e.transferred=0 AND (b.id IS NOT NULL OR e.state NOT IN ('Annulée','Refusée')) " +
      (student ? 'AND e.studentId=? ' : '') +
      'ORDER BY b.id IS NULL,b.id DESC,e.id DESC',
    student ? [c, uid] : [c],
  );
  const ids = items.filter((b) => b.id).map((b) => b.id);
  const entries = ids.length
    ? await query(
        'SELECT id,billId,dayDate,amount,kind,method,memo,referenceId FROM ledger WHERE billId IN (?) ORDER BY id',
        [ids],
      )
    : [];
  const dues = ids.length ? await query('SELECT * FROM dues WHERE billId IN (?) ORDER BY dueDate,id', [ids]) : [];
  const orders = ids.length
    ? await query(
        "SELECT billId,token,amount,euros,status FROM paypalOrders WHERE billId IN (?) AND status IN ('capturing','pending','approved') ORDER BY created DESC",
        [ids],
      )
    : [];
  const index = (list) => {
    const out = new Map();
    for (const item of list) {
      if (!out.has(item.billId)) out.set(item.billId, []);
      out.get(item.billId).push(item);
    }
    return out;
  };
  const linesByBill = index(entries),
    duesByBill = index(dues);
  d.bills = items.map((b) => {
    if (!b.id) return { ...b, estimate: quote({ ...b, hours: b.courseHours }).total };
    const lines = linesByBill.get(b.id) || [];
    return {
      ...b,
      entries: lines,
      ...balance(b, lines, duesByBill.get(b.id) || [], d.today),
      order: orders.find((o) => o.billId === b.id) || null,
    };
  });
  d.paypal = require('./paypal').publicConfig(c);
  if (role === 'director') d.centerId = c;
  return d;
}
async function change(u, x) {
  const events = [],
    c = u.centerId,
    dir = u.role === 'director',
    a = x.action;
  await withTransaction(async (db) => {
    if (u.role === 'super_admin') {
      if (a === 'license') {
        const amount = cents(x.amount);
        check(
          amount &&
            ['Starter', 'Professional', 'Business', 'Enterprise'].includes(x.plan) &&
            /^\d{4}-(0[1-9]|1[012])$/.test(x.month),
          'Offre, mois ou montant invalide.',
        );
        await rows(db, 'INSERT INTO licenses SET ?', [
          { planName: x.plan, monthKey: x.month, amount, centerId: id(x.centerId) },
        ]);
      } else {
        check(a === 'licensePaid');
        await rows(db, 'UPDATE licenses SET paid=? WHERE id=? AND paid IS NULL', [today(), id(x.id)]);
      }
      return;
    }
    check(c);
    await rows(db, 'SELECT id FROM centers WHERE id=? FOR UPDATE', [c]);
    if (a === 'salary') {
      check(dir);
      check(Array.isArray(x.ids) && x.ids.length > 0 && x.ids.length <= 1000, 'Sélection invalide.');
      const ids = x.ids.map((i) => id(i));
      const chosen = new Set(ids);
      const list = (await payroll(db, c)).filter((l) => chosen.has(l.id));
      check(
        list.length === ids.length &&
          list.every((l) => l.teacherId === list[0].teacherId && l.outstanding > 0) &&
          sum(list, (l) => l.outstanding) === x.total,
        'Part ou sélection modifiée. Actualisez la page.',
      );
      await rows(db, 'INSERT INTO sharePayments(lessonId,sharePercent,amount,paid,actor) VALUES ?', [
        list.map((l) => [l.id, l.sharePercent, l.outstanding, today(), u.id]),
      ]);
      events.push([
        [list[0].teacherId],
        'Rémunération enregistrée',
        dh(x.total) + ' marqués comme payés par le centre.',
        '/finance',
      ]);
      return;
    }
    if (a === 'cost') {
      check(dir);
      const category = label(x.category).slice(0, 100),
        amount = cents(x.amount);
      check(category && amount && day(x.date) <= today(), 'Vérifiez le montant, la catégorie et la date.');
      await rows(db, 'INSERT INTO costs SET ?', [
        { centerId: c, category, amount, dayDate: x.date, memo: label(x.memo), actor: u.id },
      ]);
      return;
    }
    check(dir || u.role === 'receptionist');
    if (a === 'issue') return issue(db, id(x.enrollmentId), c, x, events);
    const b = await one(db, select + 'WHERE b.id=? AND e.centerId=? FOR UPDATE', [id(x.id), c]);
    check(b);
    const v = await detail(db, b);
    const notify = (title, body) => events.push([[b.studentId], title, b.courseName + ' · ' + body, '/finance']);
    if (a === 'remind') {
      check(v.due > 0, 'Facture soldée.');
      notify('Rappel de paiement', 'Reste à payer ' + dh(v.due));
      return;
    }
    check(
      !(await one(
        db,
        "SELECT token FROM paypalOrders WHERE billId=? AND status IN ('capturing','pending') FOR UPDATE",
        [b.id],
      )),
      'Paiement PayPal en cours de vérification.',
    );
    check(x.version === v.entries.length, 'Le solde a changé. Actualisez avant de continuer.');
    if (a === 'plan') {
      check(Array.isArray(x.plan) && x.plan.length && x.plan.length <= 60, 'Échéancier invalide.');
      const list = x.plan.map((d) => ({ amount: cents(d.amount), dueDate: day(d.date) }));
      check(
        list.every((d, i) => d.amount && (!i || d.dueDate > list[i - 1].dueDate)) && sum(list) === v.net,
        'Les dates doivent être croissantes et le total égal au net facturé.',
      );
      await rows(db, 'DELETE FROM dues WHERE billId=?', [b.id]);
      await rows(db, 'INSERT INTO dues(billId,amount,dueDate) VALUES ?', [
        list.map((d) => [b.id, d.amount, d.dueDate]),
      ]);
      notify('Nouvel échéancier', list.length + ' échéance(s) à consulter.');
      return;
    }
    const amount = cents(x.amount),
      memo = label(x.memo),
      method = label(x.method).slice(0, 80);
    check(amount > 0, 'Montant invalide.');
    if (a === 'payment')
      check(
        amount <= v.due &&
          method &&
          method.toLowerCase() !== 'paypal' &&
          !['Annulée', 'Refusée', 'Abandonnée'].includes(b.state),
        'Vérifiez le mode, le statut et le reste à payer.',
      );
    else if (a === 'credit')
      check(dir && amount <= v.net && memo, 'Indiquez un motif et vérifiez le montant de l’avoir.');
    else if (a === 'refund')
      check(
        dir && amount <= v.excess && memo && method,
        'Émettez un avoir et précisez le remboursement effectué.',
      );
    else check(false);
    await rows(db, 'INSERT INTO ledger SET ?', [
      {
        billId: b.id,
        kind: a,
        dayDate: today(),
        method: a === 'credit' ? null : method,
        memo,
        amount,
        actor: u.id,
      },
    ]);
    notify(
      { payment: 'Paiement enregistré', refund: 'Remboursement enregistré', credit: 'Avoir émis' }[a],
      dh(amount),
    );
  });
  await dispatch(events).catch(() => {});
}
async function remind() {
  const now = today();
  const list = await query(
    `SELECT DISTINCT b.*,e.studentId,e.centerId FROM bills b JOIN enrollments e ON e.id=b.enrollmentId JOIN dues d ON d.billId=b.id JOIN centers c ON c.id=e.centerId WHERE c.state='Actif' AND e.state IN ('Acceptée','En attente','Terminée') AND DATEDIFF(d.dueDate,?) IN (3,0,-1,-7,-14,-30) AND (d.reminded IS NULL OR d.reminded<>?)`,
    [now, now],
  );
  for (const b of list) {
    const v = await detail(require('./db').getPool(), b);
    for (const d of v.dues) {
      const days = (Date.parse(d.dueDate) - Date.parse(now)) / 86400000;
      if (!d.due || ![3, 0, -1, -7, -14, -30].includes(days)) continue;
      const r = await query('UPDATE dues SET reminded=? WHERE id=? AND (reminded IS NULL OR reminded<>?)', [
        now,
        d.id,
        now,
      ]);
      if (!r.affectedRows) continue;
      const ids = [b.studentId];
      if (days < 0)
        ids.push(
          ...(
            await query("SELECT id FROM users WHERE centerId=? AND role='director' AND state='Actif'", [
              b.centerId,
            ])
          ).map((u) => u.id),
        );
      await dispatch([
        [
          ids,
          days < 0 ? 'Paiement en retard' : 'Échéance de paiement',
          b.courseName + ' · ' + dh(d.due) + ' · ' + d.dueDate,
          '/finance',
        ],
      ]);
    }
  }
}
module.exports = { issue, guardLesson, load, change, detail, remind, check, one, rows, select };

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateLesson, clean } = require('../lib/school');
const { can } = require('../lib/model');
const lesson = {
  cohortId: 1,
  teacherId: 1,
  roomId: 1,
  dayDate: '2027-01-04',
  starts: '09:00',
  ends: '10:00',
  state: 'Programmée',
};
const d = {
  cohorts: [{ id: 1, capacity: 10, firstDay: '2027-01-01', lastDay: '2027-03-30' }],
  rooms: [{ id: 1, capacity: 10, state: 'Disponible' }],
  assignments: [{ teacherId: 1, cohortId: 1 }],
  slots: [],
  lessons: [],
};
test('Séance compatible et créneaux consécutifs', () =>
  validateLesson(lesson, { ...d, lessons: [{ ...lesson, starts: '08:00', ends: '09:00' }] }));
for (const key of ['roomId', 'cohortId', 'teacherId'])
  test('Chevauchement bloqué pour ' + key, () =>
    assert.throws(
      () =>
        validateLesson(lesson, {
          ...d,
          lessons: [{ ...lesson, roomId: 2, cohortId: 2, teacherId: 2, [key]: 1 }],
        }),
      /Conflit/,
    ),
  );
test('Capacité', () =>
  assert.throws(() => validateLesson(lesson, { ...d, rooms: [{ ...d.rooms[0], capacity: 9 }] }), /petite/));
test('Disponibilité', () =>
  assert.throws(
    () =>
      validateLesson(lesson, {
        ...d,
        slots: [{ teacherId: 1, weekday: 'Lundi', starts: '09:30', ends: '12:00' }],
      }),
    /disponibilités/,
  ));
test('Rôles', () => {
  assert.ok(can('teacher', 'results'));
  assert.ok(!can('student', 'results'));
  assert.ok(!can('director', 'directors'));
  assert.ok(!can('receptionist', 'reception'));
});
test('Validation des notes', () =>
  assert.throws(() => clean('results', { examId: 1, studentId: 2, score: -1, state: 'Publiée' }), /Note/));
test('Formation sans niveau ni durée', () => {
  const c = clean('courses', { name: 'Anglais', mode: 'En ligne', state: 'Actif' });
  assert.equal(c.levelText, null);
  assert.equal(c.hours, null);
});
test('Téléphone local ou international, facultatif', () => {
  const parent = (phone) => clean('parents', { name: 'Amal', phone }).phone;
  assert.equal(parent('06 12 34 56 78'), '0612345678');
  assert.equal(parent('+212 612345678'), '+212612345678');
  assert.equal(parent(''), null);
  assert.throws(() => parent('123'));
});
test('Choix horaire et conservation du texte V2', () => {
  const data = { studentId: 1, courseId: 1, state: 'En attente', preference: 'Soir' };
  assert.throws(() => clean('enrollments', data));
  assert.equal(clean('enrollments', data, data).preference, 'Soir');
  assert.equal(clean('enrollments', { ...data, preference: '18:30' }).preference, '18:30');
});
test('Chaque question exige une réponse mais pas un indice', () => {
  const exam = (questions) =>
    clean('exams', {
      name: 'Oral',
      cohortId: 1,
      dayDate: '2027-01-01',
      kind: 'Oral',
      scale: 20,
      weight: 1,
      questions,
    });
  assert.throws(() => exam([{ prompt: 'Nom ?' }]), /Réponse/);
  assert.equal(JSON.parse(exam([{ prompt: 'Nom ?', answer: 'Amal' }]).questions)[0].answer, 'Amal');
});

const { navigate, period } = require('../lib/calendar');
test('Le mois commence le 1er et se termine au dernier jour', () => {
  for (const [day, count] of [
    ['2026-12-22', 31],
    ['2026-02-01', 28],
    ['2028-02-29', 29],
    ['2026-04-30', 30],
  ]) {
    const days = period(day, 'Mois');
    assert.equal(days.length, count);
    assert.equal(days[0], day.slice(0, 7) + '-01');
    assert.equal(days.at(-1), day.slice(0, 7) + '-' + count);
  }
});
test('Navigation mensuelle aux changements de mois et d’année', () => {
  assert.equal(navigate('2026-12-31', 'Mois', 1), '2027-01-01');
  assert.equal(navigate('2027-01-31', 'Mois', -1), '2026-12-01');
  assert.equal(navigate('2028-01-31', 'Mois', 1), '2028-02-01');
});
test('Semaine du lundi au dimanche et jour unique', () => {
  const week = period('2027-01-03', 'Semaine');
  assert.equal(week[0], '2026-12-28');
  assert.equal(week[6], '2027-01-03');
  assert.deepEqual(period('2028-02-29', 'Jour'), ['2028-02-29']);
});

const { indicators, evolution } = require('../lib/metrics');
test('Abandon explicite, réinscription et exclusion des transferts', () => {
  const enrollments = ['Terminée', 'Acceptée', 'Annulée', 'Abandonnée', 'Refusée', 'Terminée'].map(
    (state, i) => ({
      id: i + 1,
      state,
      studentId: i === 3 ? 2 : 1,
      courseId: 1,
      registered: '2026-10-10',
      transferred: i === 5,
    }),
  );
  const m = indicators({ enrollments, lessons: [] });
  assert.equal(m.total, 3);
  assert.equal(m.abandoned, 1);
  assert.equal(m.renewed, 1);
  assert.equal(m.finished, 1);
  assert.equal(indicators({ enrollments, lessons: [] }, '2026-11').total, 0);
});
test('Présence déclarée des professeurs et répartition par formule', () => {
  const lessons = [1, 1, 0, null, 1].map((teacherPresent, i) => ({
    teacherPresent,
    teacherId: i < 2 ? 1 : i,
    dayDate: '2027-03-01',
    state: i === 4 ? 'Annulée' : 'Terminée',
    mode: i === 0 ? 'Hybride' : 'En ligne',
  }));
  const m = indicators({ lessons, enrollments: [] }, '2027-03');
  assert.equal(m.present, 1);
  assert.equal(m.absent, 1);
  assert.equal(m.pending, 1);
  assert.deepEqual(
    m.modes.map((x) => x.n),
    [0, 3, 1],
  );
});
test('Progression isolée par étudiant, mois et groupe, sans brouillons', () => {
  const data = {
    lessons: [1, 2, 3, 4].map((id) => ({
      id,
      dayDate: id === 4 ? '2027-02-01' : '2027-01-02',
      cohortId: id === 4 ? 2 : 1,
      starts: '09:00',
      state: id === 3 ? 'Annulée' : 'Terminée',
    })),
    attendance: ['Présent', 'En retard', 'Absent', 'Absence justifiée'].map((state, i) => ({
      lessonId: i + 1,
      studentId: 5,
      state,
      oral: i === 0 ? '4' : null,
      participation: i === 0 ? '3' : '5',
    })),
    exams: [1, 2, 3].map((id) => ({
      id,
      dayDate: '2027-01-03',
      weight: id,
      scale: id === 2 ? 10 : 20,
      cohortId: 1,
    })),
    results: [10, 8, 0, 0].map((score, i) => ({
      score,
      examId: i === 3 ? 2 : i + 1,
      studentId: i === 3 ? 6 : 5,
      state: i === 2 ? 'Brouillon' : 'Publiée',
    })),
  };
  const [feb, jan] = evolution(data, 5);
  assert.equal(feb.rate, 0);
  assert.equal(feb.average, null);
  assert.equal(feb.participation, null);
  assert.equal(jan.average, 14);
  assert.equal(jan.late, 1);
  assert.equal(jan.rate, 100);
  assert.equal(jan.oral, 4);
  assert.equal(jan.participation, 4);
  assert.deepEqual(evolution(data, 5, 1), [jan]);
  assert.deepEqual(evolution(data, 7), []);
});
test('Évaluations facultatives sur cinq', () => {
  const a = { lessonId: 1, studentId: 5, state: 'Présent' };
  assert.equal(clean('attendance', a).oral, null);
  assert.throws(() => clean('attendance', { ...a, participation: '6' }));
  assert.equal(clean('attendance', { ...a, observedLevel: 'Intermédiaire' }).observedLevel, 'Intermédiaire');
});
test('Parenté contrôlée et ancienne valeur conservée', () => {
  const item = { studentId: 1, parentId: 2, relation: 'Mère' };
  assert.equal(clean('kin', item).relation, 'Mère');
  const legacy = { ...item, relation: 'Parent proche' };
  assert.throws(() => clean('kin', legacy));
  assert.equal(clean('kin', legacy, legacy).relation, legacy.relation);
});
test('Un abandon conserve la progression dans le groupe quitté', () => {
  const d = {
    enrollments: [{ studentId: 2, courseId: 1, cohortId: 3, state: 'Abandonnée', registered: '2026-11-01' }],
    lessons: [{ id: 1, cohortId: 3, dayDate: '2026-11-05', state: 'Terminée' }],
    attendance: [{ lessonId: 1, studentId: 2, state: 'Présent' }],
    exams: [{ id: 1, cohortId: 3, dayDate: '2026-11-06', scale: 20, weight: 1 }],
    results: [{ examId: 1, studentId: 2, score: 17, state: 'Publiée' }],
  };
  assert.equal(indicators(d).abandoned, 1);
  assert.equal(evolution(d, 2, 3)[0].average, 17);
  assert.equal(evolution(d, 2, 3)[0].rate, 100);
});

const { usage, firstCount, alternatives } = require('../lib/availability');
const available = {
  id: 1,
  opens: '08:00',
  closes: '18:00',
  openDays: '12345',
  state: 'Disponible',
  capacity: 18,
};
test('Occupation horaire pondérée de 11 heures sur 50', () => {
  const rooms = Array.from({ length: 5 }, (_, i) => ({ ...available, id: i + 1 }));
  const lessons = ['16:00', '10:00', '09:00'].map((ends, i) => ({
    ...lesson,
    roomId: i + 1,
    starts: '08:00',
    ends,
  }));
  const result = usage({ rooms, lessons }, lesson.dayDate);
  assert.equal(
    (result.reduce((s, r) => s + r.used, 0) * 100) / result.reduce((s, r) => s + r.available, 0),
    22,
  );
});
test('Fermetures, annulations, chevauchements et limites horaires', () => {
  const rooms = [available, { ...available, state: 'Indisponible', id: 2 }];
  const lessons = [
    lesson,
    { ...lesson, starts: '06:00', ends: '09:45' },
    { ...lesson, ends: '15:00', state: 'Annulée' },
  ];
  assert.deepEqual(
    usage({ rooms, lessons }, lesson.dayDate).map((r) => [r.used, r.available]),
    [[120, 600]],
  );
  assert.equal(usage({ rooms, lessons }, '2027-01-03')[0].available, 0);
});
test('Première admission unique, y compris après transfert ou abandon', () => {
  const rows = [
    { studentId: 1, acceptedAt: '2026-02-02' },
    { studentId: 1, acceptedAt: '2026-03-05' },
    { studentId: 2, state: 'En attente', registered: '2026-03-01' },
    { studentId: 3, state: 'Abandonnée', acceptedAt: '2026-03-01' },
  ];
  assert.equal(firstCount(rows, '2026-03'), 1);
  assert.equal(firstCount(rows, ''), 2);
});
test('Suggestions valides sur toutes les semaines et sans chevauchement', () => {
  const l = { ...lesson, dayDate: '2099-01-05' };
  const data = {
    ...d,
    cohorts: [{ ...d.cohorts[0], firstDay: '2099-01-01', lastDay: '2099-01-31' }],
    rooms: [available],
    lessons: [l, { ...l, dayDate: '2099-01-12', starts: '10:00', ends: '12:00' }],
  };
  const slots = alternatives(l, data, 2, validateLesson);
  assert.ok(slots.length);
  for (const opt of slots)
    for (const delta of [0, 7])
      validateLesson(
        {
          ...l,
          ...opt,
          dayDate: new Date(Date.parse(opt.dayDate) + 86400000 * delta).toISOString().slice(0, 10),
        },
        data,
      );
});

const { quote, balance, cents } = require('../lib/money');
test('Tarification horaire et promotion avec arrondi au centime', () => {
  assert.deepEqual(quote({ hours: '36.00', hourlyRate: '50.00', promoPercent: '10.00' }), {
    gross: 180000,
    discount: 18000,
    total: 162000,
  });
  assert.equal(quote({ hours: 1.5, hourlyRate: '99.99' }).total, 14999);
  assert.equal(quote({ hours: 2 }).total, 0);
});
test('Montants à deux décimales maximum', () => {
  assert.equal(cents('0.01'), 1);
  for (const invalid of ['1.234', '-10', '1e2', undefined, NaN, Infinity]) assert.equal(cents(invalid), 0);
});
const schedule = [
  { amount: 10000, dueDate: '2026-01-01' },
  { amount: 20000, dueDate: '2026-02-01' },
];
const account = (entries, day = '2026-01-09') =>
  balance({ gross: 30000, discount: 0 }, entries, schedule, day);
test('Les règlements couvrent en priorité la plus ancienne tranche', () => {
  const b = account([{ kind: 'payment', amount: 4000 }]);
  assert.equal(b.due, 26000);
  assert.equal(b.late, 6000);
  assert.equal(account([], '2026-01-01').late, 0);
  assert.equal(account([{ kind: 'payment', amount: 15000 }]).dues[1].due, 15000);
});
test('Avoir et remboursement conservent le solde sans double déduction', () => {
  const entries = [
    { kind: 'payment', amount: 30000 },
    { kind: 'credit', amount: 5000 },
  ];
  assert.equal(account(entries).excess, 5000);
  entries.push({ kind: 'refund', amount: 5000 });
  const b = account(entries);
  assert.equal(b.paid, 25000);
  assert.equal(b.late + b.excess + b.due, 0);
});
test('Un avoir réduit la dernière tranche en premier', () => {
  const b = account([{ kind: 'credit', amount: 27000 }]);
  assert.equal(b.dues.length, 1);
  assert.equal(b.late, 3000);
});

const { allocate, provision, totals } = require('../lib/shares');
test('Parts par séance, tranches, remboursement et taux figé', () => {
  const dayDate = '2026-01-01';
  const lessons = [1, 2, 3].map((id) => ({ id, cohortId: 1, duration: 60, sharePercent: 30, dayDate }));
  const receipt = { billId: 1, cohortId: 1, hours: 2, amount: 10000, dayDate };
  assert.equal(totals(allocate(lessons, [receipt], [])).shares, 3000);
  const paid = [{ lessonId: 1, amount: 1500, paid: dayDate, sharePercent: 30 }];
  lessons[0].sharePercent = 50;
  const extra = allocate(lessons, [receipt, receipt], paid);
  assert.equal(extra.find((l) => l.id === 1).outstanding, 1500);
  const refunded = allocate(lessons, [receipt, { ...receipt, amount: -4000 }], paid);
  assert.equal(refunded.find((l) => l.id === 1).excess, 600);
  assert.deepEqual(totals(refunded), { shares: 1800, paid: 1500 });
});
test('CA après parts sur les flux réels, y compris un remboursement ultérieur', () => {
  const bills = [
    {
      cohortId: 1,
      entries: [
        { kind: 'payment', amount: 10000, dayDate: '2026-01-11' },
        { kind: 'credit', amount: 2000, dayDate: '2026-02-11' },
        { kind: 'refund', amount: 2000, dayDate: '2026-02-12' },
      ],
    },
  ];
  const assignments = [{ cohortId: 1, sharePercent: 30 }];
  assert.deepEqual(provision(bills, assignments), {
    missing: false,
    net: 8000,
    commission: 2400,
    remaining: 5600,
  });
  assert.equal(provision(bills, assignments, '2026-02').remaining, -1400);
  assert.equal(provision(bills, []).missing, true);
});

test('QR personnel limité au centre et à 90 secondes', () => {
  const { issue, verify } = require('../lib/checkin');
  const prior = process.env.JWT_SECRET;
  try {
    process.env.JWT_SECRET = require('crypto').randomBytes(32).toString('hex');
    const time = Date.now();
    const token = issue({ id: 13, centerId: 7 }, time);
    assert.equal(verify(token, 7, time + 60000), 13);
    assert.throws(() => verify(token, 7, time + 91000));
    assert.throws(() => verify(token, 8, time));
    assert.throws(() => verify(token.replace('.13.', '.12.'), 7, time));
  } finally {
    if (prior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prior;
  }
});
test('Fenêtre de scan et retard à Casablanca', () => {
  const { status } = require('../lib/checkin');
  const l = { dayDate: '2026-07-10', starts: '10:00', ends: '11:00', state: 'Programmée' };
  const scan = (t) => status(l, new Date('2026-07-10T' + t + ':00Z'));
  assert.throws(() => scan('08:44'));
  assert.equal(scan('08:45'), 'Présent');
  assert.equal(scan('09:00'), 'Présent');
  assert.equal(scan('09:01'), 'En retard');
  assert.throws(() => scan('10:00'));
});
test('Quiz évalué côté serveur, questions incomplètes refusées', () => {
  const { questions, evaluate } = require('../lib/pedagogy');
  const q = { prompt: 'Bonjour ?', options: ['Goodbye', 'Hello'], correct: 1 };
  assert.throws(() => questions([{ ...q, correct: 3 }]));
  assert.throws(() => questions([{ ...q, options: ['Hello', 'Hello'] }]));
  const validated = questions([q, q]);
  assert.throws(() => evaluate(validated, [1]));
  assert.throws(() => evaluate(validated, [1, 2]));
  assert.equal(evaluate(validated, [1, 0]).score, 50);
  assert.equal(evaluate(validated, [1, 1]).score, 100);
});
test('Réseau : calcul pondéré et flux de trésorerie en centimes', () => {
  const { summary } = require('../lib/overview');
  const result = summary([
    { marks: 1, present: 1, revenue: '10000', paid: 3000, points: 20, weights: 1 },
    { marks: 9, present: 1, revenue: -1000, expenses: 1500, points: 30, weights: 3 },
  ]);
  assert.equal(result.rate, 20);
  assert.equal(result.balance, 4500);
  assert.equal(result.grade, 12.5);
  assert.equal(summary([]).rate, null);
});

test('Positionnement : quatre parties de poids égal et seuils indicatifs', () => {
  const { validateSet, mark, classify } = require('../lib/placement');
  const q = { prompt: 'Bonjour ?', options: ['Hello', 'Bye'], correct: 0 };
  assert.throws(() => validateSet([[q]]));
  const parts = validateSet([[q, q], [q], [q], [q]]);
  assert.deepEqual(mark(parts, [[0, 1], [0], [1], [0]]), [10, 20, 0, 20]);
  assert.throws(() => mark(parts, [[0], [0], [1], [0]]));
  assert.throws(() => classify([0, 0, 0, 0], 21));
  for (const [total, band] of [
    [0, 'A1'],
    [19, 'A1'],
    [20, 'A2'],
    [35, 'B1'],
    [50, 'B2'],
    [65, 'C1'],
    [80, 'C2'],
    [100, 'C2'],
  ]) {
    const part = Math.floor(total / 5);
    assert.equal(classify([part, part, part, part], total - 4 * part).band, band);
  }
});
test('La vérification publique exclut les signatures et les certificats révoqués', () => {
  const { publicView, snapshot } = require('../lib/award');
  assert.throws(() => snapshot({ state: 'Acceptée', hours: 20 }, {}));
  assert.throws(() => snapshot({ state: 'Terminée', transferred: 1, hours: 20 }, {}));
  const row = {
    snapshot: JSON.stringify({ name: 'Nom', signature: 'privé', second: 'privé', director: 'Direction' }),
  };
  assert.equal(publicView(row).name, 'Nom');
  assert.ok(!('signature' in publicView(row)) && !('second' in publicView(row)));
  assert.deepEqual(publicView({ ...row, revoked: true }), { status: 'revoked' });
  assert.equal(publicView(null).status, 'unknown');
});

test('CRM · conversion par canal, sans compter les inscriptions en attente', () => {
  const { stats } = require('../lib/growth');
  assert.deepEqual(
    stats([
      { channel: 'Site web', enrollmentState: 'En attente' },
      { channel: 'Site web', acceptedAt: '2026-01-01' },
      { channel: 'Accueil', enrollmentState: 'Terminée' },
    ]),
    [
      { key: 'Site web', count: 2, won: 1, rate: 50 },
      { key: 'Accueil', count: 1, won: 1, rate: 100 },
    ],
  );
});
test('CRM · coordonnées obligatoires et normalisation', () => {
  const { contact } = require('../lib/leads');
  assert.throws(() => contact({ fullName: 'Amina' }));
  assert.throws(() => contact({ fullName: 'Amina', phone: '1234' }));
  assert.equal(contact({ fullName: 'Amina', phone: '06 11 22 33 44' }).phone, '0611223344');
  assert.equal(contact({ fullName: 'Amina', email: 'TEST@example.com' }).email, 'test@example.com');
});
test('Codes · plafond, formation, titulaire et meilleure remise', async () => {
  const { validate } = require('../lib/perks');
  const f = { id: 12, hours: 20, hourlyRate: 50, promoPercent: 5 };
  const promo = { id: 3, courseId: 12, maxUses: 1, percentOff: 15, kind: 'Promotion' };
  const db = (coupon, used = []) => ({
    query: async (sql) => [sql.includes('FROM coupons') ? [coupon] : used],
  });
  const apply = (c, list) => validate(db(c, list), 2, 5, f, 'TEST');
  assert.equal((await apply(promo)).q.total, 85000);
  await assert.rejects(apply(promo, [{ studentId: 7 }]));
  await assert.rejects(apply({ ...promo, courseId: 7 }));
  await assert.rejects(apply({ ...promo, percentOff: 4 }));
  await assert.rejects(apply({ ...promo, kind: 'Bonus', ownerId: 6 }));
  await assert.rejects(apply({ ...promo, kind: 'Parrainage', ownerId: 5 }));
});
test('Parrainage · aucun bonus tant que la demande reste en attente', async () => {
  const { sync } = require('../lib/perks');
  await sync({ query: () => assert.fail('Écriture prématurée') }, 9, { state: 'En attente' }, null, []);
});

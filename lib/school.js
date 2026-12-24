const { requireGroup } = require('./groupStart');
const { tables, times, menu, roles, fields, can } = require('./model');
const { ApiError, id, email, password, text } = require('./validate');
const bcrypt = require('bcrypt');
const { sniffBuffer } = require('./files');
const { withTransaction, getPool } = require('./db');
function check(ok, msg = 'Accès refusé.') {
  if (!ok) throw new ApiError(msg === 'Accès refusé.' ? 403 : 400, msg);
}
const by = (rows, id) => rows?.find((x) => x.id === id);
function clean(k, input, old) {
  const row = {};
  for (const { key, label, type, ref, optional } of fields(k)) {
    let v = input[key];
    if (type === 'password' && old && !v) continue;
    if (type === 'file' && old && typeof v === 'string' && v === old[key] && v.startsWith('/api/private?')) {
      continue;
    }
    if (!v && optional) {
      row[key] = null;
      continue;
    }
    if (type === 'questions') {
      check(Array.isArray(v) && v.length <= 100, 'Questions invalides.');
      row[key] = JSON.stringify(
        v.map((q) => ({
          prompt: text(q?.prompt, 'Énoncé', { max: 4000 }),
          answer: text(q?.answer, 'Réponse attendue', { max: 4000 }),
          hint: text(q?.hint, 'Indice', { required: false, max: 1000 }),
        })),
      );
      continue;
    }
    if (type === 'slot') check(times.includes(v) || old?.preference === v, 'Créneau invalide.');
    if (key === 'phone') {
      check(typeof v === 'string' && /^[+0-9 ().-]+$/.test(v), 'Numéro invalide.');
      v = v.replace(/[ ().-]/g, '');
      check(
        /^(?:0[5-8]\d{8}|(?:\+|00)212[5-8]\d{8}|\+(?!212)[1-9]\d{7,14})$/.test(v) || old?.phone === v,
        'Téléphone invalide. Exemple : 0612345678 ou +212612345678.',
      );
    }
    if (ref) v = id(v, label);
    else if (type === 'email') v = email(v);
    else if (type === 'password') v = password(v);
    else if (['number', 'int', 'score'].includes(type)) {
      check(
        /^\d{1,7}(\.\d{1,2})?$/.test(String(v)) &&
          (+v > 0 || type === 'score') &&
          (type !== 'int' || Number.isInteger(+v)),
        label + ' invalide.',
      );
      v = Number(v);
    } else if (['file', 'image'].includes(type)) {
      check(
        typeof v === 'string' &&
          v.length < 2900000 &&
          /^data:(image\/(png|jpeg|webp)|application\/pdf);base64,[a-z0-9+/=]+$/i.test(v) &&
          (type === 'file' || v.startsWith('data:image/')),
        'Format accepté : image ou PDF de 2 Mo maximum.',
      );
      const [mime, content] = v.split(';base64,');
      check(sniffBuffer(Buffer.from(content, 'base64'), mime.split('/')[1]), 'Fichier non valide.');
    } else {
      v = text(v, label, { max: type === 'area' ? 6000 : ['name', 'specialty'].includes(key) ? 100 : 240 });
      if (type.includes('|') && !(k === 'kin' && key === 'relation' && old?.relation === v))
        check(type.split('|').includes(v), label + ' invalide.');
      if (type === 'time') check(/^([01]\d|2[0-3]):[0-5]\d$/.test(v), 'Horaire invalide.');
      if (type === 'date')
        check(
          /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v),
          'Date invalide.',
        );
    }
    row[key] = v;
  }
  return row;
}
async function data(user, db = getPool()) {
  const { role, centerId, id: uid } = user,
    d = {};
  const keys = role === 'super_admin' ? ['centers', 'directors'] : tables;
  for (const k of keys) {
    if (k === 'qualifications' && !['director', 'teacher'].includes(role)) continue;
    if (k === 'reception' && role !== 'director') continue;
    if (['student', 'teacher'].includes(role) && ['parents', 'kin', 'records'].includes(k)) continue;
    const args = role === 'super_admin' ? [] : [centerId];
    if (roles[k]) {
      const [rows] = await db.query(
        'SELECT u.id,u.fullName AS name,u.email,u.centerId,u.state,u.details,u.createdAt,u.avatarMime,t.specialty,t.bio FROM users u LEFT JOIN teacherProfiles t ON t.userId=u.id WHERE u.role=?' +
          (args.length ? ' AND u.centerId=?' : ''),
        [roles[k], ...args],
      );
      d[k] = rows.map(({ details, avatarMime, ...r }) => ({
        ...((typeof details === 'string' ? JSON.parse(details) : details) || {}),
        ...r,
        avatar: avatarMime ? '/api/files/avatar/' + r.id : null,
      }));
    } else {
      const file = fields(k).find((f) => f.type === 'file');
      const columns = file
        ? [
            'id',
            'centerId',
            ...fields(k).map((f) =>
              f.key === file.key
                ? 'IF(' +
                  f.key +
                  " IS NULL,NULL,CONCAT('/api/private',CHAR(63 USING utf8mb4),'k=" +
                  k +
                  "&id=',id)) AS " +
                  f.key
                : f.key,
            ),
          ].join(',')
        : '*';
      d[k] = (
        await db.query(
          'SELECT ' +
            columns +
            ' FROM ??' +
            (args.length ? ' WHERE ' + (k === 'centers' ? 'id' : 'centerId') + '=?' : '') +
            ' ORDER BY id',
          [k, ...args],
        )
      )[0];
    }
  }
  if (role === 'super_admin') return d;
  if (role === 'student' && !centerId) {
    const [[me]] = await db.query(
      'SELECT id,centerId,fullName AS name,email,details,createdAt,avatarMime FROM users WHERE id=?',
      [uid],
    );
    d.students = [
      {
        ...me,
        avatar: me.avatarMime ? '/api/files/avatar/' + uid : null,
        ...(typeof me.details === 'string' ? JSON.parse(me.details) : me.details),
      },
    ];
  }
  const counts = new Map();
  for (const e of d.enrollments)
    if (e.state === 'Acceptée') {
      if (!counts.has(e.cohortId)) counts.set(e.cohortId, new Set());
      counts.get(e.cohortId).add(e.studentId);
    }
  for (const g of d.cohorts) {
    g.enrolled = counts.get(g.id)?.size || 0;
    g.ready = Boolean(g.startedAt || g.enrolled >= 4);
  }
  if (role === 'director') {
    const [previous] = await db.query(
      'SELECT cohortId,teacherId FROM previousGroupTeachers WHERE centerId=?',
      [centerId],
    );
    for (const g of d.cohorts)
      if (!d.assignments.some((a) => a.cohortId === g.id))
        g.previousTeachers = previous.filter((p) => p.cohortId === g.id).map((p) => p.teacherId);
    const [rates] = await db.query(
      'SELECT t.userId,t.sharePercent FROM teacherProfiles t JOIN users u ON u.id=t.userId WHERE u.centerId=?',
      [centerId],
    );
    for (const t of d.teachers) t.sharePercent = rates.find((x) => x.userId === t.id)?.sharePercent;
  }
  for (const c of d.courses)
    if (c.levelText == null && c.levelId)
      c.levelText = require('./model').title('levels', by(d.levels, c.levelId), d);
  if (role !== 'student')
    for (const e of d.exams) {
      try {
        const qs = JSON.parse(e.questions);
        if (!Array.isArray(qs) || !qs.every((q) => typeof q?.prompt === 'string')) throw Error();
        e.questions = qs;
      } catch {
        e.questions = e.questions ? [{ prompt: e.questions, answer: '', hint: '' }] : [];
      }
    }
  if (['director', 'receptionist'].includes(role)) {
    d.logs = (
      await db.query(
        'SELECT mp.userId,mp.joinedAt,mp.leftAt,m.title,m.lessonId,m.teacherId,m.cohortId FROM meetingParticipants mp JOIN meetings m ON m.id=mp.meetingId JOIN users u ON m.teacherId=u.id WHERE u.centerId=? ORDER BY mp.joinedAt DESC',
        [centerId],
      )
    )[0];
  }
  if (role !== 'director' && role !== 'student') for (const e of d.enrollments) delete e.withdrawalReason;
  if (role === 'receptionist') for (const t of d.teachers) delete t.cv;
  if (!['student', 'teacher'].includes(role)) return d;
  const student = role === 'student';
  const groups = student
    ? d.enrollments.filter((e) => e.studentId === uid && e.state === 'Acceptée').map((e) => e.cohortId)
    : d.assignments.filter((a) => a.teacherId === uid).map((a) => a.cohortId);
  const inside = (r) => groups.includes(r.cohortId);
  if (student) {
    d.profile = d.students.filter((s) => s.id === uid);
    d.courses = d.courses.filter(
      (c) => c.state === 'Actif' || d.enrollments.some((e) => e.studentId === uid && e.courseId === c.id),
    );
    d.enrollments = d.enrollments.filter((e) => e.studentId === uid);
    d.slots = [];
    d.subjects = [];
  } else d.enrollments = d.enrollments.filter((e) => inside(e) && e.state === 'Acceptée');
  if (student) {
    for (const e of d.enrollments) e.groupName = by(d.cohorts, e.cohortId)?.name || null;
  }
  if (student)
    d.previousGroups = d.cohorts
      .filter(
        (g) =>
          !groups.includes(g.id) &&
          d.enrollments.some((e) => e.cohortId === g.id && ['Terminée', 'Abandonnée'].includes(e.state)),
      )
      .map(({ id, name }) => ({ id, name }));
  d.cohorts = d.cohorts.filter((g) => groups.includes(g.id));
  d.assignments = d.assignments.filter(inside);
  if (role === 'teacher') d.qualifications = d.qualifications.filter((q) => q.teacherId === uid);
  d.teachers = d.teachers
    .filter((t) => t.id === uid || d.assignments.some((a) => a.teacherId === t.id))
    .map(({ id, name, specialty, bio, avatar, cv }) => ({
      id,
      name,
      specialty,
      bio,
      avatar,
      ...(!student && id === uid ? { cv } : {}),
    }));
  if (!student) {
    const alumni = new Set(
      [
        ...d.attendance.filter((a) => inside(by(d.lessons, a.lessonId) || {})),
        ...d.results.filter((r) => inside(by(d.exams, r.examId) || {})),
      ].map((x) => x.studentId),
    );
    d.formerStudents = d.students
      .filter((s) => alumni.has(s.id) && !d.enrollments.some((e) => e.studentId === s.id))
      .map(({ id, name, avatar }) => ({ id, name, avatar }));
  }
  d.students = d.students
    .filter((s) => (student ? s.id === uid : d.enrollments.some((e) => e.studentId === s.id)))
    .map(({ id, name, avatar }) => ({ id, name, avatar }));
  d.lessons = d.lessons.filter(
    (l) => inside(l) || (student && d.attendance.some((a) => a.studentId === uid && a.lessonId === l.id)),
  );
  if (student)
    for (const l of d.lessons) {
      delete l.teacherPresent;
      delete l.reportRevision;
    }
  d.rooms = d.rooms.filter((r) => d.lessons.some((l) => l.roomId === r.id));
  d.exams = d.exams
    .filter(
      (x) =>
        inside(x) ||
        (student && d.results.some((r) => r.studentId === uid && r.examId === x.id && r.state === 'Publiée')),
    )
    .map((e) => (student ? { ...e, questions: null } : e));
  d.results = d.results.filter(
    (r) => by(d.exams, r.examId) && (!student || (r.studentId === uid && r.state === 'Publiée')),
  );
  d.attendance = d.attendance.filter((r) => by(d.lessons, r.lessonId) && (!student || r.studentId === uid));
  d.slots = d.slots.filter((r) => r.teacherId === uid);
  return d;
}
function validateLesson(l, d) {
  if (l.state === 'Annulée') return;
  const g = by(d.cohorts, l.cohortId),
    r = by(d.rooms, l.roomId);
  check(
    l.starts < l.ends && l.dayDate >= g.firstDay && l.dayDate <= g.lastDay,
    'Vérifiez les heures et les dates du groupe.',
  );
  check(
    d.assignments.some((a) => a.teacherId === l.teacherId && a.cohortId === g.id),
    'Professeur non affecté à ce groupe.',
  );
  check(l.mode === 'En ligne' || r, 'Choisissez une salle.');
  if (r)
    check(
      r.capacity >= g.capacity && (r.state === 'Disponible' || l.state === 'Terminée'),
      'Salle indisponible ou trop petite.',
    );
  if (r && r.opens && l.state === 'Programmée')
    check(require('./availability').fits(r, l), 'Salle fermée à cet horaire.');
  const slots = d.slots.filter((s) => s.teacherId === l.teacherId);
  const day = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][
    new Date(l.dayDate).getUTCDay()
  ];
  check(
    !slots.length ||
      slots.some((s) => s.weekday.toLowerCase() === day && s.starts <= l.starts && s.ends >= l.ends),
    'Hors des disponibilités du professeur.',
  );
  const overlap = d.lessons.find(
    (s) =>
      (!l.id || s.id !== l.id) &&
      s.state !== 'Annulée' &&
      s.dayDate === l.dayDate &&
      s.starts < l.ends &&
      s.ends > l.starts &&
      (s.teacherId === l.teacherId || s.cohortId === g.id || (r && s.roomId === r.id)),
  );
  check(!overlap, 'Conflit de professeur, de groupe ou de salle.');
}
async function saveUser(db, k, row, old, centerId) {
  const { password: pwd, name, email, state, photo, specialty, centerId: target, ...details } = row;
  const values = {
    fullName: name,
    email,
    state,
    role: roles[k],
    centerId: target || centerId,
    details: JSON.stringify(details),
  };
  if (pwd) values.passwordHash = await bcrypt.hash(pwd, 12);
  if (photo) {
    values.avatarMime = photo.slice(5, photo.indexOf(';'));
    values.avatarData = Buffer.from(photo.split(',')[1], 'base64');
  }
  if (old) {
    await db.query('UPDATE users SET ? WHERE id=?', [values, old.id]);
    if (k === 'teachers')
      await db.query('UPDATE teacherProfiles SET specialty=? WHERE userId=?', [specialty || '', old.id]);
    return old.id;
  }
  const [result] = await db.query('INSERT INTO users SET ?', values);
  if (k === 'teachers')
    await db.query("INSERT INTO teacherProfiles(userId,specialty,bio) VALUES (?,?,'')", [
      result.insertId,
      specialty || '',
    ]);
  if (k === 'students') await db.query('INSERT INTO studentProfiles(userId) VALUES (?)', [result.insertId]);
  return result.insertId;
}
async function attach(db, user, d, k, createdId, links = []) {
  const group = k === 'cohorts';
  const table = group ? 'assignments' : 'kin';
  const target = group ? 'teachers' : k === 'students' ? 'parents' : 'students';
  check(
    can(user.role, table) && Array.isArray(links) && links.length <= d[target].length,
    'Sélection invalide.',
  );
  if (group) check(links.length === 1, 'Choisissez un seul professeur pour ce groupe.');
  const seen = new Set();
  for (const link of links) {
    const ref = id(link?.id);
    const person = by(d[target], ref);
    check(person && !seen.has(ref), 'Personne inconnue ou déjà sélectionnée.');
    seen.add(ref);
    if (group) check(person.state === 'Actif', 'Professeur inactif.');
    const values = group
      ? { cohortId: createdId, teacherId: ref }
      : {
          parentId: k === 'parents' ? createdId : ref,
          studentId: k === 'students' ? createdId : ref,
          relation: link.relation,
        };
    await db.query('INSERT INTO ?? SET ?', [table, { ...clean(table, values), centerId: user.centerId }]);
  }
}
async function mutate(user, { k, input = {}, remove = false, repeat = 1 }) {
  let leaveIds = [];
  const events = [];
  await withTransaction(async (db) => {
    let { centerId, role } = user;
    if (k === 'withdraw') {
      check(role === 'student' && centerId && !remove);
      const reason = text(input.reason, 'Motif', { required: false, max: 500 }) || null;
      await db.query('SELECT id FROM centers WHERE id=? FOR UPDATE', [centerId]);
      const [[enrollment]] = await db.query(
        "SELECT e.id,e.cohortId,c.name FROM enrollments e JOIN courses c ON c.id=e.courseId WHERE e.id=? AND e.centerId=? AND e.studentId=? AND e.state='Acceptée' FOR UPDATE",
        [id(input.id), centerId, user.id],
      );
      check(enrollment, 'Cette inscription n’est pas active.');
      await db.query(
        "UPDATE enrollments SET state='Abandonnée',withdrawalReason=?,withdrawnAt=UTC_TIMESTAMP() WHERE id=?",
        [reason, enrollment.id],
      );
      const [directors] = await db.query(
        "SELECT id FROM users WHERE centerId=? AND role='director' AND state='Actif'",
        [centerId],
      );
      const [live] = await db.query("SELECT id FROM meetings WHERE cohortId=? AND status='live'", [
        enrollment.cohortId,
      ]);
      leaveIds = live.map((m) => m.id);
      events.push([
        directors.map((v) => v.id),
        'Abandon de formation',
        user.fullName + ' a quitté la formation « ' + enrollment.name + ' ».',
        '/campus/enrollments?abandon=' + enrollment.id,
      ]);
      return;
    }
    const request = role === 'student' && k === 'enrollments';
    check(
      can(role, k === 'roll' ? 'attendance' : k) ||
        request ||
        (k === 'cv' && role === 'teacher') ||
        (k === 'report' && ['teacher', 'director'].includes(role)),
    );
    if (request && !centerId) {
      const [[candidate]] = await db.query("SELECT centerId FROM courses WHERE id=? AND state='Actif'", [
        id(input.courseId),
      ]);
      check(candidate, 'Formation indisponible.');
      centerId = candidate.centerId;
      const [[center]] = await db.query("SELECT id FROM centers WHERE id=? AND state='Actif' FOR UPDATE", [
        centerId,
      ]);
      check(center, 'Centre indisponible.');
      const [bound] = await db.query(
        "UPDATE users SET centerId=? WHERE id=? AND centerId IS NULL AND role='student'",
        [centerId, user.id],
      );
      check(bound.affectedRows === 1, 'Actualisez votre session.');
      user = { ...user, centerId };
    }
    if (centerId) await db.query('SELECT id FROM centers WHERE id=? FOR UPDATE', [centerId]);
    if (k === 'cv') {
      const cv = remove ? null : clean('cv', input).cv;
      await db.query(
        "UPDATE users SET details=JSON_MERGE_PATCH(COALESCE(details,'{}'),?) WHERE id=? AND centerId=? AND role='teacher'",
        [JSON.stringify({ cv }), user.id, centerId],
      );
      return;
    }
    const d = await data(user, db);
    if (k === 'report') {
      const l = by(d.lessons, id(input.lessonId));
      check(l && (role === 'director' || l.teacherId === user.id));
      check(!remove && l.state !== 'Annulée', 'Séance indisponible.');
      await requireGroup(db, centerId, l.cohortId, true);
      check(l.reportRevision === input.revision, 'Le compte rendu a changé. Rouvrez la séance.');
      check([null, 0, 1].includes(input.teacherPresent), 'Présence du professeur invalide.');
      const fields = {};
      for (const key of ['taught', 'exercises']) {
        check(typeof input[key] === 'string', 'Contenu incorrect.');
        fields[key] = text(input[key], 'Contenu', { required: false, max: 6000 }) || null;
      }
      if (input.teacherPresent !== 1)
        await require('./finance').guardLesson(db, l, { ...l, teacherPresent: input.teacherPresent });
      fields.teacherPresent = input.teacherPresent;
      fields.reportRevision = l.reportRevision + 1;
      await db.query('UPDATE lessons SET ? WHERE id=? AND centerId=?', [fields, l.id, centerId]);
      return;
    }
    const old = k !== 'roll' && input.id ? by(d[k], id(input.id)) : null;
    if (input.id) check(old);
    if (role === 'teacher' && k === 'qualifications') {
      check(!old || old.teacherId === user.id);
      if (!remove) check(id(input.teacherId) === user.id);
    }
    if (k === 'roll') {
      const lesson = by(d.lessons, id(input.lessonId));
      check(lesson && lesson.state !== 'Annulée', 'Séance indisponible.');
      await requireGroup(db, centerId, lesson.cohortId, true);
      const roster = d.enrollments.filter((e) => e.cohortId === lesson.cohortId && e.state === 'Acceptée');
      check(
        Array.isArray(input.items) && input.items.length > 0 && input.items.length <= roster.length,
        'Liste invalide.',
      );
      const seen = new Set();
      for (const item of input.items) {
        const sid = id(item.studentId);
        check(!seen.has(sid) && roster.some((e) => e.studentId === sid), 'Étudiant hors du groupe.');
        seen.add(sid);
        check(
          ['Présent', 'Absent', 'En retard', 'Absence justifiée'].includes(item.state),
          'Statut inconnu.',
        );
        const prev = d.attendance.find((a) => a.lessonId === lesson.id && a.studentId === sid);
        check((prev?.state || null) === (item.before || null), 'Une présence a changé. Actualisez la page.');
        const attending = ['Présent', 'En retard'].includes(item.state);
        const participation = attending
          ? item.participation === undefined
            ? prev?.participation || null
            : item.participation
          : null;
        check(
          participation === null || ['1', '2', '3', '4', '5'].includes(participation),
          'Participation invalide.',
        );
        if (item.participation !== undefined)
          check(
            (item.beforeParticipation ?? null) === (prev?.participation ?? null),
            'La participation a changé. Actualisez la page.',
          );
        if (participation !== (prev?.participation ?? null) && attending)
          check(role === 'director' || (role === 'teacher' && lesson.teacherId === user.id));
        const update = { state: item.state, participation };
        if (!attending) Object.assign(update, { observedLevel: null, oral: null });
        if (prev) await db.query('UPDATE attendance SET ? WHERE id=?', [update, prev.id]);
        else
          await db.query('INSERT INTO attendance SET ?', [
            { ...update, centerId, lessonId: lesson.id, studentId: sid },
          ]);
        if (item.state === 'Absent' && prev?.state !== 'Absent')
          events.push([[sid], 'Absence signalée', lesson.dayDate + ' à ' + lesson.starts]);
      }
      return;
    }
    if (request) {
      check(!old && !remove);
      input = {
        studentId: user.id,
        courseId: input.courseId,
        state: 'En attente',
        preference: input.preference,
        couponCode: input.couponCode,
      };
    }
    if (k === 'centers' && role === 'director') check(old && !remove && input.state === old.state);
    if (remove) {
      check(
        old && !roles[k] && !['centers', 'enrollments', 'profile'].includes(k),
        'Désactivez ou annulez cette fiche.',
      );
      if (k === 'assignments')
        check(false, 'Modifiez le professeur du groupe au lieu de supprimer son affectation.');
      if (k === 'lessons') check(old.state === 'Annulée', 'Annulez la séance avant suppression.');
      await db.query('DELETE FROM ?? WHERE id=?', [k, old.id]);
      return;
    }
    if (k === 'lessons' && input.mode === 'En ligne') input.roomId = null;
    const row = clean(k, input, old);
    if (k === 'courses') {
      check(
        !row.hourlyRate ||
          (row.hours &&
            require('./money').quote(row).total > 0 &&
            require('./money').quote(row).gross <= 99999999999),
        'Précisez le volume et un prix positif.',
      );
      check(
        !row.promoPercent || (row.hourlyRate && row.promoPercent < 100),
        'Indiquez un tarif et une promotion inférieure à 100 %.',
      );
    }
    if (k === 'lessons' && old) await require('./finance').guardLesson(db, old, row);
    if (k === 'teachers' && old) {
      for (const key of ['degrees', 'certs']) if (old[key]) row[key] = old[key];
    }
    if (k === 'courses' && old?.levelId) row.levelText = row.levelText || '';
    if (k === 'rooms') {
      check(
        row.opens < row.closes && /^[1-7]{1,7}$/.test(row.openDays),
        'Vérifiez les horaires et les jours d’ouverture.',
      );
      if (old && (old.opens !== row.opens || old.closes !== row.closes || old.openDays !== row.openDays))
        check(
          !d.lessons.some(
            (l) =>
              l.roomId === old.id &&
              l.state === 'Programmée' &&
              l.dayDate >= require('./availability').today() &&
              !require('./availability').fits(row, l),
          ),
          'Des séances programmées dépassent ces horaires.',
        );
    }
    if (k === 'parents' && !row.phone && !row.email)
      check(false, 'Indiquez au moins un téléphone ou un email.');
    for (const f of fields(k))
      if (f.ref && row[f.key]) check(by(d[f.ref], row[f.key]), 'Référence invalide : ' + f.label);
    if (k === 'profile') {
      check(old && old.id === user.id);
      const { photo, ...details } = row;
      await db.query("UPDATE users SET details=JSON_MERGE_PATCH(COALESCE(details,'{}'),?) WHERE id=?", [
        JSON.stringify(details),
        user.id,
      ]);
      if (photo)
        await db.query('UPDATE users SET avatarMime=?,avatarData=? WHERE id=?', [
          photo.slice(5, photo.indexOf(';')),
          Buffer.from(photo.split(',')[1], 'base64'),
          user.id,
        ]);
      return;
    }
    if (roles[k]) {
      if (k === 'directors' && old) check(row.centerId === old.centerId, 'Le centre du directeur est fixe.');
      const uid = await saveUser(db, k, row, old, centerId);
      if (k === 'teachers' && input.sharePercent !== undefined) {
        check(role === 'director');
        const value = input.sharePercent;
        const empty = value === '' || value == null;
        check(
          empty ||
            (['number', 'string'].includes(typeof value) &&
              /^\d{1,3}(\.\d{1,2})?$/.test(String(value)) &&
              Number(value) <= 100),
          'Indiquez un pourcentage de 0 à 100.',
        );
        await db.query('UPDATE teacherProfiles SET sharePercent=? WHERE userId=?', [
          empty ? null : Number(value),
          uid,
        ]);
      }
      if (!old && k === 'students') await attach(db, user, d, k, uid, input.links);
      if (!old)
        events.push([
          [uid],
          'Compte créé',
          'Votre espace Classio est disponible. Contactez votre centre pour vos identifiants.',
        ]);
      return;
    }
    if (k !== 'centers') row.centerId = centerId;
    if (k === 'slots') {
      check(
        row.starts < row.ends && (role !== 'teacher' || row.teacherId === user.id),
        'Disponibilité invalide.',
      );
      check(
        !d.slots.some(
          (s) =>
            s.id !== old?.id &&
            s.teacherId === row.teacherId &&
            s.weekday === row.weekday &&
            s.starts < row.ends &&
            s.ends > row.starts,
        ),
        'Créneaux déjà renseignés.',
      );
    }
    if (k === 'assignments') {
      check(!old || old.cohortId === row.cohortId, 'Le groupe est fixe.');
      check(
        !d.assignments.some((a) => a.cohortId === row.cohortId && a.id !== old?.id),
        'Un seul professeur est autorisé par groupe. Modifiez l’affectation existante.',
      );
      check(by(d.teachers, row.teacherId).state === 'Actif', 'Professeur inactif.');
      const changed = d.lessons.filter(
        (l) => l.cohortId === row.cohortId && l.teacherId !== row.teacherId && l.state === 'Programmée',
      );
      const future = { ...d, assignments: [...d.assignments, row] };
      for (const l of changed) {
        check(
          !l.taught && !l.exercises && l.teacherPresent == null,
          'Terminez les séances ayant déjà un compte rendu avant de changer de professeur.',
        );
        check(
          !(await db.query("SELECT id FROM meetings WHERE lessonId=? AND status='live'", [l.id]))[0].length,
          'Une réunion est en cours.',
        );
        validateLesson({ ...l, teacherId: row.teacherId }, future);
        await db.query('UPDATE lessons SET teacherId=?,reportRevision=reportRevision+1 WHERE id=?', [
          row.teacherId,
          l.id,
        ]);
        await db.query("UPDATE meetings SET teacherId=? WHERE lessonId=? AND status='scheduled'", [
          row.teacherId,
          l.id,
        ]);
      }
    }
    if (k === 'cohorts') {
      check(old?.capacity === row.capacity || row.capacity >= 4, 'La capacité minimale est de 4 étudiants.');
      check(row.firstDay <= row.lastDay, 'Période invalide.');
      if (old) {
        check(row.courseId === old.courseId, 'La formation est fixe.');
        check(
          row.capacity >= d.enrollments.filter((e) => e.cohortId === old.id && e.state === 'Acceptée').length,
          'Capacité insuffisante.',
        );
        check(
          !d.lessons.some(
            (l) =>
              l.cohortId === old.id &&
              l.state === 'Programmée' &&
              (l.dayDate < row.firstDay ||
                l.dayDate > row.lastDay ||
                (l.roomId && by(d.rooms, l.roomId).capacity < row.capacity)),
          ),
          'Planning incompatible.',
        );
      }
    }
    if (k === 'rooms' && old)
      check(
        !d.lessons.some(
          (l) =>
            l.roomId === old.id &&
            l.state === 'Programmée' &&
            (row.state === 'Indisponible' || by(d.cohorts, l.cohortId).capacity > row.capacity),
        ),
        'Salle déjà réservée.',
      );
    const roster = (gid) =>
      d.enrollments.filter((e) => e.cohortId === gid && e.state === 'Acceptée').map((e) => e.studentId);
    let transfer = false, coupon=null;
    if (k === 'enrollments') {
      check(
        !(old?.withdrawnAt && row.state !== 'Abandonnée'),
        'Utilisez Réinscrire pour préserver cet abandon.',
      );
      check(!old?.transferred, 'Ce transfert appartient à l’historique.');
      check(
        row.state !== 'Abandonnée' || ['Acceptée', 'Abandonnée'].includes(old?.state),
        'Seule une inscription acceptée peut être abandonnée.',
      );
      const g = by(d.cohorts, row.cohortId),
        course = by(d.courses, row.courseId);
      check(
        !old || (old.studentId === row.studentId && old.courseId === row.courseId),
        'Étudiant et formation fixes.',
      );
      if (!old || row.state === 'Acceptée') check(course.state === 'Actif', 'Formation inactive.');
      if(!old&&['En attente','Acceptée'].includes(row.state))coupon=await require('./perks').reserve(db,centerId,row.studentId,course,input.couponCode)
      if (g) check(g.courseId === row.courseId, 'Groupe incompatible.');
      if (['Acceptée', 'En attente'].includes(row.state))
        check(
          !d.enrollments.some(
            (e) =>
              e.id !== old?.id &&
              e.studentId === row.studentId &&
              e.courseId === row.courseId &&
              ['Acceptée', 'En attente'].includes(e.state),
          ),
          'Inscription déjà en cours.',
        );
      if (row.state === 'Acceptée') {
        check(g && g.state === 'Actif', 'Choisissez un groupe actif.');
        check(
          d.enrollments.filter((e) => e.id !== old?.id && e.cohortId === g.id && e.state === 'Acceptée')
            .length < g.capacity,
          'Groupe complet.',
        );
        row.acceptedAt = old?.acceptedAt || new Date();
        transfer = old?.state === 'Acceptée' && old.cohortId !== g.id;
        if (transfer)
          await db.query("UPDATE enrollments SET state='Terminée',transferred=1 WHERE id=?", [old.id]);
      }
      events.push([[row.studentId], 'Inscription · ' + row.state, course.name + (g ? ' — ' + g.name : '')]);
    }
    if (k === 'attendance' || k === 'results') {
      const item = k === 'results' ? by(d.exams, row.examId) : by(d.lessons, row.lessonId);
      await requireGroup(db, centerId, item.cohortId, true);
      check(roster(item.cohortId).includes(row.studentId), 'Étudiant hors du groupe.');
      if (k === 'results') {
        check(row.score <= item.scale, 'Note supérieure au barème.');
        if (row.state === 'Publiée') events.push([[row.studentId], 'Résultat publié', item.name]);
      } else {
        check(item.state !== 'Annulée', 'Séance annulée.');
        check(
          !old || (old.lessonId === row.lessonId && old.studentId === row.studentId),
          'Séance et étudiant fixes.',
        );
        for (const key of ['participation', 'oral', 'observedLevel']) {
          if (!['Présent', 'En retard'].includes(row.state)) row[key] = null;
          else if (role !== 'director' && !(role === 'teacher' && item.teacherId === user.id))
            row[key] = old?.[key] ?? null;
          else if (input[key] === undefined) row[key] = old?.[key] ?? null;
        }
        if (row.state === 'Absent')
          events.push([[row.studentId], 'Absence signalée', item.dayDate + ' à ' + item.starts, undefined]);
      }
    }
    if (k === 'exams') await requireGroup(db, centerId, row.cohortId);
    if (k === 'exams' && old)
      check(
        old.cohortId === row.cohortId && !d.results.some((r) => r.examId === old.id && r.score > row.scale),
        'Groupe ou barème incompatible.',
      );
    if (k === 'lessons' && row.state !== 'Annulée')
      await requireGroup(db, centerId, row.cohortId, row.state === 'Terminée');
    const n = k === 'lessons' && !old ? Number(repeat) : 1;
    check(Number.isInteger(n) && n > 0 && n <= 52, 'Répétition de 1 à 52 semaines.');
    for (let i = 0; i < n; i++) {
      if (k === 'lessons') {
        if (row.state === 'Programmée')
          check(
            by(d.teachers, row.teacherId).state === 'Actif' && by(d.cohorts, row.cohortId).state === 'Actif',
            'Groupe ou professeur inactif.',
          );
        if (old && old.state !== row.state && row.state === 'Annulée')
          check(
            !(await db.query("SELECT id FROM meetings WHERE lessonId=? AND status='live'", [old.id]))[0]
              .length,
            'Terminez la réunion en cours.',
          );
        if (i) row.dayDate = new Date(Date.parse(row.dayDate) + 604800000).toISOString().slice(0, 10);
        check(!old || old.cohortId === row.cohortId, 'Le groupe est fixe.');
        if (old && old.teacherId !== row.teacherId) {
          check(
            !old.taught && !old.exercises && old.teacherPresent == null,
            'Un compte rendu existe déjà pour ce professeur.',
          );
          row.reportRevision = old.reportRevision + 1;
        }
        if (input.courseId)
          check(
            by(d.cohorts, row.cohortId)?.courseId === id(input.courseId),
            'Groupe incompatible avec la formation.',
          );
        try {
          validateLesson({ ...row, id: old?.id }, d);
        } catch (err) {
          if (err instanceof ApiError && row.state === 'Programmée')
            err.slots = require('./availability').alternatives(
              { ...row, dayDate: input.dayDate, id: old?.id },
              d,
              n,
              validateLesson,
            );
          throw err;
        }
        if (old) {
          row.reminded = 0;
          events.push([
            [...roster(row.cohortId), row.teacherId, old.teacherId],
            row.state === 'Annulée' ? 'Séance annulée' : 'Séance modifiée',
            by(d.cohorts, row.cohortId).name + ' · ' + row.dayDate + ' à ' + row.starts,
          ]);
        }
      }
      let savedId = old?.id;
      if (old && !transfer) await db.query('UPDATE ?? SET ? WHERE id=?', [k, row, old.id]);
      else {
        const [result] = await db.query('INSERT INTO ?? SET ?', [k, row]);
        savedId = result.insertId;
        if (k === 'centers' && input.director?.mode) {
          check(role === 'super_admin');
          const v = input.director;
          if (v.mode === 'new') {
            const director = clean('directors', {
              name: v.name,
              email: v.email,
              password: v.password,
              state: 'Actif',
              centerId: result.insertId,
            });
            const uid = await saveUser(db, 'directors', director, null, result.insertId);
            events.push([[uid], 'Compte créé', 'Votre espace de direction est disponible.']);
          } else {
            check(v.mode === 'existing');
            const [changed] = await db.query(
              "UPDATE users SET centerId=? WHERE id=? AND role='director' AND state='Actif' AND centerId <=> ?",
              [result.insertId, id(v.id), v.from == null ? null : id(v.from)],
            );
            check(
              changed.affectedRows === 1,
              'Confirmez le centre de départ ou actualisez la liste des directeurs.',
            );
          }
        }
        if (['parents', 'cohorts'].includes(k)) await attach(db, user, d, k, result.insertId, input.links);
      }
      if (k === 'enrollments') {
        if (
          role === 'director' &&
          row.state === 'Terminée' &&
          old?.state !== 'Terminée' &&
          !row.transferred &&
          !(await db.query('SELECT id FROM awards WHERE enrollmentId=? AND revoked IS NULL', [savedId]))[0]
            .length
        )
          events.completed = { enrollmentId: savedId, studentId: row.studentId };
        await require('./perks').sync(db,savedId,row,coupon,events,transfer?old.id:null)
        if (transfer)
          await db.query('UPDATE bills SET enrollmentId=? WHERE enrollmentId=?', [savedId, old.id]);
        if (
          row.state === 'Acceptée' &&
          (!old || old.state !== 'Acceptée') &&
          by(d.courses, row.courseId)?.hourlyRate
        )
          await require('./finance').issue(db, savedId, centerId, {}, events, true);
      }
    }
  });
  for (const id of leaveIds) global.meetingHub?.removeStudent?.(id, user.id);
  return events;
}
module.exports = { data, mutate, check, clean, saveUser, validateLesson };

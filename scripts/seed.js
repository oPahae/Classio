require('@next/env').loadEnvConfig(process.cwd());
const { randomBytes } = require('node:crypto');
const bcrypt = require('bcrypt');
const { getPool, withTransaction } = require('../lib/db');
const domain = '@classio.test';
const marker = 'demo' + domain;
const today = new Date().toLocaleDateString('sv-SE', {
  timeZone: 'Africa/Casablanca',
});
const day = (n) => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
const stamp = (n) => day(n) + ' 00:00:00';
const catalog = [
  [
    'Anglais',
    'A2',
    'Anglais du quotidien',
    'Salma Amrani',
    'Hybride',
    'Présentez votre quartier en cinq phrases.',
  ],
  [
    'Français',
    'B2',
    'Préparation DELF',
    'Youssef Alaoui',
    'Présentiel',
    'Préparez trois arguments en faveur des transports publics.',
  ],
  [
    'Espagnol',
    'A1',
    'Espagnol débutant',
    'Inès Bennani',
    'En ligne',
    'Écrivez un dialogue de présentation de huit lignes.',
  ],
  [
    'Allemand',
    'A2',
    'Allemand pratique',
    'Adam Fassi',
    'Hybride',
    'Demandez votre chemin de la gare à la bibliothèque.',
  ],
  [
    'Anglais',
    'B2',
    'Business English',
    'Nora El Idrissi',
    'En ligne',
    'Rédigez un email de confirmation de rendez-vous.',
  ],
  [
    'Arabe',
    'B1',
    'Arabe et conversation',
    'Amine Berrada',
    'Présentiel',
    'Racontez un voyage en utilisant cinq verbes au passé.',
  ],
];
const courseRate = (i) => 50 + i * 5;
const teacherShare = (i) => [30, 35, 25, 30, 40, 35][i];
const first =
  'Aya Omar Lina Hamza Sara Anas Yasmine Mehdi Hiba Rayan Nour Ilyas Kenza Sami Ghita Ismail Rim Bilal Meryem Zakaria Asma Nabil Sofia Ali'.split(
    ' ',
  );
const last =
  'Bennani Alaoui Amrani Khalil Saidi Bennis Tahiri Mansouri Idrissi Naciri Kadiri Elalami Cherkaoui Lahlou Berrada Fassi Alami Sabri Ziani Farah Amine Rahmani Hamdi Bakkali'.split(
    ' ',
  );
async function seed() {
  if (process.env.NODE_ENV === 'production') throw Error('Utilisez une base de développement.');
  if (!process.env.DB_NAME) throw Error('Renseignez DB_NAME dans .env.local.');
  const pass = '123456789a';
  const pwd = await bcrypt.hash(pass, 12);
  const result = await withTransaction(async (db) => {
    const sql = async (q, args) => (await db.query(q, args))[0];
    const put = async (table, row) => (await sql('INSERT INTO ?? SET ?', [table, row])).insertId;
    const [base] = await sql('SELECT DATABASE() AS db');
    console.log('Base sélectionnée : ' + base.db);
    const [version] = await sql(
      "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('centers','members','results','lessons','assignments','enrollments','attendance','users','qualifications')",
    );
    const [schema] = await sql(
      "SELECT COUNT(*) AS total FROM information_schema.columns WHERE table_schema=DATABASE() AND LOWER(table_name)='teacherprofiles' AND column_name='sharePercent'",
    );
    if (+version.total !== 9 || !schema.total)
      throw Error(
        'Schéma V9 absent ou incomplet. Vérifiez DB_NAME et exécutez npm run migrate sur votre base existante.',
      );
    const previous = await sql('SELECT id FROM centers WHERE email=? FOR UPDATE', [marker]);
    if (previous.length > 1) throw Error('Plusieurs centres de démo correspondent. Aucune modification.');
    const existing = previous.length === 1;
    const centerId =
      previous[0]?.id ??
      (await put('centers', {
        name: 'Classio Démo • Casablanca',
        city: 'Casablanca',
        address: '12 rue de la Démo',
        phone: '0600000000',
        email: marker,
        state: 'Actif',
      }));
    const add = (table, row) => put(table, { centerId, ...row });
    const account = async (role, user, fullName, details = {}, age = 90) =>
      add('users', {
        role,
        email: user + domain,
        fullName,
        passwordHash: pwd,
        state: 'Actif',
        details: JSON.stringify({
          phone: '0600000000',
          address: 'Casablanca',
          ...details,
        }),
        createdAt: stamp(-age),
      });
    let director, reception;
    const rooms = [];
    if (!existing) {
      director = await account('director', 'direction', 'Imane Rami');
      reception = await account('receptionist', 'reception', 'Taha Azizi');
      for (const name of ['Atlas', 'Rif', 'Oasis', 'Argan'])
        rooms.push(
          await add('rooms', {
            name,
            closes: '19:00',
            capacity: 16,
            equipment: 'Tableau et vidéoprojecteur',
            state: 'Disponible',
          }),
        );
    }
    async function findOne(table, fields) {
      if (!existing) return null;
      const keys = Object.keys(fields);
      const found = await sql(
        'SELECT * FROM ?? WHERE ' + keys.map(() => '??=?').join(' AND ') + ' LIMIT 2 FOR UPDATE',
        [table, ...keys.flatMap((key) => [key, fields[key]])],
      );
      if (found.length > 1) throw Error('Correspondance ambiguë dans ' + table + '. Aucune modification.');
      return found[0];
    }
    async function ensure(table, fields) {
      const row = await findOne(table, { centerId, ...fields });
      return row?.id ?? add(table, fields);
    }
    const langs = new Map(),
      groups = [];
    for (const [i, [language, level, name, teacher, mode, task]] of catalog.entries()) {
      if (!langs.has(language)) langs.set(language, await ensure('languages', { name: language }));
      const languageId = langs.get(language);
      const username = 'prof' + (i + 1);
      const user = await findOne('users', { email: username + domain });
      if (user && (user.centerId !== centerId || user.role !== 'teacher'))
        throw Error('Compte déjà utilisé hors de la démo : ' + username + domain);
      const teacherId =
        user?.id ??
        (await account('teacher', username, teacher, {
          degrees: 'Master de didactique',
          experience: 3 + i + ' ans',
        }));
      const profile = await findOne('teacherProfiles', { userId: teacherId });
      if (profile) {
        if (profile.sharePercent == null)
          await sql('UPDATE teacherProfiles SET sharePercent=? WHERE userId=?', [teacherShare(i), teacherId]);
      } else
        await put('teacherProfiles', {
          userId: teacherId,
          specialty: language,
          sharePercent: teacherShare(i),
          bio: 'Cours de ' + language.toLowerCase() + ' axés sur la pratique et les échanges en groupe.',
        });
      await ensure('subjects', { teacherId, languageId });
      if (!user)
        for (const weekday of ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'])
          await add('slots', {
            teacherId,
            weekday,
            starts: '08:00',
            ends: '21:00',
          });
      const levelId = await ensure('levels', { name: level, languageId });
      const oldCourse = await findOne('courses', { centerId, name });
      if (oldCourse) {
        await sql(
          'UPDATE courses SET hourlyRate=IF(hourlyRate>0,hourlyRate,?), hours=IF(hours>0,hours,36) WHERE id=? AND centerId=?',
          [courseRate(i), oldCourse.id, centerId],
        );
      }
      const courseId =
        oldCourse?.id ??
        (await add('courses', {
          name,
          levelId,
          levelText: language + ' · ' + level,
          mode,
          hours: 36,
          hourlyRate: courseRate(i),
          duration: '6 semaines',
          program: 'Compréhension, expression et mise en situation.',
          description: task,
          state: 'Actif',
        }));
      const groupName = 'Groupe ' + (i + 1);
      const legacy = await findOne('cohorts', {
        centerId,
        courseId,
        name: 'Groupe ' + String.fromCharCode(65 + i),
      });
      const numbered = await findOne('cohorts', { centerId, name: groupName });
      if (numbered && (legacy || numbered.courseId !== courseId))
        throw Error(groupName + ' est déjà utilisé. Renommez le groupe en conflit avant de relancer le seed.');
      if (legacy)
        await sql('UPDATE cohorts SET name=? WHERE id=? AND centerId=?', [groupName, legacy.id, centerId]);
      const cohortId =
        numbered?.id ??
        legacy?.id ??
        (await add('cohorts', {
          courseId,
          name: groupName,
          startedAt: existing ? null : stamp(-21),
          capacity: 12,
          firstDay: day(-21),
          lastDay: day(21),
          state: 'Actif',
        }));
      const pair = { cohortId, teacherId };
      if (
        !existing ||
        (!(await findOne('assignments', { centerId, cohortId })) &&
          !(
            await sql('SELECT 1 FROM previousGroupTeachers WHERE centerId=? AND cohortId=? LIMIT 1', [
              centerId,
              cohortId,
            ])
          ).length)
      )
        await ensure('assignments', pair);
      if (existing) continue;
      const starts = i < 3 ? '09:00' : '17:00',
        ends = i < 3 ? '11:00' : '19:00';
      const past = [];
      for (const offset of [-21, -19, -16, -14, -12, -9, -7, -5, -2, 0, 2, 5, 7, 9, 12, 14, 16, 19]) {
        const state = offset < 0 ? 'Terminée' : offset === 5 && i === 1 ? 'Annulée' : 'Programmée';
        const lessonId = await add('lessons', {
          ...pair,
          dayDate: day(offset),
          starts,
          ends,
          roomId: mode === 'En ligne' ? null : rooms[i % 4],
          mode,
          state,
          reminded: 1,
          ...(offset < 0
            ? {
                taught: task,
                exercises: 'Atelier de conversation · ' + language,
                teacherPresent: 1,
                reportRevision: 1,
              }
            : {}),
        });
        if (offset < 0) past.push(lessonId);
        if (offset === 2 && mode !== 'Présentiel')
          await put('meetings', {
            ...pair,
            lessonId,
            title: name + ' · Atelier',
            code: randomBytes(4)
              .toString('hex')
              .toUpperCase()
              .replace(/(.{4})/, '$1-'),
          });
      }
      const exams = [];
      for (const [j, offset] of [-14, -7, -2, 7].entries()) {
        const examId = await add('exams', {
          cohortId,
          name: ['Vocabulaire', 'Entretien', 'Expression écrite', 'Bilan'][j],
          dayDate: day(offset),
          kind: j === 1 ? 'Oral' : 'Écrit',
          scale: 20,
          weight: j === 1 ? 2 : 1,
          description: 'Évaluation de ' + language,
          questions: JSON.stringify([
            {
              prompt: task,
              answer: 'Réponse libre. Évaluer la correction, la clarté et le respect de la consigne.',
              hint: 'Utilisez le vocabulaire du cours.',
            },
          ]),
        });
        if (offset < 0) exams.push(examId);
      }
      const folderId = await put('folders', { ...pair, name: 'Exercices' });
      const data = Buffer.from(name + '\n\n' + task + '\nPréparez votre réponse pour la prochaine séance.');
      await put('documents', {
        ...pair,
        folderId,
        originalName: 'Exercice.txt',
        mimeType: 'text/plain',
        sizeBytes: data.length,
        data,
      });
      groups.push({ cohortId, courseId, teacherId, starts, past, exams, name });
    }
    if (existing) return false;
    let parentId;
    for (let i = 0; i < 48; i++) {
      const g = groups[i % 6],
        surname = last[Math.floor(i / 2)];
      const studentId = await account(
        'student',
        'eleve' + (i + 1),
        first[i % 24] + ' ' + surname,
        {
          birth: 2006 + (i % 6) + '-05-12',
          school: 'Lycée Démo',
          study: 'Secondaire',
          goal: 'Progresser à l’oral',
          initial: catalog[i % 6][1],
          consent: 'Non renseigné',
        },
        i < 6 ? 105 : 24 + i,
      );
      await put('studentProfiles', { userId: studentId });
      if (i % 2 === 0)
        parentId = await add('parents', {
          name: 'Samira ' + surname,
          phone: '0600000000',
          email: 'parent' + (i / 2 + 1) + domain,
          address: 'Casablanca',
        });
      await add('kin', { studentId, parentId, relation: 'Mère' });
      const baseRow = { studentId, courseId: g.courseId };
      if (i < 6)
        await add('enrollments', {
          ...baseRow,
          state: 'Terminée',
          acceptedAt: stamp(-90),
          registered: stamp(-90),
        });
      const enrollmentId = await add('enrollments', {
        ...baseRow,
        cohortId: g.cohortId,
        state: 'Acceptée',
        preference: g.starts,
        acceptedAt: stamp(-22 - (i % 23)),
        registered: stamp(-22 - (i % 23)),
      });
      if (i >= 1 && i <= 5) {
        const rate = courseRate(i),
          gross = rate * 36 * 100;
        const billId = await put('bills', {
          enrollmentId,
          courseName: g.name,
          rate,
          hours: 36,
          gross,
          issued: stamp(-20).slice(0, 10),
        });
        await put('dues', { billId, dueDate: stamp(-10).slice(0, 10), amount: gross / 2 });
        await put('dues', { billId, dueDate: stamp(15).slice(0, 10), amount: gross / 2 });
        if (i !== 2)
          await put('ledger', {
            billId,
            kind: 'payment',
            actor: director,
            amount: i === 3 ? gross : gross / 2,
            method: 'Espèces',
            dayDate: stamp(-12).slice(0, 10),
            memo: 'Démonstration',
          });
      }
      if (i < 10)
        await add('enrollments', {
          studentId,
          courseId: groups[(i + 1) % 6].courseId,
          state: i < 6 ? 'En attente' : i < 8 ? 'Refusée' : 'Annulée',
          preference: 'Samedi',
          registered: stamp(-1),
        });
      for (const [j, lessonId] of g.past.entries()) {
        const state = ['Absent', 'En retard', 'Absence justifiée'][(i * 7 + j * 3 + 5) % 17] || 'Présent';
        await add('attendance', {
          lessonId,
          studentId,
          state,
          ...(state.startsWith('Abs')
            ? {}
            : {
                participation: String(2 + ((i + j) % 4)),
                oral: String(3 + (j % 3)),
                observedLevel: catalog[i % 6][1],
              }),
        });
      }
      for (const [j, examId] of g.exams.entries()) {
        const score = 8 + ((i * 3 + j * 5 + 7) % 13);
        await add('results', {
          studentId,
          examId,
          score,
          state: j === 2 ? 'Brouillon' : 'Publiée',
          note: score >= 15 ? 'Très bon travail.' : 'Poursuivez les exercices.',
        });
      }
      const teacherId = g.teacherId;
      const conversationId = await put('conversations', {
        studentId,
        teacherId,
        lastMessageAt: stamp(-1),
      });
      await put('messages', {
        conversationId,
        senderId: studentId,
        body: 'Bonjour, où puis-je trouver les exercices ?',
        createdAt: stamp(-2),
        readAt: stamp(-1),
      });
      await put('messages', {
        conversationId,
        senderId: teacherId,
        body: 'Bonjour, ouvrez Documents puis le dossier Exercices de votre groupe.',
        createdAt: stamp(-1),
      });
      if (i < 24)
        await put('reviews', {
          studentId,
          teacherId,
          rating: 3 + (i % 3),
          comment: 'Les exercices de conversation sont utiles.',
        });
      await put('notifications', {
        userId: studentId,
        type: 'campus',
        title: 'Inscription confirmée',
        body: g.name,
        link: '/campus/enrollments',
      });
    }
    for (const userId of [director, reception])
      await put('notifications', {
        userId,
        type: 'campus',
        title: '6 demandes à traiter',
        link: '/campus/enrollments',
      });
    return true;
  });
  if (!result) return console.log('Démo synchronisée. Groupes 1 à 6, formations et tarifs vérifiés.');
  console.log('Centre de démonstration créé. 48 étudiants, 6 professeurs, 6 formations et groupes 1 à 6.');
  console.log('direction@classio.test | reception@classio.test | prof1@classio.test | eleve1@classio.test');
  console.log('Mot de passe commun aux comptes de test (à conserver) : ' + pass);
}
seed()
  .catch((e) => {
    console.error(
      e.code === 'ER_DUP_ENTRY'
        ? 'Une donnée existe déjà. Import annulé.'
        : e.code === 'ER_BAD_DB_ERROR'
          ? 'Base introuvable. Vérifiez DB_NAME dans .env.local.'
          : e.message,
    );
    process.exitCode = 1;
  })
  .finally(() => getPool().end());

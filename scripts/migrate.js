const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
require('@next/env').loadEnvConfig(root);
const mysql = require('mysql2/promise');
async function migrate(db) {
  const [cols] = await db.query(
    'SELECT LOWER(table_name) AS t,column_name AS c FROM information_schema.columns WHERE table_schema=DATABASE()',
  );
  const has = (t, c) => cols.some((r) => r.t === t && r.c === c);
  if (
    !has('courses', 'levelId') ||
    !has('subscriptions', 'studentId') ||
    !has('centers', 'id') ||
    !has('messages', 'id')
  )
    throw Error('Base Classio V2, V3, V4, V5 ou V6 attendue.');
  if (!has('qualifications', 'id') || !has('courses', 'levelText'))
    await db.query(fs.readFileSync(path.join(root, 'database/v3.sql'), 'utf8'));
  if (!has('courses', 'levelText')) await db.query('ALTER TABLE courses ADD levelText VARCHAR(240) NULL');
  if (!has('courses', 'levelText'))
    await db.query(
      "UPDATE courses c JOIN levels l ON l.id=c.levelId JOIN languages b ON b.id=l.languageId SET c.levelText=CONCAT(b.name,' · ',l.name) WHERE c.levelText IS NULL",
    );
  if (!has('messages', 'replyTo'))
    await db.query(
      'ALTER TABLE messages ADD replyTo INT UNSIGNED NULL, ADD FOREIGN KEY (replyTo) REFERENCES messages(id) ON DELETE SET NULL',
    );
  const additions = {
    courses: { hourlyRate: 'DECIMAL(10,2) NULL', promoPercent: 'DECIMAL(5,2) NULL' },
    teacherprofiles: { sharePercent: 'DECIMAL(5,2) NULL' },
    cohorts: { startedAt: 'DATETIME NULL' },
    messages: { deletedAt: 'DATETIME NULL' },
    rooms: {
      opens: "VARCHAR(5) NOT NULL DEFAULT '08:00'",
      closes: "VARCHAR(5) NOT NULL DEFAULT '18:00'",
      openDays: "VARCHAR(7) NOT NULL DEFAULT '1234567'",
    },
    lessons: {
      taught: 'TEXT',
      exercises: 'TEXT',
      teacherPresent: 'TINYINT',
      reportRevision: 'INT UNSIGNED NOT NULL DEFAULT 0',
    },
    attendance: { participation: 'VARCHAR(1)', oral: 'VARCHAR(1)', observedLevel: 'VARCHAR(240)' },
    enrollments: {
      acceptedAt: 'DATETIME NULL',
      withdrawalReason: 'VARCHAR(500)',
      withdrawnAt: 'DATETIME',
      transferred: 'TINYINT NOT NULL DEFAULT 0',
    },
  };
  for (const [table, fields] of Object.entries(additions)) {
    const changes = Object.entries(fields)
      .filter(([field]) => !has(table, field))
      .map(([field, type]) => 'ADD COLUMN ' + field + ' ' + type);
    if (changes.length)
      await db.query('ALTER TABLE ?? ' + changes.join(', '), [
        table === 'teacherprofiles' ? 'teacherProfiles' : table,
      ]);
  }
  if (!has('rooms', 'opens'))
    await db.query(
      "UPDATE rooms r JOIN (SELECT roomId,MIN(starts) AS firstSlot,MAX(ends) AS lastSlot FROM lessons WHERE state<>'Annulée' GROUP BY roomId) s ON s.roomId=r.id SET r.opens=LEAST(r.opens,LEFT(s.firstSlot,5)),r.closes=GREATEST(r.closes,LEFT(s.lastSlot,5))",
    );
  await db.query(fs.readFileSync(path.join(root, 'database/v6.sql'), 'utf8'));
  await db.query(fs.readFileSync(path.join(root, 'database/v7.sql'), 'utf8'));
  await db.query(fs.readFileSync(path.join(root, 'database/v8.sql'), 'utf8'));
  await db.query(fs.readFileSync(path.join(root, 'database/v9.sql'), 'utf8'));
  await db.query(fs.readFileSync(path.join(root, 'database/v10.sql'), 'utf8'));
  if (!has('levelpapers', 'courseId'))
    await db.query(
      'ALTER TABLE levelPapers ADD courseId INT UNSIGNED NULL, ADD FOREIGN KEY(courseId) REFERENCES courses(id)',
    );
  await db.query(
    'UPDATE levelPapers p JOIN (SELECT t.paperId,MIN(g.courseId) courseId FROM levelTargets t JOIN cohorts g ON g.id=t.cohortId GROUP BY t.paperId HAVING COUNT(DISTINCT g.courseId)=1) v ON p.id=v.paperId SET p.courseId=v.courseId WHERE p.courseId IS NULL',
  );
  if (!has('users', 'sessionVersion'))
    await db.query('ALTER TABLE users ADD sessionVersion INT UNSIGNED NOT NULL DEFAULT 0');
  await db.query(`UPDATE cohorts g SET startedAt=UTC_TIMESTAMP() WHERE startedAt IS NULL AND (
    EXISTS(SELECT 1 FROM lessons l WHERE l.cohortId=g.id AND (l.state='Terminée' OR l.teacherPresent=1 OR EXISTS(SELECT 1 FROM attendance a WHERE a.lessonId=l.id)))
    OR EXISTS(SELECT 1 FROM meetings m WHERE m.cohortId=g.id AND m.startedAt IS NOT NULL))`);
  const [unique] = await db.query("SHOW INDEX FROM assignments WHERE Key_name='one_teacher_per_group'");
  if (!unique.length) {
    await db.beginTransaction();
    try {
      const [conflicts] = await db.query(
        'SELECT cohortId FROM assignments GROUP BY cohortId HAVING COUNT(*)>1',
      );
      if (conflicts.length) {
        const ids = conflicts.map((row) => row.cohortId);
        const [live] = await db.query("SELECT id FROM meetings WHERE status='live' AND cohortId IN (?)", [
          ids,
        ]);
        if (live.length)
          throw Error('Terminez les réunions des groupes avec plusieurs professeurs avant la migration.');
        await db.query(
          'INSERT INTO previousGroupTeachers(assignmentId,centerId,cohortId,teacherId) SELECT id,centerId,cohortId,teacherId FROM assignments WHERE cohortId IN (?)',
          [ids],
        );
        await db.query('DELETE FROM assignments WHERE cohortId IN (?)', [ids]);
        console.log(
          'Affectations multiples archivées. Dans Groupes, choisissez un professeur par groupe concerné : ' +
            ids.join(', '),
        );
      }
      await db.commit();
    } catch (err) {
      await db.rollback();
      throw err;
    }
    await db.query('ALTER TABLE assignments ADD UNIQUE KEY one_teacher_per_group(cohortId)');
  }
  await db.query("UPDATE lessons SET roomId=NULL WHERE mode='En ligne' AND roomId IS NOT NULL");
  await db.query(
    "UPDATE enrollments SET acceptedAt=registered WHERE acceptedAt IS NULL AND state IN ('Acceptée','Terminée','Abandonnée')",
  );
}
module.exports = migrate;
if (require.main === module)
  (async () => {
    const e = process.env;
    if (!e.DB_NAME) throw Error('DB_NAME manquant');
    const db = await mysql.createConnection({
      host: e.DB_HOST,
      port: +e.DB_PORT || 3306,
      user: e.DB_USER,
      password: e.DB_PASSWORD,
      database: e.DB_NAME,
      multipleStatements: true,
    });
    try {
      await migrate(db);
      console.log('Migration V10 terminée : ' + e.DB_NAME);
    } finally {
      await db.end();
    }
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });

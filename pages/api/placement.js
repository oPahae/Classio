import { route, ApiError } from '../../lib/api';
import { id, text } from '../../lib/validate';
import { check, rows } from '../../lib/pedagogy';
import { query, queryOne, withTransaction } from '../../lib/db';
import { parseJson, validateSet, mark, classify, bands } from '../../lib/placement';
import { receive, sendBuffer } from '../../lib/files';
import { dispatch } from '../../lib/mail';
export const config = { api: { bodyParser: false, responseLimit: false } };
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' });
async function scope(u, v) {
  check(['director', 'teacher', 'student'].includes(u.role));
  const student = u.role === 'student';
  const centers = await query(
    "SELECT id,name FROM centers WHERE state='Actif'" + (u.centerId ? ' AND id=?' : '') + ' ORDER BY name',
    u.centerId ? [u.centerId] : [],
  );
  const c = v.center ? id(v.center) : centers[0]?.id;
  check(!c || centers.some((x) => x.id === c));
  return { centers, c, student };
}
const groupsSql =
  "SELECT g.id,g.courseId,g.name,g.capacity,g.firstDay,g.lastDay,c.name course,c.mode,c.levelText,(SELECT COUNT(DISTINCT studentId) FROM enrollments WHERE cohortId=g.id AND state='Acceptée') occupied FROM cohorts g JOIN courses c ON c.id=g.courseId WHERE g.centerId=? AND g.state='Actif' AND c.state='Actif' AND g.lastDay>=? ORDER BY g.name";
const permission = (u, student) =>
  student
    ? ' AND (p.active=1 OR EXISTS (SELECT 1 FROM levelScripts s WHERE s.paperId=p.id AND s.studentId=' +
      Number(u.id) +
      '))'
    : u.role === 'teacher'
      ? ' AND p.author=' + Number(u.id)
      : '';
export default route({
  GET: async (req, res, u) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const { centers, c, student } = await scope(u, req.query);
    if (req.query.audio) {
      const f = await queryOne(
        'SELECT audioName,audioData FROM levelPapers p WHERE p.id=? AND p.centerId=?' +
          permission(u, student),
        [id(req.query.audio), c],
      );
      check(f);
      return sendBuffer(req, res, { buffer: f.audioData, name: f.audioName, inline: true });
    }
    const papers = await query(
      'SELECT p.id,p.courseId,(SELECT name FROM courses WHERE id=p.courseId) course,p.languageName,p.title,p.passage,p.prompt,p.questions,p.active FROM levelPapers p WHERE p.centerId=?' +
        permission(u, student) +
        ' ORDER BY p.id DESC',
      [c || 0],
    );
    const groups = await query(groupsSql, [c || 0, today()]);
    const ids = papers.map((x) => x.id);
    const targets = ids.length ? await query('SELECT * FROM levelTargets WHERE paperId IN (?)', [ids]) : [];
    const scripts = ids.length
      ? await query(
          'SELECT s.id,s.paperId,s.essay,s.marks,s.sent,s.feedback,s.writing,s.total,s.band,u.fullName FROM levelScripts s JOIN users u ON u.id=s.studentId WHERE s.paperId IN (?)' +
            (student ? ' AND s.studentId=?' : '') +
            ' ORDER BY s.id DESC',
          [ids, ...(student ? [u.id] : [])],
        )
      : [];
    for (const p of papers) {
      p.questions = JSON.parse(p.questions).map((part) =>
        part.map((q) => (student ? { prompt: q.prompt, options: q.options } : q)),
      );
      p.scripts = scripts
        .filter((s) => s.paperId === p.id)
        .map((s) => ({ ...s, marks: JSON.parse(s.marks) }));
      p.targets = targets.filter((t) => t.paperId === p.id && (!student || t.band === p.scripts[0]?.band));
    }
    res.json({
      courses: student
        ? []
        : await query(
            "SELECT id,name,levelText FROM courses WHERE centerId=? AND state='Actif' ORDER BY name",
            [c],
          ),
      centers,
      c,
      papers,
      groups: student
        ? groups.filter(
            (g) => g.occupied < g.capacity && papers.some((p) => p.targets.some((t) => t.cohortId === g.id)),
          )
        : groups,
    });
  },
  POST: async (req, res, u) => {
    check(['student', 'director', 'teacher'].includes(u.role));
    const files = await receive(req, res, 'study'),
      v = req.body;
    const { c, student } = await scope(u, v);
    check(c && v.center);
    const event = await withTransaction(async (db) => {
      if (v.action === 'create') {
        check(!student);
        const courseId = id(v.courseId, 'Formation');
        check(
          (
            await rows(db, "SELECT id FROM courses WHERE id=? AND centerId=? AND state='Actif'", [
              courseId,
              c,
            ])
          ).length,
          'Formation indisponible.',
        );
        const f = files[0];
        check(f && ['mp3', 'ogg', 'm4a', 'webm'].includes(f.extension), 'Ajoutez un enregistrement audio.');
        const questions = validateSet(parseJson(v.questions));
        const result = await rows(db, 'INSERT INTO levelPapers SET ?', {
          centerId: c,
          courseId,
          author: u.id,
          title: text(v.title, 'Titre', { max: 150 }),
          languageName: text(v.languageName, 'Langue', { max: 100 }),
          passage: text(v.passage, 'Texte', { max: 8000 }),
          prompt: text(v.prompt, 'Consigne', { max: 3000 }),
          audioName: f.originalName,
          audioData: f.buffer,
          questions: JSON.stringify(questions),
        });
        await targets(db, c, result.insertId, courseId, v.targets);
        return;
      }
      const [p] = await rows(
        db,
        'SELECT id,courseId,active,author,questions,title FROM levelPapers WHERE id=? AND centerId=? FOR UPDATE',
        [id(v.paper), c],
      );
      check(p && (u.role !== 'teacher' || u.id === p.author));
      if (student) {
        check(v.action === 'submit' && p.active);
        const responses = parseJson(v.answers),
          marks = mark(JSON.parse(p.questions), responses);
        if (
          (await rows(db, 'SELECT id FROM levelScripts WHERE paperId=? AND studentId=?', [p.id, u.id])).length
        )
          throw new ApiError(409, 'Test déjà envoyé.');
        await db.query('INSERT INTO levelScripts SET ?', {
          paperId: p.id,
          studentId: u.id,
          essay: text(v.essay, 'Expression écrite', { max: 12000 }),
          answers: JSON.stringify(responses),
          marks: JSON.stringify(marks),
        });
        return [[p.author], 'Expression à corriger', p.title, '/placement'];
      }
      if (v.action === 'toggle') {
        await db.query('UPDATE levelPapers SET active=1-active WHERE id=?', [p.id]);
        return;
      }
      if (v.action === 'targets') {
        const courseId = p.courseId || id(v.courseId, 'Formation');
        if (!p.courseId) {
          check(
            (
              await rows(db, "SELECT id FROM courses WHERE id=? AND centerId=? AND state='Actif'", [
                courseId,
                c,
              ])
            ).length,
            'Formation indisponible.',
          );
          await db.query('UPDATE levelPapers SET courseId=? WHERE id=?', [courseId, p.id]);
        }
        await targets(db, c, p.id, courseId, v.targets);
        return;
      }
      check(v.action === 'review');
      const [s] = await rows(db, 'SELECT * FROM levelScripts WHERE id=? AND paperId=? FOR UPDATE', [
        id(v.script),
        p.id,
      ]);
      check(s && s.total == null, 'Copie indisponible ou déjà évaluée.');
      check(/^\d{1,2}$/.test(v.writing), 'Saisissez une note entière sur 20.');
      const writing = Number(v.writing);
      await db.query('UPDATE levelScripts SET ? WHERE id=?', [
        {
          writing,
          ...classify(JSON.parse(s.marks), writing),
          feedback: text(v.feedback, 'Appréciation', { required: false, max: 3000 }),
          reviewer: u.id,
        },
        s.id,
      ]);
      return [[s.studentId], 'Votre niveau indicatif est disponible', p.title, '/placement'];
    });
    if (event) await dispatch([event]).catch(() => {});
    res.json({ ok: true });
  },
});
async function targets(db, c, paperId, courseId, raw) {
  const list = parseJson(raw);
  check(Array.isArray(list), 'Groupes invalides.');
  const groups = await rows(db, groupsSql, [c, today()]);
  const seen = new Set();
  await db.query('DELETE FROM levelTargets WHERE paperId=?', [paperId]);
  for (const x of list) {
    check(
      groups.some((g) => g.id === x?.id && g.courseId === courseId) &&
        bands.includes(x.band) &&
        !seen.has(x.id),
      'Affectation invalide.',
    );
    seen.add(x.id);
    await db.query('INSERT INTO levelTargets(paperId,cohortId,band) VALUES(?,?,?)', [paperId, x.id, x.band]);
  }
}

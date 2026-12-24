const { ApiError, id, text } = require('./validate');
function check(ok, message = 'Accès refusé.') {
  if (!ok) throw new ApiError(message === 'Accès refusé.' ? 403 : 400, message);
}
function questions(input) {
  check(Array.isArray(input) && input.length > 0 && input.length <= 40, 'Ajoutez entre 1 et 40 questions.');
  return input.map((q) => {
    check(
      Array.isArray(q?.options) &&
        q.options.length >= 2 &&
        q.options.length <= 6 &&
        Number.isInteger(q.correct) &&
        q.correct >= 0 &&
        q.correct < q.options.length,
      'Choisissez une réponse correcte par question.',
    );
    const options = q.options.map((s) => text(s, 'Choix', { max: 300 }));
    check(new Set(options).size === options.length, 'Chaque proposition doit être différente.');
    return {
      prompt: text(q.prompt, 'Question', { max: 900 }),
      options,
      correct: q.correct,
      explanation: text(q.explanation, 'Explication', { required: false, max: 900 }),
    };
  });
}
function evaluate(q, a) {
  check(
    Array.isArray(a) &&
      a.length === q.length &&
      q.every((x, i) => Number.isInteger(a[i]) && a[i] >= 0 && a[i] < x.options.length),
    'Répondez à toutes les questions.',
  );
  const correct = q.filter((x, i) => x.correct === a[i]).length;
  return {
    correct,
    total: q.length,
    score: Math.round((100 * correct) / q.length),
    review: q.map((x) => ({ correct: x.correct, explanation: x.explanation })),
  };
}
async function rows(db, sql, args) {
  return (await db.query(sql, args))[0];
}
async function groups(db, u, group) {
  check(['student', 'teacher', 'director'].includes(u.role));
  if (!u.centerId) return [];
  const join =
    u.role === 'teacher'
      ? 'JOIN assignments a ON a.cohortId=g.id AND a.teacherId=?'
      : u.role === 'student'
        ? "JOIN enrollments a ON a.cohortId=g.id AND a.studentId=? AND a.state='Acceptée'"
        : '';
  return rows(
    db,
    'SELECT DISTINCT g.id,g.name,g.courseId,c.name course FROM cohorts g JOIN courses c ON c.id=g.courseId ' +
      join +
      ' WHERE g.centerId=?' +
      (group ? ' AND g.id=?' : '') +
      ' ORDER BY course,g.name',
    [...(join ? [u.id] : []), u.centerId, ...(group ? [id(group)] : [])],
  );
}
module.exports = { check, questions, evaluate, rows, groups };

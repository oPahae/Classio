const fields = [
  'revenue',
  'paid',
  'expenses',
  'minutes',
  'marks',
  'present',
  'weights',
  'points',
  'enrolled',
  'dropped',
  'quizPoints',
  'quizzes',
];
function summary(rows) {
  const out = Object.fromEntries(fields.map((k) => [k, 0]));
  for (const row of rows) for (const k of fields) out[k] += Number(row[k] || 0);
  return {
    ...out,
    balance: out.revenue - out.paid - out.expenses,
    rate: out.marks ? (100 * out.present) / out.marks : null,
    grade: out.weights ? out.points / out.weights : null,
    quiz: out.quizzes ? out.quizPoints / out.quizzes : null,
  };
}
module.exports = { summary };

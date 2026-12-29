const { check, questions } = require('./pedagogy');
const sections = ['Grammaire', 'Vocabulaire', 'Compréhension écrite', 'Compréhension orale'];
const bands = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
function parseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    check(false, 'Données invalides.');
  }
}
function validateSet(input) {
  check(Array.isArray(input) && input.length === 4, 'Les quatre parties sont obligatoires.');
  return input.map((part) => questions(part));
}
function mark(set, answers) {
  check(Array.isArray(answers) && answers.length === 4, 'Test incomplet.');
  return set.map((part, i) => {
    const a = answers[i];
    check(
      Array.isArray(a) &&
        a.length === part.length &&
        part.every((q, j) => Number.isInteger(a[j]) && a[j] >= 0 && a[j] < q.options.length),
      'Répondez à toutes les questions.',
    );
    return Math.round((20 * part.filter((q, j) => q.correct === a[j]).length) / part.length);
  });
}
function classify(marks, writing) {
  check(Number.isInteger(writing) && writing >= 0 && writing <= 20, 'Note sur 20 invalide.');
  const total = marks.reduce((s, n) => s + n, writing);
  return { total, band: bands[[20, 35, 50, 65, 80].filter((t) => total >= t).length] };
}
module.exports = { sections, bands, parseJson, validateSet, mark, classify };

// Les indicateurs d'inscription regroupent les entrées par mois d'inscription.
// Un transfert est une continuation du même parcours, jamais un renouvellement.
function indicators(d, period = '') {
  const within = (s) => s && s.startsWith(period);
  const lessons = d.lessons.filter((l) => within(l.dayDate) && l.state !== 'Annulée');
  const courses = d.enrollments.filter(
    (e) => !e.transferred && ['Terminée', 'Acceptée', 'Abandonnée'].includes(e.state),
  );
  const selected = courses.filter((e) => within(e.registered));
  const finished = selected.filter((e) => e.state === 'Terminée');
  const last = new Map();
  for (const e of courses) {
    const key = e.studentId + '-' + e.courseId;
    last.set(key, Math.max(last.get(key) || 0, e.id));
  }
  const renewed = finished.filter((e) => last.get(e.studentId + '-' + e.courseId) > e.id);
  return {
    total: selected.length,
    finished: finished.length,
    renewed: renewed.length,
    abandoned: selected.filter((e) => e.state === 'Abandonnée').length,
    present: new Set(lessons.filter((l) => l.teacherPresent === 1).map((l) => l.teacherId)).size,
    absent: lessons.filter((l) => l.teacherPresent === 0).length,
    pending: lessons.filter((l) => l.teacherPresent == null).length,
    sessions: lessons.length,
    modes: ['Présentiel', 'En ligne', 'Hybride'].map((mode) => ({
      mode,
      n: lessons.filter((l) => l.mode === mode).length,
    })),
  };
}
function evolution(d, sid, group) {
  const months = new Map();
  const match = (x) => !group || +group === x.cohortId;
  function bucket(date) {
    const month = date.slice(0, 7);
    if (!months.has(month))
      months.set(month, {
        month,
        n: 0,
        present: 0,
        late: 0,
        score: 0,
        weight: 0,
        tests: 0,
        participation: [],
        oral: [],
        level: '',
      });
    return months.get(month);
  }
  const lessons = new Map(d.lessons.filter((l) => match(l) && l.state !== 'Annulée').map((l) => [l.id, l]));
  const exams = new Map(d.exams.filter(match).map((e) => [e.id, e]));
  for (const a of d.attendance) {
    const l = lessons.get(a.lessonId);
    if (!l || a.studentId !== sid) continue;
    const m = bucket(l.dayDate);
    m.n++;
    if (!['Présent', 'En retard'].includes(a.state)) continue;
    m.present++;
    if (a.state === 'En retard') m.late++;
    for (const k of ['participation', 'oral']) if (a[k]) m[k].push(+a[k]);
    const when = l.dayDate + l.starts;
    if (a.observedLevel && (!m.when || when > m.when)) {
      m.level = a.observedLevel;
      m.when = when;
    }
  }
  for (const r of d.results) {
    const e = exams.get(r.examId);
    if (!e || r.studentId !== sid || r.state !== 'Publiée' || !(e.scale > 0 && e.weight > 0)) continue;
    const m = bucket(e.dayDate);
    m.tests++;
    m.score += ((20 * r.score) / e.scale) * e.weight;
    m.weight += +e.weight;
  }
  const avg = (arr) => (arr.length ? arr.reduce((t, x) => t + x, 0) / arr.length : null);
  return Array.from(months.values())
    .sort((a, b) => b.month.localeCompare(a.month))
    .map((m) => ({
      ...m,
      average: m.weight ? m.score / m.weight : null,
      rate: m.n ? (100 * m.present) / m.n : null,
      participation: avg(m.participation),
      oral: avg(m.oral),
    }));
}
module.exports = { indicators, evolution };

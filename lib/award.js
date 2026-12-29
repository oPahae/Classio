const { check } = require('./pedagogy');
const { text } = require('./validate');
function signature(value) {
  check(
    typeof value === 'string' &&
      value.length < 120000 &&
      /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(value),
    'Signature PNG manquante ou trop grande.',
  );
  return value;
}
function snapshot(e, v) {
  check(e?.state === 'Terminée' && !e.transferred, 'L’inscription doit être terminée.');
  check(Number(e.hours) > 0, 'Complétez le volume horaire de la formation.');
  const info = {
    name: e.fullName,
    center: e.center,
    city: e.city,
    course: e.course,
    hours: Number(e.hours),
    language: text(v.language, 'Langue', { max: 100 }),
    level: text(v.level, 'Niveau', { max: 100 }),
    director: text(v.director, 'Signataire'),
    signature: signature(v.signature),
  };
  if (v.two || v.second) {
    info.teacher = text(v.teacher, 'Deuxième signataire');
    info.second = signature(v.second);
  }
  return info;
}
function publicView(row) {
  if (!row) return { status: 'unknown' };
  if (row.revoked) return { status: 'revoked' };
  const { center, city, name, course, hours, language, level } = JSON.parse(row.snapshot);
  return { status: 'valid', center, city, name, course, hours, language, level, issued: row.issued };
}
module.exports = { snapshot, publicView };

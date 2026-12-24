// Les dates du planning sont des jours civils, sans décalage horaire.
function shift(day, delta) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}
function first(day) {
  return day.slice(0, 7) + '-01';
}
function navigate(day, mode, step) {
  if (mode !== 'Mois') return shift(day, step * (mode === 'Semaine' ? 7 : 1));
  const date = new Date(first(day));
  date.setUTCMonth(date.getUTCMonth() + step);
  return date.toISOString().slice(0, 10);
}
function period(day, mode) {
  const monday = (new Date(day).getUTCDay() + 6) % 7;
  const start = mode === 'Mois' ? first(day) : mode === 'Semaine' ? shift(day, -monday) : day;
  const length =
    mode === 'Mois' ? new Date(shift(navigate(day, mode, 1), -1)).getUTCDate() : mode === 'Semaine' ? 7 : 1;
  return Array.from({ length }, (_, i) => shift(start, i));
}
module.exports = { navigate, period };

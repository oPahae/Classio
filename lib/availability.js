const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' });
const shift = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
const minute = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clock = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const open = (r, day) => r.openDays.includes(String(new Date(day).getUTCDay() || 7));
const fits = (r, l) => open(r, l.dayDate) && r.opens <= l.starts && r.closes >= l.ends;
function alternatives(l, d, n, validate) {
  const group = d.cohorts.find((g) => g.id === l.cohortId),
    duration = minute(l.ends) - minute(l.starts),
    out = [];
  if (!group || duration <= 0) return out;
  const rooms =
    l.mode === 'En ligne'
      ? [null]
      : d.rooms
          .filter((r) => r.state === 'Disponible' && r.capacity >= group.capacity)
          .sort((a, b) => Number(b.id === l.roomId) - Number(a.id === l.roomId));
  const current = today();
  const base = [l.dayDate, group.firstDay, current].sort().pop();
  const now = new Date().toLocaleTimeString('sv-SE', { timeZone: 'Africa/Casablanca' }).slice(0, 5);
  const busy = new Map();
  for (const item of d.lessons) {
    if (!busy.has(item.dayDate)) busy.set(item.dayDate, []);
    busy.get(item.dayDate).push(item);
  }
  const slots = d.slots.filter((x) => x.teacherId === l.teacherId);
  const times = [
    ...new Set([
      minute(l.starts),
      ...slots.map((s) => minute(s.starts)),
      ...rooms.filter(Boolean).map((r) => minute(r.opens)),
      ...Array.from({ length: 96 }, (_, i) => i * 15),
    ]),
  ].sort((a, b) => Math.abs(a - minute(l.starts)) - Math.abs(b - minute(l.starts)) || b - a);
  for (let i = 0; i < 21; i++) {
    const dayDate = shift(base, i);
    if (shift(dayDate, (n - 1) * 7) > group.lastDay) break;
    let found = 0;
    for (const t of times) {
      const starts = clock(t),
        ends = clock(t + duration);
      if (
        t + duration >= 1440 ||
        (dayDate === current && starts <= now) ||
        out.some((x) => x.dayDate === dayDate && Math.abs(minute(x.starts) - t) < Math.min(duration, 60))
      )
        continue;
      if (!slots.length && !rooms[0] && (t < 420 || t + duration > 1320)) continue;
      for (const r of rooms) {
        const option = { starts, ends, dayDate, roomId: r?.id || null };
        if (r && !fits(r, option)) continue;
        try {
          for (let j = 0; j < n; j++) {
            const date = shift(dayDate, j * 7);
            validate({ ...l, ...option, dayDate: date }, { ...d, lessons: busy.get(date) || [] });
          }
          out.push(option);
          found++;
          break;
        } catch (error) {
          if (error.status !== 400) throw error;
        }
      }
      if (out.length === 4) return out;
      if (found >= 2) break;
    }
  }
  return out;
}
function usage(d, period) {
  const start = period.length === 7 ? period + '-01' : period;
  const days = period.length === 7 ? new Date(Date.UTC(+period.slice(0, 4), +period.slice(5), 0)).getUTCDate() : 1;
  return d.rooms
    .filter((r) => r.state === 'Disponible')
    .map((r) => {
      let available = 0,
        used = 0;
      for (let i = 0; i < days; i++) {
        const day = shift(start, i);
        if (!open(r, day)) continue;
        available += minute(r.closes) - minute(r.opens);
        let until = minute(r.opens);
        for (const l of d.lessons
          .filter((l) => l.roomId === r.id && l.dayDate === day && l.state !== 'Annulée')
          .sort((a, b) => a.starts.localeCompare(b.starts))) {
          const end = Math.min(minute(r.closes), minute(l.ends));
          used += Math.max(0, end - Math.max(until, minute(l.starts)));
          until = Math.max(until, end);
        }
      }
      return { name: r.name, used, available };
    });
}
function firstCount(rows, period) {
  const first = new Map();
  for (const e of rows) {
    const at = e.acceptedAt || (['Acceptée', 'Terminée', 'Abandonnée'].includes(e.state) ? e.registered : null);
    if (at && (!first.has(e.studentId) || at < first.get(e.studentId))) first.set(e.studentId, at);
  }
  return [...first.values()].filter((dt) => dt.startsWith(period)).length;
}
module.exports = { today, shift, fits, alternatives, usage, firstCount };

// Integer centimes. A tranche only earns a share after both collection and teaching.
function allocate(lessons, receipts, payments) {
  const byGroup = new Map(),
    byLesson = new Map(),
    used = new Map(),
    result = [];
  for (const item of receipts) {
    if (!byGroup.has(item.cohortId)) byGroup.set(item.cohortId, []);
    byGroup.get(item.cohortId).push(item);
  }
  for (const item of payments) {
    if (!byLesson.has(item.lessonId)) byLesson.set(item.lessonId, []);
    byLesson.get(item.lessonId).push(item);
  }
  for (const l of lessons) {
    const minutesWorked = Number(l.duration);
    const prior = used.get(l.cohortId) || 0;
    used.set(l.cohortId, prior + minutesWorked);
    const history = byLesson.get(l.id) || [],
      legacy = !!l.previousDate;
    const percent = legacy ? null : (history[0]?.sharePercent ?? l.sharePercent);
    let amount = 0;
    const changes = [];
    if (legacy) {
      amount = l.previousAmount;
      history.push({ amount, paid: l.previousDate });
      changes.push({ amount, dayDate: l.previousDate });
    } else {
      const running = new Map();
      for (const r of byGroup.get(l.cohortId) || []) {
        const hours = Number(r.hours),
          volume = Math.round(hours * 60 * 100);
        if (volume <= 0 || percent == null) continue;
        const start = Math.min(volume, Math.round(prior * 100)),
          end = Math.min(volume, Math.round((prior + minutesWorked) * 100));
        const before = running.get(r.billId) || 0,
          after = before + Number(r.amount);
        running.set(r.billId, after);
        // Cumulative rounding keeps installments and the final cent consistent.
        const prorate = (v, n) => Math.round(v * (n / volume) * (Number(percent) / 100));
        const share = (v) => prorate(v, end) - prorate(v, start);
        const change = share(after) - share(before);
        amount += change;
        if (change) changes.push({ dayDate: r.dayDate > l.dayDate ? r.dayDate : l.dayDate, amount: change });
      }
    }
    const settled = history.reduce((n, x) => n + x.amount, 0);
    const { previousAmount, previousDate, duration, ...rest } = l;
    result.push({
      ...rest,
      legacy,
      sharePercent: percent,
      minutesWorked,
      amount,
      settled,
      history,
      changes,
      outstanding: Math.max(0, amount - settled),
      excess: Math.max(0, settled - amount),
      paid: history.at(-1)?.paid || null,
    });
  }
  return result.reverse();
}
function totals(work, period = '') {
  let shares = 0,
    paid = 0;
  for (const l of work) {
    for (const e of l.changes) if (e.dayDate.startsWith(period)) shares += e.amount;
    for (const e of l.history) if (e.paid.startsWith(period)) paid += e.amount;
  }
  return { shares, paid };
}
module.exports = { allocate, totals };

// Full-course provision, distinct from the amount earned on completed lessons.
function provision(bills, assignments, period = '') {
  const assigned = new Map(assignments.map((a) => [a.cohortId, a]));
  let missing = false,
    net = 0,
    commission = 0;
  for (const b of bills) {
    const teacher = assigned.get(b.cohortId);
    let running = 0;
    const rate = Number(teacher?.sharePercent || 0) / 100;
    for (const e of b.entries || []) {
      if (!['refund', 'payment'].includes(e.kind)) continue;
      const amount = e.kind === 'payment' ? e.amount : -e.amount;
      if (e.dayDate.startsWith(period)) {
        if (teacher?.sharePercent == null) missing = true;
        net += amount;
        commission += Math.round((running + amount) * rate) - Math.round(running * rate);
      }
      running += amount;
    }
  }
  return { missing, net, commission, remaining: net - commission };
}
module.exports.provision = provision;

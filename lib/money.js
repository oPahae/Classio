const dh = (n) =>
  (Number(n) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' DH';
const cents = (v) => (/^\d{1,9}(\.\d{1,2})?$/.test(String(v)) ? Math.round(Number(v) * 100) : 0);
function quote(c) {
  const gross = Math.round((cents(c.hourlyRate) * cents(c.hours)) / 100);
  const discount = Math.round((gross * cents(c.promoPercent)) / 10000);
  return { gross, discount, total: gross - discount };
}
const sum = (list, fn = (x) => x.amount) => list.reduce((n, x) => n + Number(fn(x)), 0);
function balance(b, entries, plan, today) {
  const net = b.gross - b.discount - sum(entries.filter((e) => e.kind === 'credit'));
  const paid = sum(entries, (e) => (e.kind === 'payment' ? e.amount : e.kind === 'refund' ? -e.amount : 0));
  let skip = paid,
    remaining = net;
  const dues = plan
    .map((d) => {
      const amount = Math.min(remaining, d.amount);
      remaining -= amount;
      const due = Math.max(0, amount - skip);
      skip = Math.max(0, skip - amount);
      return { ...d, amount, due, late: !!due && d.dueDate < today };
    })
    .filter((d) => d.amount);
  return {
    net,
    paid,
    due: Math.max(0, net - paid),
    excess: Math.max(0, paid - net),
    late: sum(
      dues.filter((d) => d.late),
      (d) => d.due,
    ),
    dues,
  };
}
module.exports = { dh, cents, quote, sum, balance };

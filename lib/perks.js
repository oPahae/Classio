const { randomBytes } = require('crypto');
const { today, shift } = require('./availability');
const { check, rows } = require('./pedagogy');
const { quote } = require('./money');
const token = () => randomBytes(7).toString('hex').toUpperCase();
async function validate(db, centerId, studentId, course, raw) {
  const code = String(raw || '')
    .trim()
    .toUpperCase();
  const [coupon] = await rows(
    db,
    'SELECT * FROM coupons WHERE centerId=? AND code=? AND enabled=1 AND starts<=? AND ends>=? FOR UPDATE',
    [centerId, code, today(), today()],
  );
  check(
    coupon && (!coupon.courseId || coupon.courseId === course.id),
    'Code inconnu, expiré ou non applicable à cette formation.',
  );
  const used = await rows(db, 'SELECT studentId FROM couponUses WHERE couponId=?', [coupon.id]);
  check(
    used.length < coupon.maxUses && !used.some((x) => x.studentId === studentId),
    'Code déjà utilisé ou épuisé.',
  );
  if (coupon.kind === 'Bonus') check(coupon.ownerId === studentId, 'Ce bonus est personnel.');
  if (coupon.kind === 'Parrainage') {
    check(coupon.ownerId !== studentId, 'Vous ne pouvez pas vous parrainer.');
    const prior = await rows(
      db,
      "SELECT id FROM enrollments WHERE studentId=? AND centerId=? AND state NOT IN ('Refusée','Annulée')",
      [studentId, centerId],
    );
    check(!prior.length, 'Le parrainage est réservé à une première inscription.');
  }
  const q = quote({ ...course, promoPercent: coupon.percentOff });
  check(
    +coupon.percentOff > Number(course.promoPercent || 0) && q.total > 0 && q.discount > 0,
    'Ce code ne procure pas de réduction supplémentaire ou le tarif est absent.',
  );
  return { coupon, q };
}
async function reserve(db, centerId, studentId, course, raw) {
  if (!String(raw || '').trim()) return null;
  return (await validate(db, centerId, studentId, course, raw)).coupon;
}
async function sync(db, entryId, row, coupon, events, previous) {
  if (previous) {
    await db.query('UPDATE couponUses SET enrollmentId=? WHERE enrollmentId=?', [entryId, previous]);
    await db.query('UPDATE prospects SET enrollmentId=? WHERE enrollmentId=?', [entryId, previous]);
  }
  if (coupon)
    await db.query('INSERT INTO couponUses SET ?', {
      enrollmentId: entryId,
      couponId: coupon.id,
      studentId: row.studentId,
      percentOff: coupon.percentOff,
    });
  if (['Annulée', 'Refusée'].includes(row.state)) {
    await db.query(
      'DELETE FROM couponUses WHERE enrollmentId=? AND rewardId IS NULL AND NOT EXISTS(SELECT 1 FROM bills WHERE enrollmentId=?)',
      [entryId, entryId],
    );
    return;
  }
  if (row.state !== 'Acceptée') return;
  const [ref] = await rows(
    db,
    "SELECT c.ownerId,c.centerId FROM couponUses x JOIN coupons c ON c.id=x.couponId WHERE x.enrollmentId=? AND x.rewardId IS NULL AND c.kind='Parrainage' FOR UPDATE",
    [entryId],
  );
  if (!ref) return;
  const code = 'BONUS-' + token();
  const reward = await rows(db, 'INSERT INTO coupons SET ?', {
    centerId: ref.centerId,
    code,
    kind: 'Bonus',
    ownerId: ref.ownerId,
    percentOff: 10,
    starts: today(),
    ends: shift(today(), 365),
    maxUses: 1,
  });
  await db.query('UPDATE couponUses SET rewardId=? WHERE enrollmentId=?', [reward.insertId, entryId]);
  events.push([[ref.ownerId], 'Parrainage validé', 'Votre réduction de 10 % est disponible.', '/offers']);
}
module.exports = { validate, reserve, sync, token };

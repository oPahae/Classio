const { ApiError } = require('./validate');
async function requireGroup(db, centerId, groupId, start = false) {
  if (!groupId) throw new ApiError(400, 'Groupe introuvable.');
  const [[g]] = await db.query('SELECT startedAt FROM cohorts WHERE id=? AND centerId=? FOR UPDATE', [
    groupId,
    centerId,
  ]);
  if (!g) throw new ApiError(403, 'Groupe inaccessible.');
  if (g.startedAt) return;
  const [students] = await db.query(
    "SELECT studentId FROM enrollments WHERE cohortId=? AND centerId=? AND state='Acceptée' FOR UPDATE",
    [groupId, centerId],
  );
  const count = new Set(students.map((e) => e.studentId)).size;
  if (count < 4)
    throw new ApiError(
      400,
      'Démarrage impossible. Le groupe compte ' + count + ' inscription(s) acceptée(s) sur les 4 nécessaires.',
    );
  if (start)
    await db.query('UPDATE cohorts SET startedAt=UTC_TIMESTAMP() WHERE id=? AND startedAt IS NULL', [groupId]);
}
module.exports = { requireGroup };

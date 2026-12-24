const { queryOne } = require('./db');
async function accounts(address) {
  const [user, parent] = await Promise.all([
    queryOne(
      "SELECT u.id,u.passwordHash,u.sessionVersion FROM users u LEFT JOIN centers c ON c.id=u.centerId WHERE u.email=? AND u.state='Actif' AND (u.centerId IS NULL OR c.state='Actif')",
      [address],
    ),
    queryOne(
      "SELECT a.* FROM familyAccounts a JOIN parents p ON p.id=a.parentId JOIN centers c ON c.id=p.centerId WHERE a.login=? AND a.enabled=1 AND c.state='Actif'",
      [address],
    ),
  ]);
  return { user, parent };
}
module.exports = { accounts };

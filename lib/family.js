const { queryOne } = require('./db');
const { parse } = require('cookie');
const jwt = require('jsonwebtoken');
const key = () => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) throw Error('JWT_SECRET manquant');
  return require('crypto').createHmac('sha256', process.env.JWT_SECRET).update('family-v9').digest();
};
function ticket(a) {
  return jwt.sign({ parent: a.parentId, rev: a.revision }, key(), { expiresIn: '1d' });
}
async function family(req) {
  let claims;
  try {
    claims = jwt.verify(parse(req.headers.cookie || '').token, key(), { algorithms: ['HS256'] });
  } catch {
    return null;
  }
  return queryOne(
    "SELECT p.id,p.name,p.centerId,c.name center FROM familyAccounts a JOIN parents p ON p.id=a.parentId JOIN centers c ON c.id=p.centerId WHERE a.parentId=? AND a.revision=? AND a.enabled=1 AND c.state='Actif'",
    [claims.parent, claims.rev],
  );
}
module.exports = { family, ticket };

const jwt = require('jsonwebtoken');
const cookie = require('cookie');
const { queryOne } = require('./db');

const COOKIE_NAME = 'token';
const MAX_AGE = 60 * 60 * 24 * 7;

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 16) {
    throw new Error('JWT_SECRET manquant ou trop court (16 caractères minimum).');
  }
  return value;
}

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, ver: user.sessionVersion || 0 }, secret(), {
    expiresIn: MAX_AGE,
  });
}

function cookieOptions() {
  const secure = process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false';
  return { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: MAX_AGE };
}

function setAuthCookie(res, token) {
  res.setHeader('Set-Cookie', cookie.serialize(COOKIE_NAME, token, cookieOptions()));
}

function clearAuthCookie(res) {
  res.setHeader('Set-Cookie', cookie.serialize(COOKIE_NAME, '', { ...cookieOptions(), maxAge: 0 }));
}

function avatarUrl(id, avatarMime, updatedAt) {
  if (!avatarMime) return null;
  const version = updatedAt ? new Date(updatedAt).getTime() : 0;
  return `/api/files/avatar/${id}?v=${version}`;
}

function toPublicUser(row) {
  return {
    id: row.id,
    centerId: row.centerId,
    email: row.email,
    fullName: row.fullName,
    role: row.role,
    avatarUrl: avatarUrl(row.id, row.avatarMime, row.updatedAt),
    specialty: row.specialty || null,
    bio: row.bio || null,
  };
}

async function loadUser(id) {
  return queryOne(
    `SELECT u.sessionVersion,u.centerId,u.id, u.email, u.fullName, u.role, u.avatarMime, u.updatedAt, t.specialty, t.bio
     FROM users u LEFT JOIN teacherProfiles t ON t.userId = u.id
     WHERE u.id = ? AND u.state='Actif' AND (u.role='super_admin' OR (u.role='student' AND u.centerId IS NULL) OR EXISTS(SELECT 1 FROM centers WHERE id=u.centerId AND state='Actif'))`,
    [id],
  );
}

async function getUserFromToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, secret());
    const row = await loadUser(payload.sub);
    if (!row || row.role !== payload.role || row.sessionVersion !== (payload.ver || 0)) return null;
    return toPublicUser(row);
  } catch (error) {
    return null;
  }
}

async function getUserFromReq(req) {
  const header = req.headers.cookie;
  if (!header) return null;
  const cookies = cookie.parse(header);
  return getUserFromToken(cookies[COOKIE_NAME]);
}

module.exports = {
  COOKIE_NAME,
  signToken,
  setAuthCookie,
  clearAuthCookie,
  avatarUrl,
  toPublicUser,
  loadUser,
  getUserFromToken,
  getUserFromReq,
};

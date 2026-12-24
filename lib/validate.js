class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function text(value, label, { min = 0, max = 255, required = true } = {}) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean) {
    if (required) throw new ApiError(400, `${label} est obligatoire.`);
    return '';
  }
  if (clean.length < min) throw new ApiError(400, `${label} doit contenir au moins ${min} caractères.`);
  if (clean.length > max) throw new ApiError(400, `${label} ne doit pas dépasser ${max} caractères.`);
  return clean;
}

function email(value) {
  const clean = text(value, "L'adresse email", { max: 190 }).toLowerCase();
  if (!emailPattern.test(clean)) throw new ApiError(400, "L'adresse email n'est pas valide.");
  return clean;
}

function password(value) {
  if (typeof value !== 'string' || value.length < 8) {
    throw new ApiError(400, 'Le mot de passe doit contenir au moins 8 caractères.');
  }
  if (value.length > 72) throw new ApiError(400, 'Le mot de passe ne doit pas dépasser 72 caractères.');
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    throw new ApiError(400, 'Le mot de passe doit contenir au moins une lettre et un chiffre.');
  }
  return value;
}

function id(value, label = 'Identifiant') {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) throw new ApiError(400, `${label} invalide.`);
  return number;
}

function optionalId(value, label) {
  if (value === undefined || value === null || value === '' || value === 'null') return null;
  return id(value, label);
}

function itemName(value, label = 'Le nom') {
  const clean = text(value, label, { max: 120 });
  if (/[\\/\u0000-\u001f]/.test(clean)) throw new ApiError(400, `${label} contient des caractères interdits.`);
  if (clean === '.' || clean === '..') throw new ApiError(400, `${label} est invalide.`);
  return clean;
}

function likePattern(value) {
  return `%${String(value).replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
}

module.exports = { ApiError, text, email, password, id, optionalId, itemName, likePattern };

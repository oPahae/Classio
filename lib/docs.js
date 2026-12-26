const { query, queryOne } = require('./db');
const { isSubscribed } = require('./queries');
const { ApiError, optionalId, id } = require('./validate');

async function scopeTeacher(req, user) {
  if (user.role === 'teacher') return user.id;
  const teacherId = id(req.query.teacherId, 'Professeur');
  const teacher = await queryOne("SELECT id FROM users WHERE id = ? AND role = 'teacher'", [teacherId]);
  if (!teacher) throw new ApiError(404, 'Professeur introuvable.');
  if (!(await isSubscribed(user.id, teacherId))) {
    throw new ApiError(403, 'Accès refusé.');
  }
  return teacherId;
}

async function ownedFolder(teacherId, folderId) {
  if (folderId === null) return null;
  const folder = await queryOne('SELECT id, cohortId, name, parentId FROM folders WHERE id = ? AND teacherId = ?', [folderId, teacherId]);
  if (!folder) throw new ApiError(404, 'Dossier introuvable.');
  return folder;
}

async function breadcrumbOf(teacherId, folder) {
  const trail = [];
  let current = folder;
  let guard = 0;
  while (current && guard < 60) {
    trail.unshift({ id: current.id, name: current.name });
    current = current.parentId ? await queryOne('SELECT id, cohortId, name, parentId FROM folders WHERE id = ? AND teacherId = ?', [current.parentId, teacherId]) : null;
    guard += 1;
  }
  return trail;
}

async function collectSubtree(teacherId, rootId) {
  const folderIds = [rootId];
  let frontier = [rootId];
  while (frontier.length) {
    const children = await query('SELECT id FROM folders WHERE teacherId = ? AND parentId IN (?)', [teacherId, frontier]);
    frontier = children.map((row) => row.id).filter((childId) => !folderIds.includes(childId));
    folderIds.push(...frontier);
  }
  return { folderIds };
}

async function uniqueDocumentName(teacherId, folderId, name) {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let candidate = name;
  let counter = 2;
  while (await queryOne('SELECT id FROM documents WHERE teacherId = ? AND folderId <=> ? AND originalName = ?', [teacherId, folderId, candidate])) {
    candidate = `${base} (${counter})${extension}`;
    counter += 1;
  }
  return candidate;
}

function formatDocument(row) {
  const dot = row.originalName.lastIndexOf('.');
  return {
    id: row.id,
    name: row.originalName,
    extension: dot > 0 ? row.originalName.slice(dot + 1).toLowerCase() : '',
    sizeBytes: Number(row.sizeBytes),
    folderId: row.folderId,
    createdAt: row.createdAt,
    url: `/api/files/document/${row.id}`
  };
}

module.exports = { scopeTeacher, ownedFolder, breadcrumbOf, collectSubtree, uniqueDocumentName, formatDocument, optionalId };

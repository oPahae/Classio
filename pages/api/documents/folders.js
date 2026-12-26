import { route } from '../../../lib/api';
import { query, queryOne } from '../../../lib/db';
import { ownedFolder } from '../../../lib/docs';
import { ApiError, id as parseId, itemName, optionalId } from '../../../lib/validate';

async function assertFree(teacherId, parentId, name, exceptId,gid) {
  const clash = await queryOne('SELECT id FROM folders WHERE teacherId = ? AND parentId <=> ? AND name = ? AND id <> ? AND cohortId <=> ?', [
    teacherId,
    parentId,
    name,
    exceptId || 0,gid
  ]);
  if (clash) throw new ApiError(409, 'Un dossier portant ce nom existe déjà à cet emplacement.');
}

export default route({
  POST: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const body = req.body || {};
      const name = itemName(body.name, 'Le nom du dossier');
      const parentId = optionalId(body.parentId, 'Dossier parent');
      const gid=Number(body.cohortId)
      const f=await ownedFolder(user.id,parentId)
      if((f&&f.cohortId!==gid)||!await queryOne('SELECT 1 FROM assignments WHERE teacherId=? AND cohortId=?',[user.id,gid]))throw new ApiError(403,'Groupe invalide.')
      await assertFree(user.id,parentId,name,null,gid);
      const rows = await query('INSERT INTO folders (cohortId,teacherId, parentId, name) VALUES (?, ?, ?, ?)', [gid,user.id, parentId, name]);
      res.status(201).json({ id: rows.insertId, name, parentId });
    }
  },
  PATCH: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const body = req.body || {};
      const folderId = parseId(body.id, 'Dossier');
      const folder = await ownedFolder(user.id, folderId);
      const name = itemName(body.name, 'Le nom du dossier');
      await assertFree(user.id, folder.parentId, name, folderId,folder.cohortId);
      await query('UPDATE folders SET name = ? WHERE id = ?', [name, folderId]);
      res.status(200).json({ ok: true });
    }
  },
  DELETE: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const folderId = parseId(req.query.id, 'Dossier');
      await ownedFolder(user.id, folderId);
      await query('DELETE FROM folders WHERE id = ? AND teacherId = ?', [folderId, user.id]);
      res.status(200).json({ ok: true });
    }
  }
});

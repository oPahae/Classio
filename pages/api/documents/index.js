import { route } from '../../../lib/api';
import { query, queryOne, getPool } from '../../../lib/db';
import { receive, TYPES } from '../../../lib/files';
import { notify } from '../../../lib/notify';
import { scopeTeacher, ownedFolder, breadcrumbOf, uniqueDocumentName, formatDocument } from '../../../lib/docs';
import { optionalId, ApiError } from '../../../lib/validate';

export const config = { api: { bodyParser: false } };

export default route({
  GET: {
    roles: ['student', 'teacher'],
    handler: async (req, res, user) => {
      const teacherId = await scopeTeacher(req, user);
      const gid=Number(req.query.cohortId)||null
      if(user.role==='student'&&!await queryOne('SELECT 1 FROM members WHERE studentId=? AND teacherId=? AND cohortId=?',[user.id,teacherId,gid])) throw new ApiError(403,'Accès refusé.')
      const folderId = optionalId(req.query.folderId, 'Dossier');
      const folder = await ownedFolder(teacherId, folderId);
      if(folder&&folder.cohortId!==gid)throw new ApiError(403,'Accès refusé.')
      const teacher = await queryOne('SELECT id, fullName FROM users WHERE id = ?', [teacherId]);
      const folders = await query(
        `SELECT f.id, f.name, f.createdAt,
                (SELECT COUNT(*) FROM folders c WHERE c.parentId = f.id) + (SELECT COUNT(*) FROM documents d WHERE d.folderId = f.id) AS itemCount
         FROM folders f WHERE f.teacherId = ? AND f.parentId <=> ? AND f.cohortId <=> ? ORDER BY f.name ASC`,
        [teacherId, folderId,gid]
      );
      const documents = await query(
        'SELECT id, originalName, sizeBytes, folderId, createdAt FROM documents WHERE teacherId = ? AND folderId <=> ? AND cohortId <=> ? ORDER BY originalName ASC',
        [teacherId, folderId,gid]
      );
      const payload = {
        teacher,
        folder,
        breadcrumb: await breadcrumbOf(teacherId, folder),
        folders: folders.map((row) => ({ ...row, itemCount: Number(row.itemCount) })),
        documents: documents.map(formatDocument)
      };
      if (req.query.tree === '1') {
        payload.allFolders = await query('SELECT id, name, parentId FROM folders WHERE teacherId = ? AND cohortId <=> ? ORDER BY name ASC', [teacherId,gid]);
      }
      res.status(200).json(payload);
    }
  },
  POST: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const files = await receive(req, res, 'documents');
      {
        if (!files.length) throw new ApiError(400, 'Aucun fichier reçu.');
        const folderId = optionalId((req.body || {}).folderId, 'Dossier');
        const gid=Number(req.query.cohortId)
        const f=await ownedFolder(user.id,folderId)
        if((f&&f.cohortId!==gid)||!await queryOne('SELECT 1 FROM assignments WHERE teacherId=? AND cohortId=?',[user.id,gid]))throw new ApiError(403,'Groupe invalide.')
        const created = [];
        for (const file of files) {
          const name = await uniqueDocumentName(user.id, folderId, file.originalName);
          const [result] = await getPool().query(
            'INSERT INTO documents (cohortId,teacherId, folderId, originalName, mimeType, sizeBytes, data) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [gid,user.id, folderId, name, TYPES[file.extension], file.size, file.buffer]
          );
          created.push(result.insertId);
        }
        const subscribers = await query("SELECT studentId FROM members WHERE teacherId=? AND cohortId=?", [user.id,gid]);
        await notify(
          subscribers.map((row) => row.studentId),
          {
            type: 'document',
            title: 'Nouveau document',
            body: `${user.fullName} a ajouté ${files.length > 1 ? `${files.length} documents` : 'un document'}.`,
            link: `/student/documents?teacherId=${user.id}`
          }
        );
        const rows = await query('SELECT id, originalName, sizeBytes, folderId, createdAt FROM documents WHERE id IN (?)', [created]);
        res.status(201).json({ documents: rows.map(formatDocument) });
      }
    }
  }
});

import { route } from '../../../lib/api';
import { query, queryOne } from '../../../lib/db';
import { extensionOf } from '../../../lib/files';
import { ownedFolder, uniqueDocumentName } from '../../../lib/docs';
import { ApiError, id as parseId, itemName, optionalId } from '../../../lib/validate';

async function ownedDocument(req, user) {
  const documentId = parseId(req.query.id, 'Document');
  const document = await queryOne('SELECT id, cohortId, originalName, folderId FROM documents WHERE id = ? AND teacherId = ?', [documentId, user.id]);
  if (!document) throw new ApiError(404, 'Document introuvable.');
  return document;
}

export default route({
  PATCH: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const document = await ownedDocument(req, user);
      const body = req.body || {};
      let name = document.originalName;
      let folderId = document.folderId;
      if (body.name !== undefined) {
        name = itemName(body.name, 'Le nom du fichier');
        if (extensionOf(name) !== extensionOf(document.originalName)) {
          throw new ApiError(400, "L'extension du fichier ne peut pas être modifiée.");
        }
      }
      if (body.folderId !== undefined) {
        folderId = optionalId(body.folderId, 'Dossier');
        const f=await ownedFolder(user.id,folderId);if(f&&f.cohortId!==document.cohortId)throw new ApiError(403,'Groupe incompatible.')
      }
      const clash = await queryOne(
        'SELECT id FROM documents WHERE teacherId = ? AND folderId <=> ? AND originalName = ? AND id <> ?',
        [user.id, folderId, name, document.id]
      );
      if (clash) throw new ApiError(409, 'Un fichier portant ce nom existe déjà dans ce dossier.');
      await query('UPDATE documents SET originalName = ?, folderId = ? WHERE id = ?', [name, folderId, document.id]);
      res.status(200).json({ ok: true });
    }
  },
  DELETE: {
    roles: ['teacher'],
    handler: async (req, res, user) => {
      const document = await ownedDocument(req, user);
      await query('DELETE FROM documents WHERE id = ?', [document.id]);
      res.status(200).json({ ok: true });
    }
  }
});

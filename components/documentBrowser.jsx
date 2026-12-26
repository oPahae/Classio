import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Download,
  Eye,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Home,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react';
import { api, buildQuery } from '../lib/apiClient';
import { formatDate, formatSize } from '../lib/format';
import { useToast } from './toast';
import { useUploads, maxDocumentBytes } from '../lib/uploadManager';
import {
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  FileTypeIcon,
  Modal,
  Spinner,
  acceptAttribute,
  allowedExtensions,
  cx,
  extensionOfName,
  inputClass,
} from './ui';

const previewable = ['mp3', 'mp4', 'm4a', 'webm', 'ogg', 'pdf', 'txt', 'jpg', 'jpeg', 'png', 'gif', 'webp'];
const imageTypes = ['jpg', 'jpeg', 'png', 'gif', 'webp'];

function TreeNode({ node, childrenOf, currentId, trail, onOpen, depth }) {
  const kids = childrenOf[node.id] || [];
  const expanded = trail.includes(node.id);
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(node.id)}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
        className={cx(
          'flex w-full items-center gap-1.5 rounded-lg py-1.5 pr-2 text-left text-sm transition hover:bg-forest-50',
          currentId === node.id ? 'bg-pistachio-100 font-semibold text-forest-900' : 'text-ink-700',
        )}
      >
        {kids.length > 0 ? (
          <ChevronRight className={cx('h-3.5 w-3.5 shrink-0 transition', expanded && 'rotate-90')} />
        ) : (
          <span className="w-3.5 shrink-0" />
        )}
        {expanded || currentId === node.id ? (
          <FolderOpen className="h-4 w-4 shrink-0 text-pistachio-600" />
        ) : (
          <Folder className="h-4 w-4 shrink-0 text-pistachio-600" />
        )}
        <span className="truncate">{node.name}</span>
      </button>
      {expanded && kids.length > 0 && (
        <ul>
          {kids.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              childrenOf={childrenOf}
              currentId={currentId}
              trail={trail}
              onOpen={onOpen}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function flatten(childrenOf, parent, depth, out, exclude) {
  (childrenOf[parent] || []).forEach((folder) => {
    if (folder.id === exclude) return;
    out.push({ ...folder, depth });
    flatten(childrenOf, folder.id, depth + 1, out, exclude);
  });
  return out;
}

export default function DocumentBrowser({ teacherId, cohortId, editable, rootLabel }) {
  const toast = useToast();
  const [folderId, setFolderId] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(null);
  const [value, setValue] = useState('');
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const folderRef = useRef(null);
  const uploads = useUploads();
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState(null);
  const fileInput = useRef(null);

  const load = useCallback(
    async (id = folderId) => {
      try {
        const result = await api(
          `/api/documents${buildQuery({ cohortId, teacherId: editable ? undefined : teacherId, folderId: id, tree: 1 })}`,
        );
        setData(result);
      } catch (error) {
        toast.error(error.message);
        if (id) setFolderId(null);
      } finally {
        setLoading(false);
      }
    },
    [editable, teacherId, folderId, toast],
  );

  useEffect(() => {
    folderRef.current = folderId;
    setLoading(true);
    load(folderId);
  }, [folderId, teacherId]);

  useEffect(() => {
    if (!editable) return undefined;
    const refresh = () => load(folderRef.current);
    window.addEventListener('classio:documents', refresh);
    return () => window.removeEventListener('classio:documents', refresh);
  }, [editable, load]);

  useEffect(() => {
    setFolderId(null);
  }, [teacherId]);

  const childrenOf = useMemo(() => {
    const map = {};
    (data ? data.allFolders : []).forEach((folder) => {
      const key = folder.parentId === null ? 'root' : folder.parentId;
      (map[key] = map[key] || []).push(folder);
    });
    return map;
  }, [data]);

  const trail = data ? data.breadcrumb.map((item) => item.id) : [];

  function upload(list) {
    const files = Array.from(list);
    let queued = 0;
    files.forEach((file) => {
      const extension = extensionOfName(file.name);
      if (!allowedExtensions.includes(extension) && !previewable.includes(extension)) {
        toast.error(`Le type de fichier de « ${file.name} » n'est pas autorisé.`);
        return;
      }
      if (file.size > maxDocumentBytes) {
        toast.error(`« ${file.name} » dépasse ${Math.round(maxDocumentBytes / 1048576)} Mo.`);
        return;
      }
      const targetFolder = folderId;
      uploads.enqueue({
        label: file.name,
        size: file.size,
        url: '/api/documents?cohortId=' + cohortId,
        meta: { kind: 'document' },
        build: () => {
          const form = new FormData();
          if (targetFolder) form.append('folderId', targetFolder);
          form.append('files', file);
          return form;
        },
        onDone: () => window.dispatchEvent(new Event('classio:documents')),
      });
      queued += 1;
    });
    if (queued) toast.info(`${queued} fichier(s) ajouté(s) à la file d'envoi. Vous pouvez continuer à naviguer.`);
  }

  function openDialog(type, item) {
    setDialog(type);
    setTarget(item || null);
    setValue(type === 'renameFolder' || type === 'renameFile' ? item.name : '');
  }

  function closeDialog() {
    setDialog(null);
    setTarget(null);
  }

  async function submitDialog() {
    setBusy(true);
    try {
      if (dialog === 'newFolder') {
        await api('/api/documents/folders', {
          method: 'POST',
          json: { cohortId, name: value, parentId: folderId },
        });
        toast.success('Dossier créé.');
      } else if (dialog === 'renameFolder') {
        await api('/api/documents/folders', { method: 'PATCH', json: { id: target.id, name: value } });
        toast.success('Dossier renommé.');
      } else if (dialog === 'renameFile') {
        await api(`/api/documents/${target.id}`, { method: 'PATCH', json: { name: value } });
        toast.success('Fichier renommé.');
      } else if (dialog === 'moveFile') {
        await api(`/api/documents/${target.id}`, {
          method: 'PATCH',
          json: { folderId: value === '' ? null : Number(value) },
        });
        toast.success('Fichier déplacé.');
      } else if (dialog === 'deleteFolder') {
        await api(`/api/documents/folders?id=${target.id}`, { method: 'DELETE' });
        toast.success('Dossier supprimé.');
      } else if (dialog === 'deleteFile') {
        await api(`/api/documents/${target.id}`, { method: 'DELETE' });
        toast.success('Fichier supprimé.');
      }
      closeDialog();
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  const moveOptions = dialog === 'moveFile' ? flatten(childrenOf, 'root', 0, [], null) : [];
  const root = rootLabel || (data ? data.teacher.fullName : 'Documents');
  const empty = data && data.folders.length === 0 && data.documents.length === 0;

  return (
    <div className="document-space grid grid-cols-1 gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
      <Card className="hidden self-start p-3 lg:block">
        <p className="px-2 pb-2 text-xs font-semibold text-ink-500">Arborescence</p>
        <ul>
          <li>
            <button
              type="button"
              onClick={() => setFolderId(null)}
              className={cx(
                'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-forest-50',
                folderId === null ? 'bg-pistachio-100 font-semibold text-forest-900' : 'text-ink-700',
              )}
            >
              <Home className="h-4 w-4 text-pistachio-600" />
              <span className="truncate">{root}</span>
            </button>
            <ul>
              {(childrenOf.root || []).map((node) => (
                <TreeNode
                  key={node.id}
                  node={node}
                  childrenOf={childrenOf}
                  currentId={folderId}
                  trail={trail}
                  onOpen={setFolderId}
                  depth={1}
                />
              ))}
            </ul>
          </li>
        </ul>
      </Card>

      <div
        onDragOver={(event) => {
          if (!editable) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          if (!editable) return;
          event.preventDefault();
          setDragging(false);
          upload(event.dataTransfer.files);
        }}
      >
        <Card className={cx('overflow-hidden transition', dragging && 'ring-2 ring-pistachio-400')}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest-100 p-3 sm:p-4">
            <nav className="flex flex-wrap items-center gap-1 text-sm" aria-label="Fil d'Ariane">
              <button
                type="button"
                onClick={() => setFolderId(null)}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium hover:bg-forest-50',
                  !folderId ? 'text-forest-900' : 'text-ink-600',
                )}
              >
                <Home className="h-4 w-4" />
                {root}
              </button>
              {data &&
                data.breadcrumb.map((item, index) => (
                  <span key={item.id} className="inline-flex items-center gap-1">
                    <ChevronRight className="h-4 w-4 text-ink-400" />
                    <button
                      type="button"
                      onClick={() => setFolderId(item.id)}
                      className={cx(
                        'rounded-lg px-2 py-1 font-medium hover:bg-forest-50',
                        index === data.breadcrumb.length - 1 ? 'text-forest-900' : 'text-ink-600',
                      )}
                    >
                      {item.name}
                    </button>
                  </span>
                ))}
            </nav>
            {editable && (
              <div className="file-tools flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" icon={FolderPlus} onClick={() => openDialog('newFolder')}>
                  Nouveau dossier
                </Button>
                <Button size="sm" icon={Upload} onClick={() => fileInput.current.click()}>
                  Ajouter des fichiers
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  accept={acceptAttribute + ',.mp3,.mp4,.m4a,.webm,.ogg'}
                  className="hidden"
                  onChange={(event) => {
                    upload(event.target.files);
                    event.target.value = '';
                  }}
                />
              </div>
            )}
          </div>

          {loading && !data && <Spinner />}
          {empty && (
            <div className="p-6">
              <EmptyState
                icon={FolderOpen}
                title="Ce dossier est vide"
                text={
                  editable
                    ? 'Créez un dossier ou glissez des fichiers ici. Formats acceptés : PDF, DOCX, PPTX, XLSX, TXT, images, audio et vidéo.'
                    : "Le professeur n'a pas encore ajouté de documents ici."
                }
              />
            </div>
          )}
          {data && !empty && (
            <div className="overflow-x-auto">
              <table className="file-list w-full text-left text-sm">
                <thead className="bg-paper text-xs text-ink-500">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Nom</th>
                    <th className="px-4 py-2.5 font-semibold">Type</th>
                    <th className="px-4 py-2.5 font-semibold">Taille</th>
                    <th className="px-4 py-2.5 font-semibold">Ajouté le</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-forest-50">
                  {data.folders.map((folder) => (
                    <tr key={`f${folder.id}`} className="hover:bg-paper">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setFolderId(folder.id)}
                          className="flex items-center gap-3 font-medium text-forest-900"
                        >
                          <Folder className="h-5 w-5 fill-pistachio-200 text-pistachio-600" />
                          {folder.name}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-ink-500">Dossier</td>
                      <td className="px-4 py-3 text-ink-500">
                        {folder.itemCount} élément{folder.itemCount > 1 ? 's' : ''}
                      </td>
                      <td className="px-4 py-3 text-ink-500">{formatDate(folder.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setFolderId(folder.id)}
                            aria-label="Ouvrir"
                          >
                            <FolderOpen className="h-4 w-4" />
                          </Button>
                          {editable && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openDialog('renameFolder', folder)}
                                aria-label="Renommer"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openDialog('deleteFolder', folder)}
                                aria-label="Supprimer"
                              >
                                <Trash2 className="h-4 w-4 text-red-500" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {data.documents.map((document) => (
                    <tr key={`d${document.id}`} className="hover:bg-paper">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 font-medium text-forest-900">
                          <FileTypeIcon extension={document.extension} />
                          <span className="break-all">{document.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 uppercase text-ink-500">{document.extension}</td>
                      <td className="px-4 py-3 text-ink-500">{formatSize(document.sizeBytes)}</td>
                      <td className="px-4 py-3 text-ink-500">{formatDate(document.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          {previewable.includes(document.extension) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setPreview(document)}
                              aria-label="Prévisualiser"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          )}
                          <a
                            href={document.url}
                            download
                            className="inline-flex items-center rounded-xl px-3 py-1.5 text-ink-600 hover:bg-forest-50"
                            aria-label="Télécharger"
                          >
                            <Download className="h-4 w-4" />
                          </a>
                          {editable && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openDialog('renameFile', document)}
                                aria-label="Renommer"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setTarget(document);
                                  setValue(document.folderId === null ? '' : String(document.folderId));
                                  setDialog('moveFile');
                                }}
                                aria-label="Déplacer"
                              >
                                <FolderInput className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openDialog('deleteFile', document)}
                                aria-label="Supprimer"
                              >
                                <Trash2 className="h-4 w-4 text-red-500" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={dialog === 'newFolder' || dialog === 'renameFolder' || dialog === 'renameFile'}
        onClose={closeDialog}
        title={
          dialog === 'newFolder'
            ? 'Nouveau dossier'
            : dialog === 'renameFolder'
              ? 'Renommer le dossier'
              : 'Renommer le fichier'
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>
              Annuler
            </Button>
            <Button loading={busy} disabled={!value.trim()} onClick={submitDialog}>
              {dialog === 'newFolder' ? 'Créer' : 'Renommer'}
            </Button>
          </>
        }
      >
        <input
          autoFocus
          className={inputClass}
          value={value}
          maxLength={120}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && value.trim() && submitDialog()}
          placeholder="Nom"
        />
      </Modal>

      <Modal
        open={dialog === 'moveFile'}
        onClose={closeDialog}
        title="Déplacer le fichier"
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>
              Annuler
            </Button>
            <Button loading={busy} onClick={submitDialog}>
              Déplacer ici
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-ink-600">
          Choisissez le dossier de destination pour « {target ? target.name : ''} ».
        </p>
        <div className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-forest-100 p-2">
          <label
            className={cx(
              'flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-paper',
              value === '' && 'bg-pistachio-50',
            )}
          >
            <input type="radio" name="destination" checked={value === ''} onChange={() => setValue('')} />
            <Home className="h-4 w-4 text-pistachio-600" />
            Racine
          </label>
          {moveOptions.map((folder) => (
            <label
              key={folder.id}
              style={{ paddingLeft: `${folder.depth * 16 + 8}px` }}
              className={cx(
                'flex cursor-pointer items-center gap-2 rounded-lg py-2 pr-2 text-sm hover:bg-paper',
                value === String(folder.id) && 'bg-pistachio-50',
              )}
            >
              <input
                type="radio"
                name="destination"
                checked={value === String(folder.id)}
                onChange={() => setValue(String(folder.id))}
              />
              <Folder className="h-4 w-4 text-pistachio-600" />
              {folder.name}
            </label>
          ))}
        </div>
      </Modal>

      <ConfirmModal
        open={dialog === 'deleteFolder' || dialog === 'deleteFile'}
        onClose={closeDialog}
        onConfirm={submitDialog}
        loading={busy}
        title={dialog === 'deleteFolder' ? 'Supprimer le dossier' : 'Supprimer le fichier'}
        message={
          dialog === 'deleteFolder'
            ? `Le dossier « ${target ? target.name : ''} », ses sous-dossiers et tous les fichiers qu'ils contiennent seront définitivement supprimés.`
            : `Le fichier « ${target ? target.name : ''} » sera définitivement supprimé.`
        }
        confirmLabel="Supprimer"
      />

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview ? preview.name : ''}
        size="xl"
        footer={
          preview && (
            <a
              href={preview.url}
              download
              className="inline-flex items-center gap-2 rounded-xl bg-pistachio-400 px-4 py-2.5 text-sm font-semibold text-forest-900 hover:bg-pistachio-300"
            >
              <Download className="h-4 w-4" />
              Télécharger
            </a>
          )
        }
      >
        {preview && imageTypes.includes(preview.extension) && (
          <img
            src={`${preview.url}?inline=1`}
            alt={preview.name}
            className="mx-auto max-h-[70vh] rounded-xl object-contain"
          />
        )}
        {preview && !imageTypes.includes(preview.extension) && (
          <iframe
            title={preview.name}
            src={`${preview.url}?inline=1`}
            className="h-[70vh] w-full rounded-xl border border-forest-100"
          />
        )}
      </Modal>
    </div>
  );
}

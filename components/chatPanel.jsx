import { Person } from './controls';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  MoreHorizontal,
  Ban,
  Archive,
  ArchiveRestore,
  Star,
  Trash2,
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  MessageSquare,
  Mic,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import { api } from '../lib/apiClient';
import { dayLabel, formatDate, formatSize, formatTime } from '../lib/format';
import { getSocket } from '../lib/socketClient';
import { maxAttachmentBytes, useUploads } from '../lib/uploadManager';
import { VoiceBar, VoicePlayer } from './voiceRecorder';
import { useToast } from './toast';
import {
  Avatar,
  Badge,
  Button,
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

function NameLink({ viewer, person, className }) {
  if (viewer.role !== 'student') return <span className={className}>{person.fullName}</span>;
  return (
    <Link
      href={`/student/teacher/${person.id}?from=chat`}
      onClick={(event) => event.stopPropagation()}
      className={`${className} hover:underline`}
    >
      {person.fullName}
    </Link>
  );
}

function PendingFile({ file, onRemove }) {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!file.type.startsWith('image/')) return undefined;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="flex items-center gap-2 rounded-xl border border-forest-100 bg-white py-1.5 pl-1.5 pr-2 text-xs shadow-card">
      {preview ? (
        <img src={preview} alt="" className="h-9 w-9 rounded-lg object-cover" />
      ) : (
        <FileTypeIcon extension={extensionOfName(file.name)} className="m-2 h-5 w-5" />
      )}
      <div className="max-w-[9rem]">
        <p className="truncate font-medium text-ink-800">{file.name}</p>
        <p className="text-ink-400">{formatSize(file.size)}</p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="rounded-full p-1 text-ink-400 hover:bg-forest-50 hover:text-ink-700"
        aria-label="Retirer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function Attachment({ attachment, mine, onPreview }) {
  if (attachment.kind === 'image') {
    return (
      <button type="button" onClick={() => onPreview(attachment)} className="block overflow-hidden rounded-xl">
        <img
          src={`${attachment.url}?inline=1`}
          alt={attachment.name}
          className="max-h-60 max-w-full rounded-xl object-cover"
          loading="lazy"
        />
      </button>
    );
  }
  if (attachment.kind === 'audio') return <VoicePlayer src={`${attachment.url}?inline=1`} />;
  return (
    <a
      href={attachment.url}
      className={cx(
        'flex items-center gap-3 rounded-xl p-2.5 text-xs',
        mine ? 'bg-forest-700/60 text-white' : 'bg-paper text-ink-800',
      )}
      download
    >
      <FileTypeIcon extension={extensionOfName(attachment.name)} className="h-6 w-6" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{attachment.name}</p>
        <p className={mine ? 'text-forest-100' : 'text-ink-500'}>{formatSize(attachment.sizeBytes)}</p>
      </div>
      <Download className="h-4 w-4 shrink-0" />
    </a>
  );
}

export default function ChatPanel({ user }) {
  const router = useRouter();
  const toast = useToast();
  const uploads = useUploads();
  const [recording, setRecording] = useState(false);
  const [menu, options] = useState(null);
  const [revision, refreshStars] = useState(0);
  const [folder, selectFolder] = useState('Messages');
  const [deleting, ask] = useState(null);
  const [favorites, stars] = useState(null);
  const [working, wait] = useState(false);
  const [contacts, setContacts] = useState(null);
  const [filter, setFilter] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [thread, setThread] = useState({ messages: [], hasMore: false, loading: false });
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [reply, respond] = useState(null);
  const swipe = useRef(null);
  useEffect(() => respond(null), [activeId]);
  const [sending, setSending] = useState(false);
  const [preview, setPreview] = useState(null);
  const scroller = useRef(null);
  const stick = useRef(true);
  const activeRef = useRef(null);
  const conversationRef = useRef(null);
  const fileInput = useRef(null);
  const initialised = useRef(false);

  const loadContacts = useCallback(async () => {
    try {
      const data = await api('/api/messages/conversations');
      setContacts(data.contacts);
    } catch (error) {
      toast.error(error.message);
    }
  }, [toast]);

  const openThread = useCallback(
    async (peerId) => {
      stars(null);
      ask(null);
      activeRef.current = peerId;
      conversationRef.current = null;
      setActiveId(peerId);
      setThread({ messages: [], hasMore: false, loading: true });
      setFiles([]);
      setText('');
      stick.current = true;
      try {
        const data = await api(`/api/messages/${peerId}`);
        if (activeRef.current !== peerId) return;
        conversationRef.current = data.conversationId;
        setThread({ messages: data.messages, hasMore: data.hasMore, loading: false });
        setContacts((current) =>
          current
            ? current.map((contact) => (contact.id === peerId ? { ...contact, unread: 0 } : contact))
            : current,
        );
        window.dispatchEvent(new Event('classio:unread'));
      } catch (error) {
        toast.error(error.message);
        setThread({ messages: [], hasMore: false, loading: false });
      }
    },
    [toast],
  );

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    if (!contacts || initialised.current || !router.isReady) return;
    initialised.current = true;
    const wanted = Number(router.query.userId);
    const target = contacts.find((contact) => contact.id === wanted);
    if (target) {
      if (target.archived) selectFolder('Archives');
      openThread(wanted);
    }
  }, [contacts, router.isReady, router.query.userId, openThread]);

  useEffect(() => {
    const socket = getSocket();
    const onNew = (message) => {
      loadContacts();
      const fromActive = message.senderId === activeRef.current;
      const fromMe = message.senderId === user.id;
      if (fromActive) {
        conversationRef.current = message.conversationId;
        setThread((current) =>
          current.messages.some((item) => item.id === message.id)
            ? current
            : { ...current, messages: [...current.messages, message] },
        );
        api(`/api/messages/${activeRef.current}`, { method: 'PATCH' })
          .then(() => window.dispatchEvent(new Event('classio:unread')))
          .catch(() => {});
      } else if (fromMe && activeRef.current) {
        if (conversationRef.current === message.conversationId) {
          setThread((current) =>
            current.messages.some((item) => item.id === message.id)
              ? current
              : { ...current, messages: [...current.messages, message] },
          );
        } else if (conversationRef.current === null) {
          openThread(activeRef.current);
        }
      }
    };
    const onRead = ({ conversationId }) => {
      loadContacts();
      if (conversationRef.current === conversationId) {
        setThread((current) => ({
          ...current,
          messages: current.messages.map((item) =>
            item.senderId === user.id && !item.readAt ? { ...item, readAt: new Date().toISOString() } : item,
          ),
        }));
      }
    };
    socket.on('message:new', onNew);
    socket.on('message:read', onRead);
    return () => {
      socket.off('message:new', onNew);
      socket.off('message:read', onRead);
    };
  }, [loadContacts, openThread, user.id]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && stick.current) element.scrollTop = element.scrollHeight;
  }, [thread.messages, thread.loading]);

  async function loadOlder() {
    const peerAtRequest = activeRef.current;
    const first = thread.messages[0];
    if (!first) return;
    const element = scroller.current;
    const previousHeight = element ? element.scrollHeight : 0;
    try {
      const data = await api(`/api/messages/${activeRef.current}?before=${first.id}`);
      if (activeRef.current !== peerAtRequest) return;
      stick.current = false;
      setThread((current) => ({
        ...current,
        messages: [...data.messages, ...current.messages],
        hasMore: data.hasMore,
      }));
      requestAnimationFrame(() => {
        if (element) element.scrollTop = element.scrollHeight - previousHeight;
      });
    } catch (error) {
      toast.error(error.message);
    }
  }

  function onScroll() {
    const element = scroller.current;
    stick.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
  }

  function addFiles(list) {
    const accepted = [];
    Array.from(list).forEach((file) => {
      const extension = extensionOfName(file.name);
      if (!allowedExtensions.includes(extension))
        toast.error(`Le type de fichier de « ${file.name} » n'est pas autorisé.`);
      else if (file.size > maxAttachmentBytes)
        toast.error(`« ${file.name} » dépasse ${Math.round(maxAttachmentBytes / 1048576)} Mo.`);
      else accepted.push(file);
    });
    setFiles((current) => [...current, ...accepted].slice(0, 5));
  }

  async function send(event) {
    if (event) event.preventDefault();
    const body = text.trim();
    if ((!body && !files.length) || sending || !activeId) return;
    const peerId = activeId;
    stick.current = true;
    respond(null);
    if (files.length) {
      const attached = files;
      uploads.enqueue({
        label:
          attached.length === 1
            ? attached[0].name
            : `${attached.length} fichiers pour ${active ? active.fullName : 'votre contact'}`,
        size: attached.reduce((total, file) => total + file.size, 0),
        url: `/api/messages/${peerId}`,
        meta: { kind: 'message', peerId, body, names: attached.map((file) => file.name) },
        build: () => {
          const form = new FormData();
          if (reply) form.append('replyTo', String(reply.id));
          if (body) form.append('body', body);
          attached.forEach((file) => form.append('files', file));
          return form;
        },
        onDone: (data) =>
          window.dispatchEvent(
            new CustomEvent('classio:messageSent', { detail: { peerId, message: data.message } }),
          ),
      });
      setText('');
      setFiles([]);
      return;
    }
    setSending(true);
    const form = new FormData();
    if (reply) form.append('replyTo', String(reply.id));
    form.append('body', body);
    try {
      const data = await api(`/api/messages/${peerId}`, { method: 'POST', form });
      conversationRef.current = data.message.conversationId;
      setThread((current) =>
        current.messages.some((item) => item.id === data.message.id)
          ? current
          : { ...current, messages: [...current.messages, data.message] },
      );
      setText('');
      loadContacts();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSending(false);
    }
  }

  function sendVoice(file) {
    const peerId = activeRef.current;
    setRecording(false);
    if (!peerId) return;
    respond(null);
    stick.current = true;
    uploads.enqueue({
      label: 'Message vocal',
      size: file.size,
      url: `/api/messages/${peerId}`,
      meta: { kind: 'message', peerId, body: '', names: ['Message vocal'] },
      build: () => {
        const form = new FormData();
        if (reply) form.append('replyTo', String(reply.id));
        form.append('files', file);
        return form;
      },
      onDone: (data) =>
        window.dispatchEvent(
          new CustomEvent('classio:messageSent', { detail: { peerId, message: data.message } }),
        ),
    });
  }

  useEffect(() => {
    setRecording(false);
  }, [activeId]);

  useEffect(() => {
    const onSent = ({ detail }) => {
      loadContacts();
      if (detail.peerId !== activeRef.current) return;
      conversationRef.current = detail.message.conversationId;
      setThread((current) =>
        current.messages.some((item) => item.id === detail.message.id)
          ? current
          : { ...current, messages: [...current.messages, detail.message] },
      );
    };
    window.addEventListener('classio:messageSent', onSent);
    return () => window.removeEventListener('classio:messageSent', onSent);
  }, [loadContacts]);

  const pendingUploads = uploads.items.filter(
    (item) =>
      item.meta &&
      item.meta.kind === 'message' &&
      item.meta.peerId === activeId &&
      ['queued', 'uploading', 'error'].includes(item.status),
  );

  function onKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  }

  const applyChange = useCallback(
    (change) => {
      loadContacts();
      window.dispatchEvent(new Event('classio:unread'));
      const { action, messageId, value } = change;
      if (action === 'archive') return;
      refreshStars((n) => n + 1);
      stars((t) => {
        if (!t || t.contact.conversationId !== change.conversationId) return t;
        if (action === 'clear') return null;
        if (action === 'favorite' && value) return t;
        return { ...t, messages: t.messages.filter((m) => m.id !== messageId) };
      });
      if (conversationRef.current !== change.conversationId) return;
      if (action === 'clear') {
        setThread({ loading: false, hasMore: false, messages: [] });
        respond(null);
        stars(null);
        setPreview(null);
        setActiveId(null);
        activeRef.current = null;
        conversationRef.current = null;
        return;
      }
      function alter(t) {
        if (!t) return null;
        return {
          ...t,
          messages:
            action === 'favorite'
              ? t.messages.map((m) => (m.id === messageId ? { ...m, favorite: value } : m))
              : t.messages
                  .filter((m) => action === 'everyone' || m.id !== messageId)
                  .map((m) =>
                    m.id === messageId
                      ? { ...m, deleted: true, body: null, attachments: [], favorite: false, reply: null }
                      : m,
                  )
                  .map((m) => (m.reply?.id === messageId ? { ...m, reply: null } : m)),
        };
      }
      setThread(alter);
      if (action !== 'favorite') {
        respond((r) => (r?.id === messageId ? null : r));
        setPreview(null);
      }
    },
    [loadContacts],
  );
  useEffect(() => {
    const socket = getSocket();
    socket.on('chat:change', applyChange);
    return () => socket.off('chat:change', applyChange);
  }, [applyChange]);
  async function act(action, messageId, value, target = null) {
    options(null);
    wait(true);
    try {
      const change = await api('/api/messages/actions', {
        method: 'POST',
        json: {
          action,
          messageId,
          value,
          conversationId: target ? target.conversationId : conversationRef.current || active?.conversationId,
          peerId: target?.id,
        },
      });
      applyChange(change);
      ask(null);
      if (action === 'archive') {
        selectFolder(value ? 'Archives' : 'Messages');
        toast.success(value ? 'Conversation archivée.' : 'Conversation restaurée.');
      } else if (action !== 'favorite')
        toast.success(action === 'clear' ? 'Conversation effacée pour vous.' : 'Message supprimé.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      wait(false);
    }
  }
  async function seeStars(contact, before) {
    options(null);
    try {
      const data = await api('/api/messages/' + contact.id + '?favorites=1&before=' + (before || 0));
      stars((t) => ({
        ...data,
        contact,
        messages: before ? [...data.messages, ...(t?.messages || [])] : data.messages,
      }));
    } catch (e) {
      toast.error(e.message);
    }
  }
  const visibleContacts = useMemo(() => {
    if (!contacts) return [];
    const term = filter.trim().toLowerCase();
    return contacts.filter(
      (contact) =>
        (folder === 'Archives' ? contact.archived : !contact.archived) &&
        contact.fullName.toLowerCase().includes(term),
    );
  }, [contacts, filter, folder]);

  const active = contacts ? contacts.find((contact) => contact.id === activeId) : null;
  const isTeacher = user.role === 'teacher';

  const rows = [];
  let lastDay = '';
  thread.messages.forEach((message) => {
    const day = new Date(message.createdAt).toDateString();
    if (day !== lastDay) {
      rows.push({ type: 'day', key: `day-${message.id}`, label: dayLabel(message.createdAt) });
      lastDay = day;
    }
    rows.push({ type: 'message', key: message.id, message });
  });

  return (
    <div className="grid h-[calc(100vh-9rem)] min-h-[480px] overflow-hidden rounded-2xl border border-forest-100 bg-white shadow-card md:grid-cols-[320px_1fr]">
      {menu && (
        <Modal open size="sm" title="Options de la conversation" onClose={() => options(null)}>
          <div className="flex items-center gap-3 pb-4 mb-2 border-b border-forest-100">
            <Avatar name={menu.fullName} src={menu.avatarUrl} size="md" />
            <strong>{menu.fullName}</strong>
          </div>
          <div className="chat-options">
            <button disabled={working} onClick={() => act('archive', null, !menu.archived, menu)}>
              {menu.archived ? <ArchiveRestore size={19} /> : <Archive size={19} />}
              {menu.archived ? 'Désarchiver' : 'Archiver'}
            </button>
            <button onClick={() => seeStars(menu)}>
              <Star size={18} />
              Messages étoilés
            </button>
            {menu.lastMessageAt && (
              <button
                className="text-red-700"
                onClick={() => {
                  options(null);
                  ask({ all: true, target: menu });
                }}
              >
                <Trash2 size={18} />
                Supprimer la conversation
              </button>
            )}
          </div>
        </Modal>
      )}
      {deleting && (
        <Modal
          open
          title={deleting.all ? 'Supprimer la conversation ?' : 'Supprimer le message ?'}
          onClose={() => ask(null)}
        >
          <p className="text-sm mb-4">
            {deleting.all
              ? 'Tout votre historique sera effacé. Votre interlocuteur gardera sa copie. Vous pourrez reprendre la discussion dans Messages.'
              : 'Cette action est définitive. La suppression pour vous garde le message chez votre interlocuteur.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="soft" onClick={() => ask(null)}>
              Annuler
            </button>
            <button
              disabled={working}
              className="soft"
              onClick={() => act(deleting.all ? 'clear' : 'hide', deleting.id, null, deleting.target)}
            >
              Supprimer pour moi
            </button>
            {deleting.senderId === user.id && (
              <button
                className="rounded-xl bg-red-700 px-3 py-2 text-sm font-bold text-white"
                disabled={working}
                onClick={() => act('everyone', deleting.id)}
              >
                Supprimer pour tout le monde
              </button>
            )}
          </div>
        </Modal>
      )}
      {favorites && (
        <Modal open title={'Messages étoilés · ' + favorites.contact.fullName} onClose={() => stars(null)}>
          {favorites.messages.length === 0 && <p>Aucun message favori.</p>}
          {favorites.messages.map((m) => (
            <article className="rounded-xl bg-paper p-3 mb-3" key={m.id}>
              <button
                className="float-right p-2"
                aria-label="Retirer des favoris"
                disabled={working}
                onClick={() => act('favorite', m.id, false, favorites.contact)}
              >
                <Star stroke="none" fill="#f4bd43" size={17} />
              </button>
              <b className="text-xs">
                {m.senderId === user.id ? 'Moi' : favorites.contact.fullName} · {formatDate(m.createdAt)}
              </b>
              <p className="text-sm whitespace-pre-wrap">{m.body}</p>
              {m.attachments.map((f) => (
                <a key={f.id} href={f.url} download className="soft">
                  {f.name}
                </a>
              ))}
            </article>
          ))}
          {favorites.hasMore && favorites.messages.length > 0 && (
            <button className="soft" onClick={() => seeStars(favorites.contact, favorites.messages[0].id)}>
              Plus anciens
            </button>
          )}
        </Modal>
      )}
      <section
        className={cx('flex min-h-0 flex-col border-r border-forest-100', activeId ? 'hidden md:flex' : 'flex')}
      >
        <div className="border-b border-forest-100 p-3">
          <div className="flex flex-wrap gap-1 mb-2">
            {['Messages', 'Favoris', 'Archives'].map((v) => (
              <button
                type="button"
                key={v}
                className={
                  'px-2 py-2 rounded-lg text-xs font-semibold ' +
                  (v === folder ? 'bg-forest-800 text-white' : 'bg-forest-50 text-forest-800')
                }
                onClick={() => {
                  selectFolder(v);
                  setFilter('');
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              className={`${inputClass} pl-10`}
              placeholder={
                folder === 'Favoris'
                  ? 'Message, nom ou fichier'
                  : isTeacher
                    ? 'Rechercher un étudiant'
                    : 'Rechercher un professeur'
              }
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {folder === 'Favoris' ? (
            <FavoriteMessages
              user={user}
              filter={filter}
              revision={revision}
              working={working}
              remove={(m) => act('favorite', m.id, false, { id: m.peerId, conversationId: m.conversationId })}
              openThread={openThread}
            />
          ) : (
            <>
              {!contacts && <Spinner />}
              {contacts && contacts.length === 0 && (
                <p className="px-5 py-10 text-center text-sm text-ink-500">
                  {isTeacher
                    ? "Vous n'avez pas encore d'étudiants affectés."
                    : 'Vos contacts apparaîtront après affectation.'}
                </p>
              )}
              {!!contacts?.length && !visibleContacts.length && (
                <p className="p-4 text-sm text-ink-500">
                  {folder === 'Archives' ? 'Aucune conversation archivée.' : 'Aucune discussion trouvée.'}
                </p>
              )}
              {visibleContacts.map((contact) => (
                <div
                  key={contact.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openThread(contact.id)}
                  onKeyDown={(event) =>
                    event.target === event.currentTarget && event.key === 'Enter' && openThread(contact.id)
                  }
                  className={cx(
                    'flex w-full cursor-pointer items-center gap-3 border-b border-forest-50 px-4 py-3 text-left transition hover:bg-paper',
                    contact.id === activeId && 'bg-pistachio-50',
                  )}
                >
                  <span className="relative">
                    <Avatar src={contact.avatarUrl} name={contact.fullName} size="md" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <NameLink
                        viewer={user}
                        person={contact}
                        className="truncate text-sm font-semibold text-forest-900"
                      />
                      {contact.lastMessageAt && (
                        <span className="shrink-0 text-[11px] text-ink-400">
                          {formatDate(contact.lastMessageAt) === formatDate(new Date())
                            ? formatTime(contact.lastMessageAt)
                            : formatDate(contact.lastMessageAt)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={cx(
                          'truncate text-xs',
                          contact.unread ? 'font-semibold text-ink-800' : 'text-ink-500',
                        )}
                      >
                        {contact.lastPreview
                          ? `${contact.lastFromMe ? 'Vous : ' : ''}${contact.lastPreview}`
                          : contact.specialty || 'Aucun message'}
                      </p>
                      {contact.unread > 0 && (
                        <span className="rounded-full bg-pistachio-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {contact.unread}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="shrink-0 rounded-full p-2 text-forest-700 hover:bg-forest-100"
                    aria-label={'Options de ' + contact.fullName}
                    aria-haspopup="dialog"
                    onClick={(e) => {
                      e.stopPropagation();
                      options(contact);
                    }}
                  >
                    <MoreHorizontal size={20} />
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      </section>

      <section className={cx('min-h-0 flex-col', activeId ? 'flex' : 'hidden md:flex')}>
        {!active ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              icon={MessageSquare}
              title="Sélectionnez une conversation"
              text="Vos échanges s'affichent ici et restent disponibles à chaque connexion."
            />
          </div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-forest-100 px-4 py-3">
              <button
                type="button"
                onClick={() => {
                  activeRef.current = null;
                  setActiveId(null);
                }}
                className="rounded-lg p-1.5 text-ink-600 hover:bg-forest-50 md:hidden"
                aria-label="Retour"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <Avatar src={active.avatarUrl} name={active.fullName} size="sm" />
              <div className="min-w-0">
                <NameLink
                  viewer={user}
                  person={active}
                  className="block truncate text-sm font-semibold text-forest-900"
                />
                {active.specialty && <Badge className="mt-0.5">{active.specialty}</Badge>}
              </div>
            </header>
            <div
              ref={scroller}
              onScroll={onScroll}
              className="min-h-0 flex-1 space-y-1 overflow-y-auto bg-paper px-4 py-4"
            >
              {thread.loading && <Spinner />}
              {!thread.loading && thread.hasMore && (
                <div className="pb-3 text-center">
                  <Button variant="secondary" size="sm" onClick={loadOlder}>
                    Charger les messages précédents
                  </Button>
                </div>
              )}
              {!thread.loading && thread.messages.length === 0 && (
                <p className="py-10 text-center text-sm text-ink-500">Aucun message. Écrivez le premier.</p>
              )}
              {rows.map((row) => {
                if (row.type === 'day') {
                  return (
                    <div key={row.key} className="py-3 text-center">
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-medium capitalize text-ink-500 shadow-card">
                        {row.label}
                      </span>
                    </div>
                  );
                }
                const message = row.message;
                const mine = message.senderId === user.id;
                if (message.deleted)
                  return (
                    <div key={row.key} className={'flex ' + (mine ? 'justify-end' : 'justify-start')}>
                      <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2 bg-forest-50 text-ink-600 text-sm">
                        <Ban size={16} />
                        <i>Ce message a été supprimé</i>
                        <small>{formatTime(message.createdAt)}</small>
                        <button
                          className="p-1"
                          aria-label="Masquer pour moi"
                          onClick={() => ask({ id: message.id })}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );

                return (
                  <div
                    key={row.key}
                    onTouchStart={(e) => (swipe.current = e.touches[0])}
                    onTouchEnd={(e) => {
                      const p = swipe.current,
                        t = e.changedTouches[0];
                      if (p && Math.abs(t.clientX - p.clientX) > 60 && Math.abs(t.clientY - p.clientY) < 35)
                        respond(message);
                      swipe.current = null;
                    }}
                    className={cx('flex', mine ? 'justify-end' : 'justify-start')}
                  >
                    <div
                      className={cx(
                        'max-w-[85%] space-y-1.5 rounded-2xl px-3.5 py-2.5 shadow-card sm:max-w-[70%]',
                        mine ? 'rounded-br-md bg-forest-800 text-white' : 'rounded-bl-md bg-white text-ink-800',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => respond(message)}
                        className="block text-xs font-medium opacity-80 hover:underline"
                      >
                        ↩ Répondre
                      </button>
                      <div className="flex items-center gap-3 text-xs">
                        <button
                          type="button"
                          className="p-1"
                          aria-label={message.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                          aria-pressed={!!message.favorite}
                          disabled={working}
                          onClick={() => act('favorite', message.id, !message.favorite)}
                        >
                          <Star
                            size={16}
                            stroke={message.favorite ? 'none' : 'currentColor'}
                            fill={message.favorite ? '#f4bd43' : 'none'}
                          />
                        </button>
                        <button
                          type="button"
                          className="p-1"
                          aria-label="Supprimer le message"
                          onClick={() => ask(message)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      {message.reply && (
                        <blockquote className="border-l-2 border-pistachio-400 bg-black/5 p-2 text-xs">
                          <b>
                            {message.reply.senderId === user.id ? (
                              'Vous'
                            ) : (
                              <Person name={active?.fullName} src={active?.avatarUrl} />
                            )}
                          </b>
                          <p className="line-clamp-2">{message.reply.body || 'Pièce jointe'}</p>
                        </blockquote>
                      )}
                      {message.attachments.map((attachment) => (
                        <Attachment
                          key={attachment.id}
                          attachment={attachment}
                          mine={mine}
                          onPreview={setPreview}
                        />
                      ))}
                      {message.body && <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>}
                      <div
                        className={cx(
                          'flex items-center justify-end gap-1 text-[11px]',
                          mine ? 'text-forest-200' : 'text-ink-400',
                        )}
                      >
                        {formatTime(message.createdAt)}
                        {mine &&
                          (message.readAt ? (
                            <CheckCheck className="h-3.5 w-3.5 text-pistachio-300" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
              {pendingUploads.map((item) => (
                <div key={item.id} className="flex justify-end">
                  <div className="w-72 max-w-[85%] space-y-2 rounded-2xl rounded-br-md bg-forest-700 px-3.5 py-2.5 text-white shadow-card">
                    {item.meta.names.map((name) => (
                      <p key={name} className="truncate text-xs font-semibold">
                        {name}
                      </p>
                    ))}
                    {item.meta.body && <p className="whitespace-pre-wrap break-words text-sm">{item.meta.body}</p>}
                    {item.status === 'error' ? (
                      <div className="flex items-center gap-2 text-xs text-red-200">
                        <span className="flex-1">{item.error}</span>
                        <button type="button" onClick={() => uploads.retry(item.id)} aria-label="Relancer">
                          <RefreshCw className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => uploads.dismiss(item.id)} aria-label="Abandonner">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-forest-900/50">
                          <div
                            className="h-full rounded-full bg-pistachio-300 transition-all"
                            style={{ width: `${Math.round(item.progress * 100)}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-forest-100">{Math.round(item.progress * 100)} %</span>
                        <button type="button" onClick={() => uploads.cancel(item.id)} aria-label="Annuler l'envoi">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={send} className="border-t border-forest-100 bg-white p-3">
              {reply && (
                <div className="mb-2 flex items-center gap-3 rounded-xl bg-forest-50 p-3 text-sm">
                  <span className="flex-1 truncate">
                    Réponse à{' '}
                    {reply.senderId === user.id ? (
                      'vous'
                    ) : (
                      <Person name={active?.fullName} src={active?.avatarUrl} />
                    )}{' '}
                    · {reply.body || 'Pièce jointe'}
                  </span>
                  <button aria-label="Annuler la réponse" type="button" onClick={() => respond(null)}>
                    ✕
                  </button>
                </div>
              )}
              {files.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-2">
                  {files.map((file, index) => (
                    <PendingFile
                      key={`${file.name}-${index}`}
                      file={file}
                      onRemove={() => setFiles((current) => current.filter((_, position) => position !== index))}
                    />
                  ))}
                </div>
              )}
              {recording ? (
                <VoiceBar onSend={sendVoice} onCancel={() => setRecording(false)} />
              ) : (
                <div className="flex items-end gap-2">
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    accept={acceptAttribute}
                    className="hidden"
                    onChange={(event) => {
                      addFiles(event.target.files);
                      event.target.value = '';
                    }}
                  />
                  <Button
                    variant="ghost"
                    onClick={() => fileInput.current.click()}
                    aria-label="Joindre un fichier"
                    className="!px-3"
                  >
                    <Paperclip className="h-5 w-5" />
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setRecording(true)}
                    aria-label="Enregistrer un message vocal"
                    className="!px-3"
                  >
                    <Mic className="h-5 w-5" />
                  </Button>
                  <textarea
                    rows={1}
                    className={`${inputClass} max-h-32 resize-none`}
                    placeholder="Message"
                    value={text}
                    maxLength={4000}
                    onChange={(event) => setText(event.target.value)}
                    onKeyDown={onKeyDown}
                  />
                  <Button
                    type="submit"
                    loading={sending}
                    disabled={!text.trim() && !files.length}
                    aria-label="Envoyer"
                    className="!px-3.5"
                  >
                    <Send className="h-5 w-5" />
                  </Button>
                </div>
              )}
            </form>
          </>
        )}
      </section>

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview ? preview.name : ''}
        size="lg"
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
        {preview && (
          <img
            src={`${preview.url}?inline=1`}
            alt={preview.name}
            className="mx-auto max-h-[65vh] rounded-xl object-contain"
          />
        )}
      </Modal>
    </div>
  );
}

function FavoriteMessages({ user, filter, revision, working, remove, openThread }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const load = useCallback(
    async (before) => {
      const key = ++request.current;
      setBusy(true);
      setError('');
      try {
        const page = await api(
          '/api/messages/favorites?q=' + encodeURIComponent(filter) + (before ? '&before=' + before : ''),
        );
        if (request.current === key)
          setResult((prev) => (before ? { ...page, messages: [...prev.messages, ...page.messages] } : page));
      } catch (e) {
        if (request.current === key) setError(e.message);
      } finally {
        if (request.current === key) setBusy(false);
      }
    },
    [filter],
  );
  useEffect(() => {
    const timer = setTimeout(() => load(), filter ? 200 : 0);
    return () => {
      clearTimeout(timer);
      request.current++;
    };
  }, [load, revision, filter]);
  if (error)
    return (
      <p className="p-4 text-sm" role="alert">
        {error}
      </p>
    );
  if (!result) return <Spinner />;
  if (!result.messages.length)
    return (
      <p className="p-5 text-sm text-ink-500">
        {filter ? 'Aucun message trouvé.' : 'Cliquez sur l’étoile d’un message pour le retrouver ici.'}
      </p>
    );
  return (
    <div className="space-y-2 p-2" aria-busy={busy}>
      {result.messages.map((m) => (
        <article key={m.id} className="rounded-xl border border-forest-100 p-3 hover:bg-paper">
          <button
            className="float-right p-2"
            aria-label="Retirer ce message des favoris"
            disabled={working || busy}
            onClick={() => remove(m)}
          >
            <Star size={19} stroke="none" fill="#f4bd43" />
          </button>
          <div className="text-xs text-ink-500">{formatDate(m.createdAt)}</div>
          <button
            className="mt-1 break-words text-left text-sm font-semibold text-forest-800 hover:underline"
            onClick={() => openThread(m.peerId)}
          >
            {m.senderId === user.id ? 'Vous → ' : ''}
            {m.fullName}
          </button>
          {m.body && <p className="mt-2 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{m.body}</p>}
          {m.attachments.map((f) => (
            <a key={f.id} href={f.url} download className="mt-2 block truncate text-xs text-forest-700 underline">
              {f.name}
            </a>
          ))}
        </article>
      ))}
      {result.hasMore && (
        <button className="soft" disabled={busy} onClick={() => load(result.messages.at(-1).id)}>
          Plus anciens
        </button>
      )}
    </div>
  );
}

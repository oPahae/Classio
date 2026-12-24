import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const UploadContext = createContext(null);
const maxParallel = 2;

export const maxDocumentBytes = (Number(process.env.NEXT_PUBLIC_MAX_DOCUMENT_MB) || 25) * 1024 * 1024;
export const maxAttachmentBytes = (Number(process.env.NEXT_PUBLIC_MAX_ATTACHMENT_MB) || 10) * 1024 * 1024;

export function UploadProvider({ children }) {
  const [items, setItems] = useState([]);
  const store = useRef([]);
  const tasks = useRef(new Map());
  const counter = useRef(0);

  const publish = useCallback(() => {
    setItems(store.current.map((item) => ({ ...item })));
  }, []);

  const patch = useCallback(
    (id, changes) => {
      const item = store.current.find((entry) => entry.id === id);
      if (!item) return;
      Object.assign(item, changes);
      publish();
    },
    [publish]
  );

  const pump = useCallback(() => {
    const running = store.current.filter((item) => item.status === 'uploading').length;
    const free = maxParallel - running;
    store.current
      .filter((item) => item.status === 'queued')
      .slice(0, Math.max(free, 0))
      .forEach((item) => startTask(item.id));
  }, []);

  const startTask = useCallback(
    (id) => {
      const task = tasks.current.get(id);
      if (!task) return;
      const xhr = new XMLHttpRequest();
      task.xhr = xhr;
      patch(id, { status: 'uploading', progress: 0, error: null });
      xhr.open(task.method, task.url);
      xhr.responseType = 'json';
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) patch(id, { progress: event.loaded / event.total });
      };
      xhr.onload = () => {
        const ok = xhr.status >= 200 && xhr.status < 300;
        if (ok) {
          patch(id, { status: 'done', progress: 1, finishedAt: Date.now() });
          if (task.onDone) task.onDone(xhr.response);
        } else {
          if (xhr.status === 401) window.location.href = '/login';
          patch(id, { status: 'error', error: (xhr.response && xhr.response.error) || "L'envoi a échoué." });
        }
        pump();
      };
      xhr.onerror = () => {
        patch(id, { status: 'error', error: 'Connexion interrompue. Vous pouvez relancer cet envoi.' });
        pump();
      };
      xhr.onabort = () => {
        patch(id, { status: 'canceled' });
        pump();
      };
      xhr.send(task.build());
    },
    [patch, pump]
  );

  const enqueue = useCallback(
    ({ label, size, url, method = 'POST', build, meta, onDone }) => {
      counter.current += 1;
      const id = `upload-${Date.now()}-${counter.current}`;
      tasks.current.set(id, { url, method, build, onDone, xhr: null });
      store.current.push({ id, label, size, meta: meta || null, status: 'queued', progress: 0, error: null, finishedAt: null });
      publish();
      pump();
      return id;
    },
    [publish, pump]
  );

  const cancel = useCallback(
    (id) => {
      const task = tasks.current.get(id);
      const item = store.current.find((entry) => entry.id === id);
      if (!item) return;
      if (item.status === 'uploading' && task && task.xhr) task.xhr.abort();
      else if (item.status === 'queued') patch(id, { status: 'canceled' });
    },
    [patch]
  );

  const retry = useCallback(
    (id) => {
      patch(id, { status: 'queued', progress: 0, error: null });
      pump();
    },
    [patch, pump]
  );

  const dismiss = useCallback(
    (id) => {
      store.current = store.current.filter((item) => item.id !== id);
      tasks.current.delete(id);
      publish();
    },
    [publish]
  );

  const clearFinished = useCallback(() => {
    const keep = store.current.filter((item) => item.status === 'queued' || item.status === 'uploading' || item.status === 'error');
    store.current.filter((item) => !keep.includes(item)).forEach((item) => tasks.current.delete(item.id));
    store.current = keep;
    publish();
  }, [publish]);

  const active = items.some((item) => item.status === 'queued' || item.status === 'uploading');

  useEffect(() => {
    if (!active) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      const expired = store.current.filter((item) => item.status === 'done' && item.finishedAt && now - item.finishedAt > 10000);
      if (expired.length) {
        store.current = store.current.filter((item) => !expired.includes(item));
        expired.forEach((item) => tasks.current.delete(item.id));
        publish();
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [publish]);

  const value = useMemo(() => ({ items, active, enqueue, cancel, retry, dismiss, clearFinished }), [items, active, enqueue, cancel, retry, dismiss, clearFinished]);
  return <UploadContext.Provider value={value}>{children}</UploadContext.Provider>;
}

export function useUploads() {
  return useContext(UploadContext);
}

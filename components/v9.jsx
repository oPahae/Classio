import { useState } from 'react';
import { useToast } from './toast';
import { api } from '../lib/apiClient';
import { Pick } from './controls';
export function useSend(path, refresh) {
  const toast = useToast(),
    [busy, set] = useState(false);
  async function send(payload, msg, after) {
    if (busy) return;
    set(true);
    try {
      const r = await api(path, {
        method: 'POST',
        ...(payload instanceof FormData ? { form: payload } : { json: payload }),
      });
      if (after) after(r);
      if (refresh) await refresh();
      if (msg) toast.success(msg);
    } catch (e) {
      toast.error(e.message);
    } finally {
      set(false);
    }
  }
  return { send, busy };
}
export const choose = (rows, key = 'name') => rows.map((r) => ({ id: r.id, label: r[key] }));
export function Selection({ rows, selected, onChange, label }) {
  return (
    <div className="space-y-2">
      <strong>{label}</strong>
      <Pick items={rows} value={selected} clear={false} onChange={onChange} />
    </div>
  );
}
export function Tabs({ items, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((x, i) => (
        <button
          key={i}
          className={i === value ? 'action' : 'soft'}
          aria-pressed={i === value}
          onClick={() => onChange(i)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
export function Field9({ label, area, ...props }) {
  return (
    <label>
      {label}
      {area ? <textarea rows={4} {...props} /> : <input {...props} />}
    </label>
  );
}
export function Letters({ rows, open }) {
  return (
    <section className="panel space-y-3">
      <h2>Messages du centre</h2>
      {!rows.length && <p>Aucun message.</p>}
      {rows.map((r) => (
        <details
          className="item8"
          key={r.id}
          onToggle={(e) => {
            if (open && e.currentTarget.open && !r.opened) open(r.id);
          }}
        >
          <summary>
            <b>{r.subject}</b> · {r.sent.slice(0, 10)} · {r.opened ? 'Lu' : 'Non lu'}
          </summary>
          <p className="whitespace-pre-wrap mt-3">{r.body}</p>
        </details>
      ))}
    </section>
  );
}

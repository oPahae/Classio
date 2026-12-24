import { createPortal } from 'react-dom';
import { Avatar } from './ui';
export const people = ['teachers', 'students'];
export function Person({ row, name, caption, src, size = 'xs' }) {
  const n = row?.name || name || '—';
  return (
    <span className="inline-flex min-w-0 items-center gap-2 align-middle">
      <Avatar size={size} name={n} src={row?.avatar || src} />
      <span className="truncate">{caption || n}</span>
    </span>
  );
}
export function reference(d, k, id) {
  const row = d[k]?.find((x) => x.id === +id) || (k === 'students' && d.formerStudents?.find((x) => x.id === +id));
  return people.includes(k) && row ? <Person row={row} /> : label(d, k, id);
}
import { useState, useEffect, useRef, useId } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { title } from '../lib/model';
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' });
export const date = (s) =>
  s
    ? new Date(s.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '—';
export const label = (d, k, id) =>
  title(k, d[k]?.find((r) => r.id === +id) || (k === 'cohorts' && d.previousGroups?.find((g) => g.id === +id)), d);
export const roster = (d, id) => d.enrollments.filter((e) => e.cohortId === +id && e.state === 'Acceptée');
export const options = (d, k, rows = d[k]) =>
  (rows || []).map((r) => ({
    id: r.id,
    person: people.includes(k) ? r : null,
    label: title(k, r, d) + (k === 'students' ? ' · CL-' + String(r.id).padStart(5, '0') : ''),
  }));
export function Pick({ items, value, onChange, placeholder = 'Sélectionner', disabled, clear = true }) {
  const [open, toggle] = useState(false),
    [q, search] = useState(''),
    [cursor, move] = useState(0);
  const panel = useRef();
  const [pos, place] = useState(null);
  function locate() {
    const b = box.current?.getBoundingClientRect();
    if (!b) return;
    const width = Math.min(Math.max(260, b.width), window.innerWidth - 16);
    const below = window.innerHeight - b.bottom - 14,
      above = b.top - 14;
    const up = below < 285 && above > below;
    place({
      width,
      left: Math.max(8, Math.min(b.left, window.innerWidth - width - 8)),
      maxHeight: Math.max(100, up ? above : below),
      ...(up ? { bottom: window.innerHeight - b.top + 5 } : { top: b.bottom + 5 }),
    });
  }
  const display = (x) =>
    x?.person ? <Person src={x.person.avatar} name={x.label} row={x.person} caption={x.label} /> : x?.label;
  const box = useRef(),
    list = useRef(),
    uid = useId();
  const chosen = items.find((x) => String(x.id) === String(value));
  const norm = (s) =>
    String(s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const filtered = items.filter((x) => norm(x.label).includes(norm(q)));
  const choose = (x) => {
    onChange(x?.id || '');
    toggle(false);
    box.current?.querySelector('button')?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (!box.current?.contains(e.target) && !panel.current?.contains(e.target)) toggle(false);
    };
    document.addEventListener('pointerdown', close);
    function sync(e) {
      if (!panel.current?.contains(e.target)) locate();
    }
    window.addEventListener('resize', locate);
    document.addEventListener('scroll', sync, true);
    document.addEventListener('focusin', close);
    return () => {
      window.removeEventListener('resize', locate);
      document.removeEventListener('scroll', sync, true);
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('focusin', close);
    };
  }, [open]);
  useEffect(() => {
    list.current?.children[cursor]?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);
  return (
    <div
      className="relative min-w-0"
      ref={box}
      onKeyDown={(e) => {
        if (!open) return;
        if (e.key === 'Escape') {
          e.stopPropagation();
          e.preventDefault();
          toggle(false);
          box.current.querySelector('button')?.focus();
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (filtered[cursor]) choose(filtered[cursor]);
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          move(Math.max(0, Math.min(filtered.length - 1, cursor + (e.key === 'ArrowDown' ? 1 : -1))));
        }
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={uid}
        disabled={disabled}
        onClick={() => {
          locate();
          toggle(!open);
          search('');
          move(0);
        }}
        className="ctrl flex items-center justify-between gap-2 text-left disabled:bg-paper"
      >
        <span className="truncate">{display(chosen) || placeholder}</span>
        <ChevronDown size={15} />
      </button>
      {open &&
        pos &&
        !disabled &&
        createPortal(
          <div
            ref={panel}
            style={pos}
            className="pick-pop fixed z-[150] flex flex-col rounded-xl border bg-white p-2 text-forest-900 shadow-pop"
          >
            <div className="flex items-center gap-2 px-2">
              <Search size={15} />
              <input
                aria-label={'Rechercher · ' + placeholder}
                className="min-w-0 flex-1 py-2 outline-none"
                placeholder="Rechercher…"
                autoFocus
                value={q}
                onChange={(e) => {
                  search(e.target.value);
                  move(0);
                }}
              />
              <button type="button" aria-label="Fermer" onClick={() => toggle(false)}>
                <X size={16} />
              </button>
            </div>
            {clear && (
              <button type="button" className="p-2 text-xs text-ink-500" onClick={() => choose(null)}>
                Effacer la sélection
              </button>
            )}
            <div ref={list} id={uid} className="max-h-48 overflow-y-auto">
              {filtered.map((x, i) => (
                <button
                  type="button"
                  key={x.id}
                  onClick={() => choose(x)}
                  className={
                    'block w-full rounded-lg p-2 text-left text-sm hover:bg-forest-50 ' +
                    (cursor === i ? 'bg-pistachio-100' : '')
                  }
                >
                  {display(x)}
                </button>
              ))}
              {!filtered.length && <p className="p-2 text-sm">Aucun choix disponible</p>}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
export function Badge({ value }) {
  const theme = ['Absent', 'Abandonnée', 'Annulée', 'Refusée', 'Inactif'].includes(value)
    ? 'bg-red-50 text-red-800'
    : ['En retard', 'En attente', 'Brouillon'].includes(value)
      ? 'bg-amber-50 text-amber-900'
      : ['Programmée', 'Absence justifiée'].includes(value)
        ? 'bg-blue-50 text-blue-900'
        : 'bg-pistachio-100 text-forest-800';
  return (
    <span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ' + theme}>
      {value || 'Non renseigné'}
    </span>
  );
}
export function Slot({ value, set }) {
  const { times } = require('../lib/model');
  return (
    <select className="ctrl" value={value || ''} onChange={(e) => set(e.target.value)}>
      <option value="">Sans préférence</option>
      {value && !times.includes(value) && <option>{value}</option>}
      {times.map((t) => (
        <option key={t}>{t}</option>
      ))}
    </select>
  );
}

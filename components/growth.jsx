import { Pick } from './controls';
import { useToast } from './toast';
import { Copy } from 'lucide-react';
export function fields(v, set) {
  return (key, label, opts = {}) => {
    const change = (value) => set({ ...v, [key]: value, ...(key === 'courseId' ? { cohortId: '' } : {}) });
    const attrs = { value: v[key] ?? '', onChange: (e) => change(e.target.value) };
    if (opts.items)
      return (
        <div>
          <strong>{label}</strong>
          <Pick
            items={opts.items.map((r) => ({ id: r.id, label: r.label || r.name }))}
            value={attrs.value}
            onChange={change}
            placeholder={opts.placeholder}
            disabled={opts.disabled}
          />
        </div>
      );
    if (opts.check)
      return (
        <label className="choice8">
          <input
            type="checkbox"
            checked={!!v[key]}
            required={opts.required}
            disabled={opts.disabled}
            onChange={(e) => change(e.target.checked)}
          />
          {label}
        </label>
      );
    return (
      <label>
        {label}
        {Array.isArray(opts) ? (
          <select {...attrs}>
            {opts.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : opts.area ? (
          <textarea rows={4} {...attrs} required={opts.required} maxLength={opts.maxLength || 3000} />
        ) : (
          <input {...attrs} {...opts} />
        )}
      </label>
    );
  };
}
export function ContactInfo({ field }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {field('fullName', 'Nom complet *', { required: true, maxLength: 100 })}
        {field('email', 'Email', { type: 'email' })}
        {field('phone', 'Téléphone', { type: 'tel', placeholder: '06… ou +212…' })}
      </div>
      <p className="text-sm">Indiquez au moins un email ou un numéro de téléphone.</p>
      {field('needs', 'Besoins, objectifs et disponibilités', { area: true })}
    </>
  );
}
export function Metrics({ items }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {items.map(([label, n]) => (
        <div className="panel" key={label}>
          <span className="kicker">{label}</span>
          <strong className="block text-2xl text-emerald-900">{n}</strong>
        </div>
      ))}
    </div>
  );
}
export function Copier({ value, children }) {
  const toast = useToast();
  return (
    <button
      className="soft"
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          toast.success('Copié');
        } catch {
          toast.info('Sélectionnez le texte pour le copier.');
        }
      }}
    >
      <Copy size={15} />
      {children}
    </button>
  );
}

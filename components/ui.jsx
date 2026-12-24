import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Presentation,
  Star,
  X,
} from 'lucide-react';

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

export const inputClass =
  'w-full rounded-xl border border-forest-100 bg-white px-3.5 py-2.5 text-sm text-ink-800 placeholder:text-ink-400 focus:border-pistachio-500 focus:outline-none focus:ring-2 focus:ring-pistachio-200 disabled:bg-paper disabled:text-ink-500';

const buttonVariants = {
  primary: 'bg-pistachio-400 text-forest-900 hover:bg-pistachio-300 focus-visible:ring-pistachio-400',
  dark: 'bg-forest-800 text-white hover:bg-forest-700 focus-visible:ring-forest-600',
  secondary: 'border border-forest-100 bg-white text-ink-700 hover:bg-paper focus-visible:ring-forest-200',
  ghost: 'text-ink-600 hover:bg-forest-50 focus-visible:ring-forest-200',
  danger: 'bg-red-600 text-white hover:bg-red-500 focus-visible:ring-red-400',
  dangerSoft: 'border border-red-200 bg-white text-red-600 hover:bg-red-50 focus-visible:ring-red-300',
};

const buttonSizes = {
  sm: 'px-3 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2.5 text-sm gap-2',
  lg: 'px-5 py-3 text-sm gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  children,
  className,
  disabled,
  type = 'button',
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center rounded-xl font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

export function Field({ label, error, hint, children, htmlFor }) {
  return (
    <div>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink-700">
          {label}
        </label>
      )}
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-ink-500">{hint}</p>}
      {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

export function Spinner({ label = 'Chargement' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-500">
      <Loader2 className="h-5 w-5 animate-spin text-pistachio-500" />
      {label}
    </div>
  );
}

const avatarPalette = [
  'bg-pistachio-200 text-forest-800',
  'bg-forest-100 text-forest-800',
  'bg-pistachio-100 text-pistachio-700',
  'bg-forest-200 text-forest-900',
];

export function Avatar({ src, name = '', size = 'md', className }) {
  const sizes = {
    xs: 'h-7 w-7 text-xs',
    sm: 'h-9 w-9 text-sm',
    md: 'h-11 w-11 text-sm',
    lg: 'h-16 w-16 text-lg',
    xl: 'h-24 w-24 text-2xl',
  };
  const [broken, fail] = useState(null);
  const parts = String(name || '')
    .replace(/\s*\(vous\)$/, '')
    .trim()
    .split(/\s+/);
  const initials = (parts.length > 1 ? parts[0][0] + parts.at(-1)[0] : parts[0].slice(0, 2)).toUpperCase();
  const palette = avatarPalette[name.length % avatarPalette.length];
  if (src && src !== broken) {
    return (
      <img
        onError={() => fail(src)}
        src={src}
        alt=""
        className={cx('shrink-0 rounded-full object-cover', sizes[size], className)}
      />
    );
  }
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold',
        sizes[size],
        palette,
        className,
      )}
      aria-label={name}
    >
      {initials || '?'}
    </span>
  );
}

export function Stars({ value = 0, size = 'sm' }) {
  const dimension = size === 'lg' ? 'h-5 w-5' : size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} sur 5`}>
      {[1, 2, 3, 4, 5].map((index) => (
        <Star
          key={index}
          className={cx(
            dimension,
            index <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-forest-200',
          )}
        />
      ))}
    </span>
  );
}

export function StarInput({ value, onChange }) {
  const [hover, setHover] = useState(0);
  const active = hover || value;
  return (
    <div className="inline-flex items-center gap-1" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((index) => (
        <button
          key={index}
          type="button"
          onMouseEnter={() => setHover(index)}
          onClick={() => onChange(index)}
          className="rounded p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-pistachio-400"
          aria-label={`${index} étoile${index > 1 ? 's' : ''}`}
        >
          <Star
            className={cx(
              'h-8 w-8 transition',
              index <= active ? 'fill-amber-400 text-amber-400' : 'text-forest-200',
            )}
          />
        </button>
      ))}
    </div>
  );
}

export function Badge({ children, tone = 'green', className }) {
  const tones = {
    green: 'bg-pistachio-100 text-pistachio-700',
    dark: 'bg-forest-800 text-white',
    gray: 'bg-forest-50 text-ink-600',
    red: 'bg-red-50 text-red-600',
    amber: 'bg-amber-50 text-amber-700',
  };
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Card({ children, className, ...rest }) {
  return (
    <div className={cx('rounded-2xl border border-forest-100 bg-white shadow-card', className)} {...rest}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-forest-900">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-ink-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-forest-200 bg-white/60 px-6 py-14 text-center">
      {Icon && (
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-pistachio-100 text-pistachio-700">
          <Icon className="h-7 w-7" />
        </span>
      )}
      <h3 className="text-base font-semibold text-forest-900">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

import { useRef as useModalRef } from 'react';
export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  const modalRef = useModalRef(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  function dismiss() {
    const node = modalRef.current;
    if (!node || !node.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose();
    if (node.dataset.closing) return;
    node.dataset.closing = '1';
    node.lastElementChild?.animate([{ transform: 'none' }, { transform: 'translateY(18px) scale(.94)' }], {
      duration: 155,
      easing: 'ease-in',
    });
    const motion = node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 155, easing: 'ease-in' });
    motion.onfinish = () => {
      delete node.dataset.closing;
      if (node.isConnected) onClose();
    };
  }
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        const a = document.querySelectorAll('[data-classio-modal]');
        if (a[a.length - 1] === modalRef.current) {
          event.preventDefault();
          dismiss();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open || !mounted) return null;
  const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-3xl', xl: 'max-w-5xl' };
  return createPortal(
    <div
      data-classio-modal
      ref={modalRef}
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute inset-0 bg-forest-950/50" onClick={dismiss} />
      <div
        className={cx(
          'relative flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-pop sm:rounded-3xl',
          widths[size],
        )}
      >
        <div className="flex items-center justify-between border-b border-forest-100 px-5 py-4">
          <h2 className="text-base font-semibold text-forest-900">{title}</h2>
          <button
            type="button"
            onClick={dismiss}
            className="rounded-lg p-1.5 text-ink-500 hover:bg-forest-50"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-forest-100 px-5 py-4">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirmer',
  loading = false,
  danger = true,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-600">{message}</p>
    </Modal>
  );
}

export function Pagination({ page, total, pageSize, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const numbers = [];
  for (let index = 1; index <= pages; index += 1) {
    if (index === 1 || index === pages || Math.abs(index - page) <= 1) numbers.push(index);
    else if (numbers[numbers.length - 1] !== '...') numbers.push('...');
  }
  return (
    <nav className="mt-8 flex items-center justify-center gap-1" aria-label="Pagination">
      <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)} icon={ChevronLeft}>
        Précédent
      </Button>
      {numbers.map((number, index) =>
        number === '...' ? (
          <span key={`gap-${index}`} className="px-2 text-ink-400">
            ...
          </span>
        ) : (
          <button
            key={number}
            type="button"
            onClick={() => onChange(number)}
            className={cx(
              'h-9 min-w-[2.25rem] rounded-lg px-2 text-sm font-semibold transition',
              number === page ? 'bg-forest-800 text-white' : 'text-ink-600 hover:bg-forest-50',
            )}
          >
            {number}
          </button>
        ),
      )}
      <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Suivant
        <ChevronRight className="h-4 w-4" />
      </Button>
    </nav>
  );
}

export function StatCard({ icon: Icon, label, value, hint, tone = 'green' }) {
  const tones = {
    green: 'bg-pistachio-100 text-pistachio-700',
    dark: 'bg-forest-800 text-pistachio-300',
    amber: 'bg-amber-50 text-amber-600',
  };
  return (
    <Card className="metric-card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-ink-500">{label}</p>
          <p className="mt-1.5 text-3xl font-bold tracking-tight text-forest-900">{value}</p>
          {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
        </div>
        <span className={cx('flex h-11 w-11 items-center justify-center rounded-xl', tones[tone])}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </Card>
  );
}

export function FileTypeIcon({ extension, className = 'h-5 w-5' }) {
  const ext = String(extension || '').toLowerCase();
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext))
    return <FileImage className={cx(className, 'text-sky-600')} />;
  if (ext === 'pdf') return <FileText className={cx(className, 'text-red-500')} />;
  if (ext === 'docx') return <FileText className={cx(className, 'text-blue-600')} />;
  if (ext === 'xlsx') return <FileSpreadsheet className={cx(className, 'text-pistachio-600')} />;
  if (ext === 'pptx') return <Presentation className={cx(className, 'text-orange-500')} />;
  if (ext === 'txt') return <FileText className={cx(className, 'text-ink-500')} />;
  return <File className={cx(className, 'text-ink-500')} />;
}

export function extensionOfName(name) {
  const dot = String(name || '').lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export const allowedExtensions = ['pdf', 'docx', 'pptx', 'xlsx', 'txt', 'jpg', 'jpeg', 'png', 'gif', 'webp'];
export const acceptAttribute = allowedExtensions.map((item) => `.${item}`).join(',');

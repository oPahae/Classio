import { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Loader2, RefreshCw, UploadCloud, X } from 'lucide-react';
import { useUploads } from '../lib/uploadManager';
import { formatSize } from '../lib/format';
import { cx } from './ui';

export default function UploadTray() {
  const { items, active, cancel, retry, dismiss, clearFinished } = useUploads();
  const [collapsed, setCollapsed] = useState(false);
  const visible = items.filter((item) => item.status !== 'canceled');
  if (!visible.length) return null;
  const running = visible.filter((item) => item.status === 'queued' || item.status === 'uploading').length;
  const failed = visible.filter((item) => item.status === 'error').length;
  const title = running ? `Envoi en cours (${running})` : failed ? `${failed} envoi(s) en échec` : 'Envois terminés';

  return (
    <div className="fixed inset-x-3 top-[4.75rem] z-[35] sm:inset-x-auto sm:right-4 sm:w-96">
      <div className="overflow-hidden rounded-2xl border border-forest-100 bg-white shadow-pop">
        <div className="flex items-center gap-2 bg-forest-900 px-4 py-3 text-white">
          {active ? <Loader2 className="h-4 w-4 animate-spin text-pistachio-300" /> : <UploadCloud className="h-4 w-4 text-pistachio-300" />}
          <span className="flex-1 text-sm font-semibold">{title}</span>
          <button type="button" onClick={() => setCollapsed((value) => !value)} className="rounded-lg p-1 hover:bg-forest-800" aria-label={collapsed ? 'Déplier' : 'Réduire'}>
            {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {!active && (
            <button type="button" onClick={clearFinished} className="rounded-lg p-1 hover:bg-forest-800" aria-label="Fermer">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {!collapsed && (
          <ul className="max-h-72 divide-y divide-forest-50 overflow-y-auto">
            {visible.map((item) => {
              const percent = Math.round(item.progress * 100);
              return (
                <li key={item.id} className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-forest-900">{item.label}</p>
                      <p className={cx('text-xs', item.status === 'error' ? 'text-red-600' : 'text-ink-500')}>
                        {item.status === 'queued' && 'En attente'}
                        {item.status === 'uploading' && `${percent} % - ${formatSize(item.size * item.progress)} sur ${formatSize(item.size)}`}
                        {item.status === 'done' && `Terminé - ${formatSize(item.size)}`}
                        {item.status === 'error' && item.error}
                      </p>
                    </div>
                    {item.status === 'done' && <CheckCircle2 className="h-5 w-5 shrink-0 text-pistachio-600" />}
                    {item.status === 'error' && <AlertCircle className="h-5 w-5 shrink-0 text-red-500" />}
                    {item.status === 'error' && (
                      <button type="button" onClick={() => retry(item.id)} className="rounded-lg p-1.5 text-ink-600 hover:bg-forest-50" aria-label="Relancer l'envoi" title="Relancer">
                        <RefreshCw className="h-4 w-4" />
                      </button>
                    )}
                    {(item.status === 'queued' || item.status === 'uploading') && (
                      <button type="button" onClick={() => cancel(item.id)} className="rounded-lg p-1.5 text-ink-600 hover:bg-forest-50" aria-label="Annuler l'envoi" title="Annuler">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    {(item.status === 'error' || item.status === 'done') && (
                      <button type="button" onClick={() => dismiss(item.id)} className="rounded-lg p-1.5 text-ink-400 hover:bg-forest-50" aria-label="Retirer de la liste">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {(item.status === 'uploading' || item.status === 'queued') && (
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-forest-50" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                      <div className="h-full rounded-full bg-pistachio-400 transition-all" style={{ width: `${percent}%` }} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

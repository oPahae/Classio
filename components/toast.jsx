import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

const styles = {
  success: { icon: CheckCircle2, box: 'border-pistachio-300 bg-white', tint: 'text-pistachio-600' },
  error: { icon: AlertCircle, box: 'border-red-200 bg-white', tint: 'text-red-600' },
  info: { icon: Info, box: 'border-forest-100 bg-white', tint: 'text-forest-600' },
};

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);

  const remove = useCallback((id) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (type, message, action) => {
      const id = `${Date.now()}-${Math.random()}`;
      setItems((current) => [...current.slice(-3), { id, type, message, action }]);
      setTimeout(() => remove(id), 5000);
    },
    [remove],
  );

  const api = useMemo(
    () => ({
      success: (message) => push('success', message),
      error: (message) => push('error', message),
      info: (message, action) => push('info', message, action),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[100] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:top-4 sm:bottom-auto sm:items-end">
        {items.map((item) => {
          const style = styles[item.type];
          const Icon = style.icon;
          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border p-3.5 shadow-pop ${style.box}`}
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.tint}`} />
              {item.action ? (
                <button
                  type="button"
                  className="text-left flex-1 text-sm text-ink-800 hover:underline"
                  onClick={() => {
                    remove(item.id);
                    item.action();
                  }}
                >
                  {item.message}
                  <span className="block mt-1 font-bold text-emerald-700">Ouvrir →</span>
                </button>
              ) : (
                <p className="flex-1 text-sm text-ink-800">{item.message}</p>
              )}
              <button
                type="button"
                onClick={() => remove(item.id)}
                className="text-ink-400 hover:text-ink-700"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

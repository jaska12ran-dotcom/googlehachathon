import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ToastContext = createContext(null);
let seq = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (message, type = 'info', ttl = 4500) => {
      if (!message) return null;
      const id = ++seq;
      setToasts((list) => [...list, { id, message: String(message), type }]);
      if (ttl > 0) setTimeout(() => dismiss(id), ttl);
      return id;
    },
    [dismiss]
  );

  const api = useMemo(
    () => ({
      push,
      dismiss,
      success: (m, t) => push(m, 'success', t),
      error: (m, t) => push(m, 'error', t || 6000),
      info: (m, t) => push(m, 'info', t),
      warning: (m, t) => push(m, 'warning', t),
      /** Extract a readable message from an ApiError or unknown throw. */
      fromError: (err, fallback = 'Something went wrong') => {
        if (!err) return fallback;
        if (err.details && Array.isArray(err.details)) {
          const parts = err.details.map((d) => `${d.field ? d.field + ': ' : ''}${d.message}`);
          return parts.join('; ') || err.message || fallback;
        }
        return err.message || fallback;
      },
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.type}`}>
            <span className="toast__icon" aria-hidden="true">
              {t.type === 'success' ? '✓' : t.type === 'error' ? '!' : t.type === 'warning' ? '⚠' : 'i'}
            </span>
            <span className="toast__msg">{t.message}</span>
            <button
              type="button"
              className="toast__close"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

export default ToastContext;

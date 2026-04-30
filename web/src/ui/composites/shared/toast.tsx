import { useCallback, useState, ReactNode } from 'react';
import { Icon, type IconName } from '@/ui/atoms';
import clsx from 'clsx';
import {
  ToastContext,
  ToastContextValue,
  ToastType,
  ToastAction,
  useToast,
} from '@/core/toast/toast-context';

export { useToast };

interface Toast {
  id: number;
  type: ToastType;
  message: string;
  action?: ToastAction;
}

let nextId = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((type: ToastType, message: string, action?: ToastAction) => {
    const id = ++nextId;
    setToasts((prev) => [...prev, { id, type, message, action }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, action ? 6000 : 4000);
  }, []);

  const remove = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const value: ToastContextValue = {
    toast: addToast,
    success: (m, a) => addToast('success', m, a),
    error: (m, a) => addToast('error', m, a),
    warning: (m, a) => addToast('warning', m, a),
    info: (m, a) => addToast('info', m, a),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={() => remove(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

const icons: Record<ToastType, IconName> = {
  success: 'CheckCircle2',
  error: 'XCircle',
  warning: 'AlertTriangle',
  info: 'Info',
};

const tones: Record<ToastType, string> = {
  success: 'border-green-500/30 bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  error: 'border-red-500/30 bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  warning: 'border-amber-500/30 bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  info: 'border-blue-500/30 bg-blue-50 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
};

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const iconName = icons[toast.type];
  return (
    <div
      className={clsx(
        'flex items-center gap-3 rounded-lg border px-4 py-3 shadow-lg transition-all animate-in slide-in-from-right',
        'min-w-[300px] max-w-[420px]',
        tones[toast.type],
      )}
      role="alert"
    >
      <Icon name={iconName} size={18} className="shrink-0" />
      <span className="flex-1 text-sm font-medium">{toast.message}</span>
      {toast.action && (
        <button
          onClick={() => { toast.action!.onClick(); onDismiss(); }}
          className="shrink-0 rounded bg-white/20 px-2 py-0.5 text-xs font-semibold hover:bg-white/30 dark:bg-black/20 dark:hover:bg-black/30"
        >
          {toast.action.label}
        </button>
      )}
      <button onClick={onDismiss} className="shrink-0 rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/5" aria-label="Dismiss">
        <Icon name="X" size={14} />
      </button>
    </div>
  );
}

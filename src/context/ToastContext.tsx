import React, { createContext, useContext, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, CheckCircle2, AlertTriangle, AlertCircle, Info, Sparkles } from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'danger' | 'ai';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;          // What changed?
  description: string;    // Why does it matter?
  whatNext?: string;      // What should I do?
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

export interface ShowToastOptions {
  title?: string;
  message?: string;
  description?: string;
  type?: 'info' | 'success' | 'warning' | 'danger' | 'error' | 'ai';
  variant?: ToastVariant;
  whatNext?: string;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

interface ToastContextType {
  toast: (options: Omit<ToastItem, 'id'>) => void;
  showToast: (options: ShowToastOptions | string) => void;
  toasts: ToastItem[];
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((options: Omit<ToastItem, 'id'>) => {
    const id = Math.random().toString(36).substring(2, 9);
    const newToast: ToastItem = { ...options, id };
    
    setToasts((prev) => [...prev, newToast]);

    if (options.duration !== 0) {
      const delay = options.duration || 6000; // 6s default due to higher information content
      setTimeout(() => {
        removeToast(id);
      }, delay);
    }
  }, [removeToast]);

  const showToast = useCallback((options: ShowToastOptions | string) => {
    if (typeof options === 'string') {
      toast({
        variant: 'info',
        title: options,
        description: ''
      });
      return;
    }

    const variant: ToastVariant =
      options.variant ||
      (options.type === 'error' ? 'danger' : options.type as ToastVariant) ||
      'info';

    toast({
      variant,
      title: options.title || '',
      description: options.description || options.message || '',
      whatNext: options.whatNext,
      actionLabel: options.actionLabel,
      onAction: options.onAction,
      duration: options.duration
    });
  }, [toast]);

  return (
    <ToastContext.Provider value={{ toast, showToast, toasts, removeToast }}>
      {children}
      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  removeToast: (id: string) => void;
}

function ToastContainer({ toasts, removeToast }: ToastContainerProps) {
  return (
    <div className="fixed top-3 right-3 sm:top-5 sm:right-5 z-[80] flex flex-col gap-3 w-[min(28rem,calc(100vw-1.5rem))] pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => (
          <ToastCard key={t.id} item={t} onClose={() => removeToast(t.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastCard({ item, onClose }: { item: ToastItem; onClose: () => void; key?: string }) {
  const icons = {
    info: <Info className="w-4 h-4 text-sky-400 shrink-0" />,
    success: <CheckCircle2 className="w-4 h-4 text-positive shrink-0" />,
    warning: <AlertTriangle className="w-4 h-4 text-warning shrink-0" />,
    danger: <AlertCircle className="w-4 h-4 text-negative shrink-0" />,
    ai: <Sparkles className="w-4 h-4 text-indigo-400 shrink-0 animate-pulse" />
  };

  const accents = {
    info: 'border-l-sky-500',
    success: 'border-l-emerald-500',
    warning: 'border-l-amber-500',
    danger: 'border-l-rose-500',
    ai: 'border-l-violet-500'
  };
  const iconBackgrounds = {
    info: 'bg-sky-500/10',
    success: 'bg-emerald-500/10',
    warning: 'bg-amber-500/10',
    danger: 'bg-rose-500/10',
    ai: 'bg-violet-500/10'
  };

  return (
    <motion.div
      layout
      role={item.variant === 'danger' || item.variant === 'warning' ? 'alert' : 'status'}
      aria-live={item.variant === 'danger' || item.variant === 'warning' ? 'assertive' : 'polite'}
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.98, transition: { duration: 0.16 } }}
      className={`pointer-events-auto w-full border border-border-default border-l-[3px] ${accents[item.variant]} rounded-xl bg-bg-raised/95 text-text-primary shadow-2xl backdrop-blur-xl flex items-start gap-3 p-4 transition-colors`}
    >
      <div className={`mt-0.5 h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${iconBackgrounds[item.variant]}`}>
        {icons[item.variant]}
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h4 className="font-sans text-sm font-semibold tracking-tight text-text-primary">{item.title || 'Update'}</h4>
            {item.description ? <p className="font-sans text-xs text-text-secondary leading-relaxed">{item.description}</p> : null}
          </div>
          <button onClick={onClose} aria-label="Dismiss alert" className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-text-tertiary hover:text-text-primary hover:bg-bg-subtle transition-colors shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
        {item.whatNext && (
          <div className="rounded-lg bg-bg-subtle border border-border-dim p-2.5 text-xs text-text-secondary leading-relaxed">
            <span className="font-semibold text-text-primary block mb-1">Next step</span>{item.whatNext}
          </div>
        )}
        {item.actionLabel && item.onAction && (
          <button
            onClick={() => { item.onAction?.(); onClose(); }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-text-primary transition-colors"
          >
            {item.actionLabel}<span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </motion.div>
  );
}

'use client';

import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

interface ToastItem {
  id: string;
  message: string;
  type?: 'success' | 'error' | 'info';
}

interface ToastContextType {
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);
const ICONS = { success: CheckCircle2, error: AlertTriangle, info: Info } as const;

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    // Repeating the same message replaces it instead of stacking duplicates.
    setToasts((prev) => [...prev.filter((t) => t.message !== message), { id, message, type }].slice(-3));
    // Errors stay longer: they usually ask the reader to do something.
    setTimeout(() => removeToast(id), type === 'error' ? 7000 : 4500);
  }, [removeToast]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="ui-toasts" dir="rtl" aria-live="polite" aria-relevant="additions">
        {toasts.map((toast) => {
          const Icon = ICONS[toast.type ?? 'success'];
          return (
            <div key={toast.id} role={toast.type === 'error' ? 'alert' : 'status'} className={`ui-toast is-${toast.type ?? 'success'}`}>
              <Icon aria-hidden size={18} />
              <p>{toast.message}</p>
              <button type="button" onClick={() => removeToast(toast.id)} aria-label="إغلاق التنبيه"><X aria-hidden size={15} /></button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      showToast: (msg: string) => console.log(msg),
    };
  }
  return context;
};

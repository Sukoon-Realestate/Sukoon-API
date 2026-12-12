'use client';
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type React from 'react';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose?: () => void;
  onCancel?: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message?: string;
  description?: string;
  confirmText?: string;
  confirmLabel?: string;
  cancelText?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'success' | 'warning' | 'info' | string;
  confirmVariant?: 'danger' | 'success' | 'warning' | 'info' | string;
  children?: React.ReactNode;
}

const OpenConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen, onClose, onCancel, onConfirm, title, message, description,
  confirmText, confirmLabel, cancelText, cancelLabel, variant, confirmVariant, children,
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState(false);
  const close = onClose || onCancel || (() => {});
  const tone = variant || confirmVariant || 'danger';
  const Icon = tone === 'success' || tone === 'primary' ? CheckCircle2 : tone === 'info' ? Info : AlertTriangle;
  const iconTone = tone === 'danger' ? 'is-danger' : tone === 'warning' ? 'is-warning' : '';
  // Design-map: destructive commands use the error ink; every other decision uses the pine primary.
  const confirmClass = tone === 'danger' ? 'ui-btn ui-btn-danger-solid' : 'ui-btn ui-btn-primary';

  useEffect(() => {
    if (isOpen && !dialog.current?.open) dialog.current?.showModal();
    if (!isOpen && dialog.current?.open) dialog.current?.close();
  }, [isOpen]);

  async function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(false);
    try { await onConfirm(); close(); } catch { setError(true); } finally { inFlight.current = false; setPending(false); }
  }

  return <dialog ref={dialog} dir="rtl" className="ui-dialog" aria-label={title} onCancel={(event) => { if (inFlight.current) event.preventDefault(); else close(); }}>
    <div className="ui-dialog-head">
      <div><span className={`ui-dialog-icon ${iconTone}`}><Icon size={21} aria-hidden /></span><h2>{title}</h2></div>
      <button type="button" className="ui-btn ui-btn-ghost ui-btn-icon" disabled={pending} onClick={close} aria-label="إغلاق"><X size={18} aria-hidden /></button>
    </div>
    <div className="ui-dialog-body">
      <p>{message || description || ''}</p>
      {children && <div>{children}</div>}
      {error && <p role="alert" className="ui-notice is-error">لم تتأكد نتيجة الإجراء. راجع الحالة الحالية قبل إعادة الإرسال.</p>}
    </div>
    <div className="ui-dialog-foot">
      <button type="button" disabled={pending} onClick={() => void confirm()} className={confirmClass}>{pending ? 'جاري التنفيذ…' : confirmText || confirmLabel || 'تأكيد الإجراء'}</button>
      <button type="button" disabled={pending} className="ui-btn" onClick={close}>{cancelText || cancelLabel || 'إلغاء'}</button>
    </div>
  </dialog>;
};

export function ConfirmModal(props: ConfirmModalProps) {
  return props.isOpen ? <OpenConfirmModal {...props} /> : null;
}

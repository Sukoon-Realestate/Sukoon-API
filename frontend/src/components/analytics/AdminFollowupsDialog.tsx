'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ClipboardCheck, Headphones, IdCard, ListChecks, RefreshCw, UserRoundMinus, X } from 'lucide-react';
import { fetchAdminFollowups, type AdminFollowups } from '../../lib/api/followups';

const ICONS: Record<string, typeof ListChecks> = {
  '/admin/kyc': IdCard, '/admin/properties/review': ClipboardCheck, '/admin/support': Headphones, '/admin/account-closure': UserRoundMinus,
};

export function AdminFollowupsDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; data: AdminFollowups | null; error: string } | null>(null);
  const current = result?.attempt === attempt ? result : null;
  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void fetchAdminFollowups(controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ attempt, data, error: '' });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ attempt, data: null, error: 'تعذر تحميل المتابعات. تحقق من الاتصال وصلاحية الحساب ثم أعد المحاولة.' });
    });
    return () => controller.abort();
  }, [attempt]);
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby="admin-followups-title" dir="rtl" className="ui-dialog"
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="ui-dialog-head">
      <div><span className="ui-dialog-icon"><ListChecks aria-hidden size={21} /></span><h2 id="admin-followups-title">متابعات الإدارة</h2></div>
      <button type="button" className="ui-btn ui-btn-ghost ui-btn-icon" onClick={onClose} aria-label="إغلاق المتابعات"><X aria-hidden size={18} /></button>
    </div>
    <div className="ui-dialog-body">
      <p>أعداد المهام الحالية ضمن صلاحياتك. فتح القائمة لا يحسم مهمة ولا يسندها إليك.</p>
      {!current && <div className="ui-loading" role="status"><RefreshCw aria-hidden size={16} className="ui-spin" />جارٍ تحميل المتابعات…</div>}
      {current?.error && <p role="alert" className="ui-notice is-error">{current.error}</p>}
      {current?.data && (current.data.results.length === 0
        ? <p className="ui-notice is-neutral">لا توجد قوائم متابعة متاحة لهذا الدور.</p>
        : <ul className="ui-panel ui-list" style={{ color: 'var(--text)' }}>
          {current.data.results.map(row => {
            const Icon = ICONS[row.href] ?? ListChecks;
            return <li key={row.id} style={{ padding: 0 }}>
              <a href={row.href} style={{ display: 'flex', alignItems: 'center', gap: '.8rem', padding: '.8rem 1rem', width: '100%', color: 'inherit', textDecoration: 'none' }}>
                <span className={`ui-list-icon ${row.count > 0 ? '' : 'is-neutral'}`}><Icon aria-hidden size={17} /></span>
                <span className="ui-list-main"><span className="ui-list-title">{row.title}</span></span>
                <span className={`ui-badge ${row.count > 0 ? 'is-solid' : 'is-neutral'}`}>{row.count.toLocaleString('ar-EG-u-nu-latn')}</span>
                <ChevronLeft aria-hidden size={16} style={{ color: 'var(--muted)' }} />
              </a>
            </li>;
          })}
        </ul>)}
      {current?.data && <p style={{ fontSize: 12 }}>وقت القياس: {new Date(current.data.measured_at).toLocaleString('ar-EG-u-nu-latn')} · قد تتداخل تذاكر التصعيد مع التذاكر المسندة، لذلك لا تُجمع هذه الأعداد.</p>}
    </div>
    <div className="ui-dialog-foot">
      <button type="button" className="ui-btn" disabled={!current} onClick={() => setAttempt(value => value + 1)}><RefreshCw aria-hidden size={15} />{current?.error ? 'إعادة المحاولة' : 'تحديث المتابعات'}</button>
      <button type="button" className="ui-btn ui-btn-primary" onClick={onClose}>إغلاق</button>
    </div>
  </dialog>;
}

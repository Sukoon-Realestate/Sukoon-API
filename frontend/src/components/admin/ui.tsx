'use client';

/*
 * Small presentational kit for the admin workspace. Everything renders the ui-* classes
 * defined in landing/src/app/(admin)/admin.css, which follow sokoun/design-map.html.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, ArrowUpLeft, CheckCircle2, Info, Search, X, type LucideIcon } from 'lucide-react';
import Link from '@/components/ui/AdminLink';

export type Tone = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'accent';

const TONES: Record<Exclude<Tone, 'accent'>, string[]> = {
  success: ['نشط', 'موثق', 'موثّق', 'مقبول', 'معتمد', 'مكتمل', 'محلول', 'مدفوع', 'ناجح', 'منشور', 'مرسل', 'تعمل', 'سليم', 'متاح', 'مفعل', 'مفعّل',
    'approved', 'verified', 'active', 'resolved', 'completed', 'succeeded', 'success', 'paid', 'published', 'sent', 'healthy', 'ok', 'operational', 'enabled', 'accepted', 'settled'],
  warning: ['قيد المراجعة', 'انتظار المراجعة', 'بانتظار المراجعة', 'قيد المعالجة', 'معلق', 'مُعلّق', 'موقوف', 'موقوف مؤقتاً', 'تعديل', 'طلب تعديل', 'يحتاج تعديلًا', 'متوسط', 'مجدول', 'قيد التنفيذ', 'جزئي',
    'pending', 'under_review', 'in_progress', 'processing', 'suspended', 'needs_revision', 'awaiting_dates', 'scheduled', 'degraded', 'medium', 'partial', 'awaiting', 'queued', 'review'],
  error: ['مرفوض', 'محظور', 'فشل', 'فاشل', 'عالي', 'خطأ', 'متوقف', 'حرج', 'مرتجع', 'مسترد',
    'rejected', 'banned', 'blocked', 'failed', 'failure', 'error', 'down', 'critical', 'high', 'urgent', 'refunded', 'reversed', 'unhealthy'],
  info: ['مفتوح', 'جديد', 'open', 'new', 'info', 'submitted', 'مُقدّم'],
  neutral: ['مغلق', 'مسودة', 'ملغي', 'ملغى', 'منخفض', 'مخفي', 'غير متاح', 'غير محدد', 'closed', 'draft', 'cancelled', 'canceled', 'low', 'hidden', 'unknown', 'unavailable', 'archived', 'expired', 'disabled'],
};

/** Map a status word (Arabic display text or API code) to a design-map status tone. */
export function toneOf(value: string | null | undefined): Tone {
  const key = String(value ?? '').trim().toLowerCase().replace(/[✓✗⏱↻]/g, '').trim();
  if (!key) return 'neutral';
  for (const [tone, words] of Object.entries(TONES) as Array<[Tone, string[]]>) {
    if (words.includes(key)) return tone;
  }
  for (const [tone, words] of Object.entries(TONES) as Array<[Tone, string[]]>) {
    if (words.some(word => word.length > 3 && key.includes(word))) return tone;
  }
  return 'neutral';
}

export const ROLE_LABELS: Record<string, string> = {
  system_owner: 'مالك النظام', main_admin: 'مدير رئيسي', kyc_reviewer: 'مراجع التوثيق', property_reviewer: 'مراجع العقارات',
  support: 'فريق الدعم', support_supervisor: 'مشرف الدعم', financial_approver: 'معتمد مالي', psp_reconciliation: 'تسوية المدفوعات',
  payout_operator: 'مشغّل التحويلات', refund_operator: 'مشغّل الاسترداد', dispute_resolver: 'تسوية النزاعات',
  account_closure_reviewer: 'مراجع إغلاق الحسابات', security_recovery_reviewer: 'مراجع الاستعادة الأمنية', staff: 'موظف',
};
export const roleLabel = (role?: string | null) => (role && ROLE_LABELS[role]) || role || '—';

export function initial(name?: string | null) {
  const value = String(name ?? '').trim();
  return value ? Array.from(value)[0].toUpperCase() : 'س';
}

const dateTime = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });
const dateOnly = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { dateStyle: 'medium' });
const relative = new Intl.RelativeTimeFormat('ar-EG-u-nu-latn', { numeric: 'auto' });

/** Format an ISO timestamp; free text the API already formatted is returned unchanged. */
export function formatDateTime(value?: string | null, withTime = true) {
  if (!value) return '—';
  const time = Date.parse(value);
  if (!Number.isFinite(time) || !/\d{4}-\d{2}-\d{2}/.test(value)) return value;
  return (withTime ? dateTime : dateOnly).format(time);
}

export function relativeTime(value?: string | null, now = Date.now()) {
  const time = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) return value || '—';
  const seconds = Math.round((time - now) / 1000);
  const steps: Array<[Intl.RelativeTimeFormatUnit, number]> = [['second', 60], ['minute', 60], ['hour', 24], ['day', 30], ['month', 12], ['year', Infinity]];
  let amount = seconds;
  for (const [unit, size] of steps) {
    if (Math.abs(amount) < size) return relative.format(Math.round(amount), unit);
    amount /= size;
  }
  return formatDateTime(value);
}

export function formatNumber(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('ar-EG-u-nu-latn') : '—';
}

/** The API reports durations as "4.2h"; show the Arabic unit instead of a Latin suffix. */
export function durationLabel(value?: string | null): string | undefined {
  if (!value) return undefined;
  const hours = /^(\d+(?:\.\d+)?)\s*h$/i.exec(value.trim());
  return hours ? `${hours[1]} ساعة` : value;
}

/** Arabic counted noun: 1 → واحدة/واحد form, 2 → dual, 3–10 → plural, otherwise singular accusative. */
export function countLabel(value: number, forms: { one: string; two: string; few: string; many: string }) {
  if (value === 1) return forms.one;
  if (value === 2) return forms.two;
  const n = formatNumber(value);
  return value % 100 >= 3 && value % 100 <= 10 ? `${n} ${forms.few}` : `${n} ${forms.many}`;
}

/** Value that settles after the user stops typing, so search does not query on every key. */
export function useDebouncedValue<T>(value: T, delay = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

export function Badge({ tone = 'accent', dot = false, icon: Icon, children, className = '' }: {
  tone?: Tone; dot?: boolean; icon?: LucideIcon; children: ReactNode; className?: string;
}) {
  return <span className={`ui-badge ${tone === 'accent' ? '' : `is-${tone}`} ${dot ? 'is-dot' : ''} ${className}`}>{Icon && <Icon aria-hidden />}{children}</span>;
}

/** A status label whose colour follows its meaning; the text always carries the meaning too. */
export function StatusPill({ value, label, tone }: { value?: string | null; label?: ReactNode; tone?: Tone }) {
  return <Badge tone={tone ?? toneOf(value)} dot>{label ?? (value || 'غير محدد')}</Badge>;
}

export function Panel({ title, description, icon: Icon, actions, children, divided = false, clip = false, footer, className = '', bodyClassName = '', as: Tag = 'section', ...rest }: {
  title?: ReactNode; description?: ReactNode; icon?: LucideIcon; actions?: ReactNode; children?: ReactNode; divided?: boolean; clip?: boolean;
  footer?: ReactNode; className?: string; bodyClassName?: string; as?: 'section' | 'article' | 'div' | 'aside'; 'aria-label'?: string; 'aria-busy'?: boolean; id?: string;
}) {
  return <Tag className={`ui-panel ${clip ? 'is-clip' : ''} ${className}`} {...rest}>
    {(title || actions) && <div className={`ui-panel-head ${divided ? 'is-divided' : ''}`}>
      <div>{title && <h2 className="ui-panel-title">{Icon && <Icon aria-hidden size={18} />}{title}</h2>}{description && <p className="ui-panel-desc">{description}</p>}</div>
      {actions && <div className="ui-actions">{actions}</div>}
    </div>}
    {children !== undefined && children !== null && children !== false && (bodyClassName === 'none' ? children : <div className={`ui-panel-body ${bodyClassName}`}>{children}</div>)}
    {footer && <div className="ui-panel-foot">{footer}</div>}
  </Tag>;
}

export function Stats({ children, label }: { children: ReactNode; label?: string }) {
  return <section className="ui-stats" aria-label={label}>{children}</section>;
}

export function Stat({ label, value, hint, href, icon: Icon, tone, delta }: {
  label: ReactNode; value: ReactNode; hint?: ReactNode; href?: string; icon?: LucideIcon; tone?: Tone;
  delta?: { text: string; direction: 'up' | 'down' | 'flat' };
}) {
  const unavailable = value === null || value === undefined || value === '' || value === 'غير متاح';
  const body = <>
    <span className="ui-stat-label">{Icon && <Icon aria-hidden size={15} />}{label}</span>
    <strong className={`ui-stat-value ${unavailable ? 'is-muted' : tone && tone !== 'neutral' ? `ui-tone-${tone}` : ''}`}>{unavailable ? 'غير متاح' : value}</strong>
    {(hint || delta) && <span className="ui-stat-hint">{delta && <span className={`ui-delta ${delta.direction === 'up' ? 'is-up' : delta.direction === 'down' ? 'is-down' : ''}`}>{delta.text}</span>}{hint}</span>}
    {href && <ArrowUpLeft aria-hidden size={16} className="ui-stat-go" />}
  </>;
  return href ? <Link href={href} className="ui-stat">{body}</Link> : <div className="ui-stat">{body}</div>;
}

const NOTICE_ICONS: Record<string, LucideIcon> = { error: AlertTriangle, warning: AlertTriangle, success: CheckCircle2, info: Info, accent: Info, neutral: Info };

export function Notice({ tone = 'info', title, children, action, role }: {
  tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode; role?: 'alert' | 'status';
}) {
  const Icon = NOTICE_ICONS[tone];
  return <div className={`ui-notice ${tone === 'accent' ? '' : `is-${tone}`}`} role={role ?? (tone === 'error' ? 'alert' : 'status')}>
    <Icon aria-hidden size={17} />
    <div>{title && <strong>{title}</strong>}{children}</div>
    {action}
  </div>;
}

export function Empty({ icon: Icon = Search, title, description, action, tone }: {
  icon?: LucideIcon; title: ReactNode; description?: ReactNode; action?: ReactNode; tone?: 'error';
}) {
  return <div className="ui-empty">
    <span className={`ui-empty-symbol ${tone === 'error' ? 'is-error' : ''}`}><Icon aria-hidden /></span>
    <h3>{title}</h3>
    {description && <p>{description}</p>}
    {action && <div className="ui-actions">{action}</div>}
  </div>;
}

export function SkeletonRows({ rows = 5, label = 'جارٍ التحميل…' }: { rows?: number; label?: string }) {
  return <div role="status" className="ui-list" aria-label={label}>
    <span className="sr-only">{label}</span>
    {Array.from({ length: rows }, (_, index) => <div key={index}>
      <span className="ui-skeleton" style={{ width: '2.25rem', height: '2.25rem', borderRadius: '50%' }} />
      <span style={{ flex: 1, display: 'grid', gap: '.45rem' }}><span className="ui-skeleton" style={{ width: `${55 - (index % 3) * 10}%` }} /><span className="ui-skeleton" style={{ width: '30%', height: '.6rem' }} /></span>
      <span className="ui-skeleton" style={{ width: '4.5rem', height: '1.4rem', borderRadius: 999 }} />
    </div>)}
  </div>;
}

export function SearchField({ value, onChange, placeholder, label, id }: {
  value: string; onChange: (value: string) => void; placeholder: string; label?: string; id?: string;
}) {
  return <label className="ui-search">
    <span className="sr-only">{label ?? placeholder}</span>
    <Search aria-hidden size={16} />
    <input id={id} type="search" value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} onKeyDown={event => { if (event.key === 'Escape' && value) { event.stopPropagation(); onChange(''); } }} />
    {value && <button type="button" className="ui-search-clear" aria-label="مسح البحث" onClick={() => onChange('')}><X aria-hidden size={14} /></button>}
  </label>;
}

export function Avatar({ name, src, size }: { name?: string | null; src?: string | null; size?: 'sm' | 'lg' }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <span aria-hidden className={`ui-avatar ${size ? `is-${size}` : ''}`}>{src ? <img src={src} alt="" /> : initial(name)}</span>;
}

/** Modal form on the native dialog element: focus trap, Escape and backdrop come from the browser. */
export function FormDialog({ open, title, description, icon: Icon, danger = false, wide = false, busy = false, submitLabel, submitDisabled = false, onSubmit, onClose, children }: {
  open: boolean; title: string; description?: ReactNode; icon?: LucideIcon; danger?: boolean; wide?: boolean; busy?: boolean;
  submitLabel: string; submitDisabled?: boolean; onSubmit: () => void; onClose: () => void; children?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current?.close();
  }, [open]);
  if (!open) return null;
  const submit = (event: FormEvent) => { event.preventDefault(); if (!busy && !submitDisabled) onSubmit(); };
  return <dialog ref={dialog} dir="rtl" className={`ui-dialog ${wide ? 'is-wide' : ''}`} aria-label={title} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={submit} style={{ display: 'contents' }}>
      <div className="ui-dialog-head">
        <div>{Icon && <span className={`ui-dialog-icon ${danger ? 'is-danger' : ''}`}><Icon size={21} aria-hidden /></span>}<h2>{title}</h2></div>
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-icon" disabled={busy} onClick={onClose} aria-label="إغلاق"><X size={18} aria-hidden /></button>
      </div>
      <div className="ui-dialog-body">
        {description && <p>{description}</p>}
        {children}
      </div>
      <div className="ui-dialog-foot">
        <button type="submit" disabled={busy || submitDisabled} className={`ui-btn ${danger ? 'ui-btn-danger-solid' : 'ui-btn-primary'}`}>{busy ? <span className="ui-spin" aria-hidden /> : null}{busy ? 'جارٍ التنفيذ…' : submitLabel}</button>
        <button type="button" disabled={busy} className="ui-btn" onClick={onClose}>إلغاء</button>
      </div>
    </form>
  </dialog>;
}

/** Reads a server change label such as "+12%" or "-3" into a Stat delta; unknown labels show nothing. */
export function deltaOf(change: string | number | null | undefined) {
  const text = String(change ?? '').trim();
  if (!text || text === '—' || text === 'غير متاح') return undefined;
  const direction: 'up' | 'down' | 'flat' = /^[+↑]/.test(text) || /^\d/.test(text) && Number.parseFloat(text) > 0 ? 'up' : /^[-−↓]/.test(text) ? 'down' : 'flat';
  return { text, direction };
}

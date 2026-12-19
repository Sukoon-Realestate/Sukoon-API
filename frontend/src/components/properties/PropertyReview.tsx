'use client';

import { Header } from '@/components/layout/Header';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowDownToLine, Bath, BedDouble, Building2, Check, CheckCheck, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, ImageIcon, Link2, LockKeyhole, MapPin, MapPinPlus, Maximize2, MessageSquareText, RefreshCw, Send, ShieldBan, UserRound, X } from 'lucide-react';
import { apiClient } from '../../lib/api/client';
import { exportProperty, fetchAdminProperties, fetchAdminPropertyDetail, moderateProperty, PropertyDecision, recoverPropertyReview, resolvePropertyDistrict, searchCityDistricts } from '../../lib/api/properties';
import { CityDistrict, PropertyDetail, PropertyItem } from '../../lib/api/types';

const labels: Record<PropertyDecision, string> = { approve: 'اعتماد العقار', reject: 'رفض مع إتاحة التصحيح', request_revision: 'طلب تعديل', block: 'حظر العقار', unblock: 'رفع الحظر وإعادة المراجعة' };
const control = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold transition-colors hover:bg-[var(--background)] disabled:cursor-not-allowed disabled:opacity-45';
const card = 'rounded-[14px] border border-[var(--line)] bg-[var(--surface)]';
const field = 'block w-full rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] px-3 py-3 text-sm leading-6 placeholder:text-[var(--text-subtle)] disabled:opacity-50';
const number = (value: number) => value.toLocaleString('ar-EG-u-nu-latn');
const period = (value?: string) => ({ monthly: 'شهريًا', daily: 'يوميًا', weekly: 'أسبوعيًا', yearly: 'سنويًا' }[value || ''] || value || '');
const statusLabel = (value: string) => ({ under_review: 'قيد المراجعة', pending: 'قيد المراجعة', needs_revision: 'يحتاج تعديلًا', verified: 'معتمد', approved: 'معتمد', rejected: 'مرفوض', hidden: 'مخفي', blocked: 'محظور', awaiting_dates: 'بانتظار مواعيد المعاينة' }[value] || value);

const snapshotLabels: Record<string, string> = {
  id: 'معرّف العقار',
  owner: 'معرّف المالك',
  title: 'العنوان',
  description: 'الوصف',
  price: 'السعر',
  price_period: 'دورية السعر',
  property_type: 'معرّف نوع العقار',
  main_image: 'الصورة الرئيسية',
  video: 'الفيديو',
  video_duration: 'مدة الفيديو بالثواني',
  is_furnished: 'مفروش',
  is_verified: 'العقار معتمد',
  status: 'الحالة',
  bedrooms: 'عدد الغرف',
  bathrooms: 'عدد الحمامات',
  area: 'المساحة بالمتر المربع',
  space: 'المساحة التفصيلية',
  floor: 'الطابق',
  rental_period: 'مدة الإيجار بالشهور',
  suitable_for: 'مناسب لـ',
  smoking_allowed: 'التدخين مسموح',
  governorate: 'معرّف المحافظة',
  city: 'معرّف المدينة',
  district_catalog: 'معرّف المنطقة',
  district: 'المنطقة',
  district_pending_review: 'حي جديد بانتظار الاعتماد',
  street: 'الشارع',
  country: 'الدولة',
  building_year: 'سنة البناء',
  deposit: 'التأمين',
  ownership_proof: 'إثبات الملكية',
  is_ownership_verified: 'الملكية موثقة',
  latitude: 'خط العرض',
  longitude: 'خط الطول',
  rental_inventory: 'تفاصيل الوحدات المتاحة',
  rental_scopes: 'نطاق الإيجار',
  rental_min_price: 'الحد الأدنى للإيجار',
  rental_price_period: 'دورية الإيجار',
  has_wifi: 'إنترنت',
  has_elevator: 'مصعد',
  has_garage: 'جراج',
  has_security: 'أمن',
  has_balcony: 'شرفة',
  has_air_conditioning: 'تكييف',
  near_metro: 'قريب من المترو',
  has_natural_gas: 'غاز طبيعي',
  has_electricity_meter: 'عداد كهرباء',
  has_water_meter: 'عداد مياه',
  images: 'الصور المقدمة',
  review_revision: 'نسخة المراجعة',
  media_revision: 'نسخة الصور',
  moderation_blocked: 'محظور إداريًا',
  moderation_reason: 'سبب المراجعة',
  building: 'معرّف المبنى',
  complex: 'معرّف المجمع',
  unit_code: 'رقم الوحدة',
  occupancy_capacity: 'عدد الأفراد',
  portfolio_inheritance: 'بيانات العقار الموروثة',
  retired_at: 'تاريخ الأرشفة',
};
const snapshotValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return 'غير مضاف';
  if (typeof value === 'boolean') return value ? 'نعم' : 'لا';
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  const values: Record<string, string> = { families: 'العائلات', singles: 'الأفراد', students: 'الطلاب', female_students: 'الطالبات', all: 'الجميع', Egypt: 'مصر' };
  return values[String(value)] || statusLabel(period(String(value)));
};

function InheritanceDetails({ value }: { value: unknown }) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return <span>{snapshotValue(value)}</span>;
  const entries = Object.entries(value);
  if (!entries.length) return <span>لا توجد إعدادات وراثة.</span>;
  return <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{entries.map(([key, raw]) => {
    const metadata = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
    const mode = metadata?.mode;
    const modeLabel = mode === 'override' ? 'قيمة خاصة بالعقار' : mode === 'inherited' ? 'موروثة' : snapshotValue(mode);
    return <div key={key} className="rounded-lg border border-[var(--card-border)] bg-[var(--background)] p-3">
      <dt className="font-semibold text-[var(--text)]">{snapshotLabels[key] || key.replaceAll('_', ' ')}</dt>
      <dd className="mt-1 space-y-1 leading-5"><p>{metadata ? modeLabel : snapshotValue(raw)}</p>
        {metadata && 'value' in metadata && <p>القيمة: {snapshotValue(metadata.value)}</p>}
        {metadata?.source_name != null && <p>المصدر: {snapshotValue(metadata.source_name)}</p>}
        {metadata?.source_id != null && <p>معرّف المصدر: <bdi>{snapshotValue(metadata.source_id)}</bdi></p>}
        {metadata?.source_revision != null && <p>نسخة المصدر: {snapshotValue(metadata.source_revision)}</p>}
      </dd>
    </div>;
  })}</dl>;
}

function ReviewStatus({ status, blocked = false }: { status: string; blocked?: boolean }) {
  const tone = blocked || ['blocked', 'rejected', 'مرفوض', 'محظور'].includes(status) ? 'is-error' : ['verified', 'approved', 'مقبول', 'معتمد'].includes(status) ? 'is-success' : 'is-warning';
  return <span className={`ui-badge is-dot ${tone}`}>{blocked ? 'محظور' : statusLabel(status)}</span>;
}

function Feedback({ children, error = false, success = false }: { children: React.ReactNode; error?: boolean; success?: boolean }) {
  const Icon = success ? Check : AlertCircle;
  return <div role={error ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-xl border p-4 text-sm leading-6 ${error ? 'border-transparent bg-[var(--error-bg)] text-[var(--error)]' : 'border-transparent bg-[var(--chip)] text-[var(--accent)]'}`}><Icon aria-hidden className="mt-0.5 size-4 shrink-0" /><div>{children}</div></div>;
}

function PropertyGallery({ images, title }: { images: string[]; title: string }) {
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, Math.max(0, images.length - 1));
  if (!images.length) return <div className="flex min-h-52 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--background)] text-[var(--text-subtle)]"><ImageIcon aria-hidden className="size-9" /><p className="text-sm">لم تُرفق صور لهذا العقار</p></div>;
  return <div className="space-y-3">
    <a href={images[index]} target="_blank" rel="noreferrer" aria-label={`فتح صورة العقار ${index + 1} بحجم كامل`} className="group relative flex aspect-[16/9] items-center justify-center overflow-hidden rounded-xl bg-[var(--background)]">
      {/* Evidence retains its original aspect ratio; opening it shows the full file. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={images[index]} alt={`${title} — صورة ${index + 1}`} className="size-full object-contain" />
      <span className="absolute bottom-3 start-3 inline-flex items-center gap-2 rounded-lg bg-[var(--hero)] px-3 py-1.5 text-xs text-[var(--on-hero)]"><ImageIcon aria-hidden size={14} />{number(index + 1)} / {number(images.length)}</span>
      <span className="absolute end-3 top-3 rounded-lg bg-[var(--hero)] p-2 text-[var(--on-hero)]"><Maximize2 aria-hidden size={16} /></span>
    </a>
    {images.length > 1 && <div aria-label="صور العقار" className="flex gap-2 overflow-x-auto pb-1">{images.map((src, i) => <button type="button" key={`${src}:${i}`} aria-label={`عرض صورة ${i + 1}`} aria-pressed={index === i} onClick={() => setSelected(i)} className={`size-16 shrink-0 overflow-hidden rounded-lg border-2 p-0.5 ${index === i ? 'border-[var(--primary)]' : 'border-transparent hover:border-[var(--card-border)]'}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="size-full rounded-md object-cover" />
    </button>)}</div>}
  </div>;
}

const choices = [
  { value: 'approve', label: 'اعتماد', description: 'العقار جاهز للنشر', icon: Check },
  { value: 'request_revision', label: 'طلب تعديل', description: 'إعادته للمالك للتصحيح', icon: MessageSquareText },
  { value: 'reject', label: 'رفض', description: 'رفض مع إتاحة التصحيح', icon: X },
  { value: 'block', label: 'حظر', description: 'إيقاف نشر هذا العقار', icon: ShieldBan },
  { value: 'unblock', label: 'رفع الحظر', description: 'إعادة العقار للمراجعة', icon: CheckCheck },
] as const;

const districtModes = [
  { value: 'create', label: 'إضافة كحي جديد', description: 'يُضاف إلى أحياء المدينة ويظهر في البحث وطلبات المناطق', icon: MapPinPlus },
  { value: 'link', label: 'ربط بحي موجود', description: 'إن كان الحي في القائمة باسم أو إملاء مختلف', icon: Link2 },
] as const;

/** A district the owner typed that the city list lacks: add it, or link an existing one, before approval. */
function DistrictReviewPanel({ id, detail, disabled, onResolved }: { id: string; detail: PropertyDetail; disabled: boolean; onResolved: (message: string) => Promise<void> }) {
  const review = detail.district_review!;
  const [mode, setMode] = useState<'create' | 'link'>('create');
  const [name, setName] = useState(review.name);
  const [query, setQuery] = useState(review.name);
  const [results, setResults] = useState<CityDistrict[]>([]);
  const [searching, setSearching] = useState(false);
  const [chosen, setChosen] = useState<CityDistrict | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(true);
  // One operation key per command, kept until it is confirmed so a retry cannot apply it twice.
  const attempt = useRef({ command: '', key: '' });
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (mode !== 'link') return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      searchCityDistricts(review.city_id, query.trim(), controller.signal)
        .then(page => { if (!controller.signal.aborted) { setResults(page.results); setError(''); } })
        .catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'تعذّر تحميل الأحياء.'); })
        .finally(() => { if (!controller.signal.aborted) setSearching(false); });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [mode, query, review.city_id]);
  const submit = async () => {
    if (busy || disabled) return;
    const label = name.trim().split(/\s+/).join(' ');
    if (mode === 'create' && !label) { setError('اكتب اسم الحي كما سيظهر في القائمة.'); return; }
    if (mode === 'link' && !chosen) { setError('اختر الحي الموجود الذي يطابق ما كتبه المالك.'); return; }
    const command = mode === 'create' ? `create:${label}` : `link:${chosen!.id}`;
    if (attempt.current.command !== command) attempt.current = { command, key: crypto.randomUUID() };
    setBusy(true); setError('');
    try {
      const result = await resolvePropertyDistrict(id, { expected_version: detail.review_version, mode, ...(mode === 'create' ? { name: label } : { district_id: chosen!.id }) }, attempt.current.key);
      if (result.property_id !== id || !result.district_id) throw new Error('لم يُؤكد حفظ الحي. أعد المحاولة بنفس الاختيار.');
      attempt.current = { command: '', key: '' };
      await onResolved(result.created ? `أُضيف «${result.district}» إلى أحياء ${review.city} ورُبط العقار به. يمكنك اعتماد العقار الآن.` : `رُبط العقار بحي «${result.district}». يمكنك اعتماد العقار الآن.`);
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'تعذّر حفظ الحي.'); }
    finally { if (alive.current) setBusy(false); }
  };
  return <section aria-labelledby="district-review-title" className={`${card} overflow-hidden`}>
    <div className="flex items-start gap-3 bg-[var(--warning-bg)] px-5 py-4 sm:px-6">
      <MapPinPlus aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 space-y-1"><h2 id="district-review-title" className="font-bold">حي جديد بانتظار الاعتماد</h2><p className="text-sm leading-7 text-[var(--text-muted)]">كتب المالك «<bdi className="font-semibold text-[var(--text)]">{review.name}</bdi>» وهو غير موجود في أحياء {review.city || 'المدينة'}. أضفه إلى القائمة أو اربط العقار بحي موجود، ثم اعتمد العقار.</p></div>
    </div>
    <fieldset disabled={busy || disabled} className="space-y-4 p-5 disabled:opacity-60 sm:p-6">
      <legend className="sr-only">طريقة اعتماد الحي</legend>
      <div role="radiogroup" aria-label="طريقة اعتماد الحي" className="grid gap-2 sm:grid-cols-2">{districtModes.map(({ value, label, description, icon: Icon }) => <label key={value} className={`relative flex cursor-pointer items-start gap-2 rounded-xl border p-3 transition-colors ${mode === value ? 'border-[var(--primary)] bg-[var(--primary-subtle)]' : 'border-[var(--card-border)] hover:bg-[var(--background)]'}`}><input type="radio" name="district-mode" value={value} checked={mode === value} onChange={() => { setMode(value); setError(''); }} className="peer sr-only" /><span className="absolute inset-0 rounded-xl peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--primary)]" /><Icon aria-hidden className="mt-0.5 size-4 shrink-0" /><span className="min-w-0"><span className="block text-sm font-bold">{label}</span><span className="mt-1 block text-xs leading-5 text-[var(--text-muted)]">{description}</span></span></label>)}</div>
      {mode === 'create' ? <label className="block space-y-2"><span className="text-sm font-semibold">اسم الحي كما سيظهر في القائمة</span><input className={field} value={name} maxLength={100} onChange={e => setName(e.target.value)} dir="auto" /><span className="block text-xs leading-6 text-[var(--text-subtle)]">صحّح الإملاء إن لزم. إن وُجد حي بنفس الاسم يُربط العقار به بدل تكراره.</span></label>
        : <div className="space-y-2"><label className="block space-y-2"><span className="text-sm font-semibold">ابحث في أحياء {review.city || 'المدينة'}</span><input type="search" className={field} value={query} maxLength={100} onChange={e => { setQuery(e.target.value); setChosen(null); }} dir="auto" placeholder="اسم الحي…" /></label>
          <div aria-busy={searching} aria-live="polite" className="max-h-60 overflow-y-auto rounded-xl border border-[var(--card-border)]">{searching && !results.length ? <p className="p-4 text-sm text-[var(--text-subtle)]">جارٍ البحث…</p> : results.length === 0 ? <p className="p-4 text-sm leading-7 text-[var(--text-subtle)]">لا توجد أحياء مطابقة. يمكنك إضافته كحي جديد.</p> : <div role="radiogroup" aria-label="الأحياء المطابقة" className="divide-y divide-[var(--divider)]">{results.map(item => <label key={item.id} className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2 text-sm ${chosen?.id === item.id ? 'bg-[var(--primary-subtle)] font-bold' : 'hover:bg-[var(--background)]'}`}><input type="radio" name="district-link" className="size-4 accent-[var(--primary)]" checked={chosen?.id === item.id} onChange={() => setChosen(item)} /><span className="min-w-0 flex-1">{item.name}</span>{chosen?.id === item.id && <Check aria-hidden className="size-4 shrink-0" />}</label>)}</div>}</div></div>}
      {error && <Feedback error>{error}</Feedback>}
      <div className="flex justify-end"><button type="button" onClick={() => void submit()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-bold text-[var(--on-action)] transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-45">{busy ? <RefreshCw aria-hidden className="size-4 motion-safe:animate-spin" /> : mode === 'create' ? <MapPinPlus aria-hidden size={16} /> : <Link2 aria-hidden size={16} />}{busy ? 'جارٍ الحفظ…' : mode === 'create' ? 'إضافة الحي وربط العقار' : 'ربط العقار بالحي'}</button></div>
    </fieldset>
  </section>;
}

export function ReviewDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const [detail, setDetail] = useState<PropertyDetail | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [decision, setDecision] = useState<PropertyDecision>('approve');
  const [saved, setSaved] = useState<PropertyDecision | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [storageKey, setStorageKey] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const submitting = useRef(false);
  const active = useRef(true);
  const loadAbort = useRef<AbortController | null>(null);
  const load = useCallback(() => {
    loadAbort.current?.abort();
    const controller = new AbortController(); loadAbort.current = controller;
    setLoading(true); setReady(false); setError('');
    return Promise.all([fetchAdminPropertyDetail(id, controller.signal), apiClient<{id: string}>('/api/v1/admin/session/', {signal: controller.signal})]).then(([value, session]) => {
    if (!active.current || controller.signal.aborted) return;
    const key = `property-review:${session.id}:${id}`;
    setDetail(value); setStorageKey(key); setPending(sessionStorage.getItem(key)); setReady(true);
      setError('');

    }).catch(failure => { if (!controller.signal.aborted) throw failure; })
      .finally(() => { if (active.current && !controller.signal.aborted) setLoading(false); });
  }, [id]);
  useEffect(() => {
    active.current = true;
    let current = true;
    void Promise.resolve().then(() => {
      if (current) return load().catch(e => { if (active.current) setError(e.message); });
    });
    return () => { current = false; active.current = false; loadAbort.current?.abort(); };
  }, [load]);
  const finish = () => { sessionStorage.removeItem(storageKey); setPending(null); };
  const submit = async () => {
    if (!detail || !ready || !storageKey || pending || submitting.current || saved === decision || !detail.actions[decision]?.enabled) return;
    if (decision !== 'approve' && !reason.trim()) { setError('اكتب سببًا واضحًا للمالك وخطوة التصحيح المطلوبة.'); return; }
    submitting.current = true; setBusy(true); setError(''); setNotice(''); setSaved(null);
    const key = crypto.randomUUID();
    try {
      sessionStorage.setItem(storageKey, key); setPending(key);
      const result = await moderateProperty(id, decision, {expected_version: detail.review_version, reason, internal_note: note}, key);
      if (result.property_id !== id || !result.decision_id || result.revision <= detail.review_revision) throw new Error('لم يُؤكد حفظ القرار. استعد نتيجته الأصلية.');
      if (!active.current) return;
      // The reloaded property no longer allows the decision just taken (approve needs
      // under_review), so the form reports the saved result instead of that reason.
      setSaved(decision); finish(); setReason(''); setNote(''); await load(); onChanged();
    } catch (e) { if (active.current) setError(e instanceof Error ? e.message : 'تعذّر تأكيد النتيجة.'); }
    finally { submitting.current = false; if (active.current) setBusy(false); }
  };
  const recover = async () => {
    if (!pending || submitting.current) return;
    submitting.current = true; setBusy(true); setError('');
    try {
      let result = await recoverPropertyReview(id, pending);
      if (result.status === 'unknown') result = await recoverPropertyReview(id, pending, true);
      if (!active.current) return;
      if (result.status === 'confirmed' || result.status === 'absent_final') {
        finish(); await load(); onChanged();
        setNotice(result.status === 'confirmed' ? 'استُعيد القرار المحفوظ دون تكراره.' : 'لم يُنفذ القرار السابق. راجع النسخة الحالية قبل اتخاذ قرار جديد.');
      } else setNotice('النتيجة لا تزال قيد الاستعلام.');
    } catch (e) { if (active.current) setError(e instanceof Error ? e.message : 'تعذّر استرجاع القرار.'); }
    finally { submitting.current = false; if (active.current) setBusy(false); }
  };
  const visibleChoices = choices.filter(choice => choice.value !== 'unblock' || detail?.moderation_blocked);
  return <section aria-label="مراجعة الطلب المحدد" aria-busy={loading} className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
    {error && <Feedback error>{error}</Feedback>}{notice && <Feedback>{notice}</Feedback>}
    {pending && <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[var(--warning-bg)] p-4"><div><h2 className="text-sm font-bold">يوجد قرار لم تتأكد نتيجته</h2><p className="mt-1 text-xs leading-6 text-[var(--text-muted)]">استعد نتيجته قبل اتخاذ قرار جديد لتجنب تكراره.</p></div><button className={control} disabled={busy || loading} onClick={() => void recover()}><RefreshCw aria-hidden size={16} />استعادة نتيجة القرار</button></div>}
    {!detail ? <div className={`${card} flex min-h-96 flex-col items-center justify-center gap-4 p-8 text-center`}>
      <span className="flex size-16 items-center justify-center rounded-full bg-[var(--chip)] text-[var(--accent)]">{loading ? <RefreshCw aria-hidden className="size-7 motion-safe:animate-spin" /> : <AlertCircle aria-hidden className="size-7" />}</span>
      <h2 className="font-bold">{loading ? 'جارٍ تحميل بيانات العقار…' : 'تعذّر تحميل الطلب'}</h2>
      <p className="max-w-sm text-sm leading-7 text-[var(--text-muted)]">{loading ? 'نحمّل الصور والتفاصيل وآخر حالة للمراجعة.' : 'أعد المحاولة لعرض تفاصيل العقار ومتابعة المراجعة.'}</p>
      {!loading && <button className={control} onClick={() => void load().catch(e => setError(e.message))}><RefreshCw aria-hidden size={16} />إعادة المحاولة</button>}
    </div> : <>
      <article className={`${card} overflow-hidden`}>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--divider)] p-5 sm:p-6">
          <div className="min-w-0 space-y-3"><div className="flex flex-wrap items-center gap-2"><ReviewStatus status={detail.status_raw || detail.status} blocked={detail.moderation_blocked} /><span className="text-xs text-[var(--text-subtle)]">نسخة المراجعة {number(detail.review_revision)}</span></div><h2 className="text-xl font-bold leading-relaxed sm:text-2xl">{detail.title}</h2><p className="flex flex-wrap items-start gap-1.5 text-sm text-[var(--text-muted)]"><MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />{detail.location || 'لم يُحدد الموقع'}{detail.district_review?.status === 'pending' && <a href="#district-review-title" className="ui-badge is-dot is-warning">حي جديد</a>}</p></div>
          <div className="flex flex-wrap gap-2"><a href="#property-review-decision" className={control}><ClipboardCheck aria-hidden size={16} />اتخاذ القرار</a><button className={control} disabled={busy || loading} onClick={() => void load().catch(e => setError(e.message))}><RefreshCw aria-hidden className={`size-4 ${loading ? 'motion-safe:animate-spin' : ''}`} />تحديث</button></div>
        </div>
        <div className="space-y-6 p-5 sm:p-6">
          <PropertyGallery images={detail.images} title={detail.title} />
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="mb-1 text-xs text-[var(--text-subtle)]">السعر المطلوب</p>{detail.has_rental_inventory ? (detail.rental_offer_prices?.length ? <div className="space-y-1">{detail.rental_offer_prices.map((offer, index) => <p key={index} className="text-lg font-bold">{offer.name}: {offer.price} {offer.price_period && <span className="text-sm font-normal text-[var(--text-muted)]">/ {period(offer.price_period)}</span>}</p>)}</div> : <p className="text-lg font-bold">السعر غير متاح</p>) : <p className="text-2xl font-bold">{detail.price} <span className="text-sm font-normal text-[var(--text-muted)]">/ {period(detail.price_period)}</span></p>}</div><span className="rounded-lg bg-[var(--background)] px-3 py-2 text-sm">{detail.type}</span></div>
          <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--background)] p-4 sm:grid-cols-4">{[
            { label: 'المساحة', value: detail.area, icon: Maximize2 }, { label: 'الغرف', value: detail.rooms, icon: BedDouble }, { label: 'الحمامات', value: detail.bathrooms, icon: Bath }, { label: 'الطابق', value: detail.floor ?? 'غير محدد', icon: Building2 },
          ].map(({ label, value, icon: Icon }) => <div key={label} className="space-y-2"><dt className="flex items-center gap-1.5 text-xs text-[var(--text-subtle)]"><Icon aria-hidden size={15} />{label}</dt><dd className="text-sm font-bold">{value ?? 'غير محدد'}</dd></div>)}</dl>
          <section className="space-y-3"><h3 className="font-bold">وصف العقار</h3><p className="whitespace-pre-wrap text-sm leading-8 text-[var(--text-muted)]">{detail.description || 'لم يُضف المالك وصفًا للعقار.'}</p></section>
          <section className="border-t border-[var(--divider)] pt-5"><h3 className="mb-4 flex items-center gap-2 font-bold"><UserRound aria-hidden size={18} />بيانات المالك</h3><dl className="grid gap-4 text-sm sm:grid-cols-2"><div><dt className="mb-1 text-xs text-[var(--text-subtle)]">الاسم</dt><dd className="font-semibold">{detail.owner}</dd></div><div><dt className="mb-1 text-xs text-[var(--text-subtle)]">رقم الهاتف</dt><dd>{detail.owner_phone ? <bdi dir="ltr">{detail.owner_phone}</bdi> : 'غير مضاف'}</dd></div><div className="sm:col-span-2"><dt className="mb-1 text-xs text-[var(--text-subtle)]">البريد الإلكتروني</dt><dd className="[overflow-wrap:anywhere]">{detail.owner_email ? <bdi dir="ltr">{detail.owner_email}</bdi> : 'غير مضاف'}</dd></div></dl></section>
          {detail.moderation_reason && <div className="rounded-xl bg-[var(--warning-bg)] p-4"><h3 className="mb-1 text-sm font-bold">سبب آخر قرار</h3><p className="whitespace-pre-wrap text-sm leading-7 text-[var(--text-muted)]">{detail.moderation_reason}</p></div>}
          <details className="rounded-xl border border-[var(--card-border)]"><summary className="cursor-pointer px-4 py-3 text-sm font-semibold">بيانات الطلب والأدلة كاملة</summary><div className="space-y-4 border-t border-[var(--divider)] p-4"><p className="text-xs leading-6 text-[var(--text-muted)]">تضم النسخة الكاملة جميع البيانات والأدلة المقدمة للمراجعة.</p><dl className="space-y-3 text-xs">{Object.entries(detail.review_snapshot).map(([key, value]) => <div key={key} className="grid gap-1 border-b border-[var(--divider)] pb-3 last:border-0"><dt dir="auto" className="font-semibold">{snapshotLabels[key] || key}</dt><dd dir={key === 'portfolio_inheritance' ? 'rtl' : 'auto'} className="whitespace-pre-wrap text-[var(--text-muted)]">{key === 'portfolio_inheritance' ? <InheritanceDetails value={value} /> : snapshotValue(value)}</dd></div>)}</dl><button className={control} onClick={() => void exportProperty(id).catch(e => setError(e.message))}><ArrowDownToLine aria-hidden size={16} />تنزيل بيانات العقار</button></div></details>
        </div>
      </article>
      {detail.district_review?.status === 'pending' && <DistrictReviewPanel key={detail.review_version} id={id} detail={detail} disabled={busy || !ready || !!pending} onResolved={async message => { onChanged(); setNotice(message); await load().catch(e => { if (active.current) setError(e instanceof Error ? e.message : 'تعذّر تحديث بيانات العقار.'); }); }} />}
      <form id="property-review-decision" className={`${card} scroll-mt-5 overflow-hidden`} onSubmit={e => {e.preventDefault(); void submit();}}>
        <div className="border-b border-[var(--divider)] px-5 py-4 sm:px-6"><h2 className="flex items-center gap-2 font-bold"><ClipboardCheck aria-hidden size={19} />قرار المراجعة</h2><p className="mt-1 text-xs leading-6 text-[var(--text-muted)]">راجع التفاصيل والصور، ثم اختر الإجراء المناسب.</p></div>
        <fieldset disabled={busy || !ready || !!pending} className="space-y-5 p-5 disabled:opacity-60 sm:p-6">
          <legend className="sr-only">اختر قرار المراجعة وأضف السبب</legend>
          <div role="radiogroup" aria-label="الإجراء" className={`grid grid-cols-2 gap-2 ${visibleChoices.length === 4 ? '' : 'sm:grid-cols-3'}`}>{visibleChoices.map(({ value, label, description, icon: Icon }) => <label key={value} className={`relative flex cursor-pointer items-start gap-2 rounded-xl border p-3 transition-colors has-[:disabled]:cursor-not-allowed ${decision === value ? 'border-[var(--primary)] bg-[var(--primary-subtle)]' : 'border-[var(--card-border)] hover:bg-[var(--background)]'}`}><input type="radio" name="review-decision" value={value} checked={decision === value} onChange={() => { setDecision(value); setSaved(null); }} className="peer sr-only" /><span className="absolute inset-0 rounded-xl peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--primary)]" /><Icon aria-hidden className="mt-0.5 size-4 shrink-0" /><span className="min-w-0"><span className="block text-sm font-bold">{label}</span><span className="mt-1 block text-xs leading-5 text-[var(--text-muted)]">{description}</span></span></label>)}</div>
          {saved === decision ? <Feedback success>حُفظ قرار «{labels[decision]}» وأُضيف إلى سجل القرارات.</Feedback> : !detail.actions[decision]?.enabled && <Feedback error>{detail.actions[decision]?.reason || 'راجع الصلاحية والحالة الحالية.'}</Feedback>}
          <div className="grid gap-5 lg:grid-cols-2"><label className="space-y-2"><span className="text-sm font-semibold">السبب الظاهر للمالك <span className="text-xs font-normal text-[var(--text-subtle)]">{decision === 'approve' ? '(اختياري)' : '(مطلوب)'}</span></span><textarea className={field} rows={3} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} placeholder="وضّح السبب وما يحتاج المالك إلى تصحيحه…" required={decision !== 'approve'} /></label><label className="space-y-2"><span className="flex items-center gap-1.5 text-sm font-semibold"><LockKeyhole aria-hidden size={14} />ملاحظة داخلية <span className="text-xs font-normal text-[var(--text-subtle)]">(للمراجعين فقط)</span></span><textarea className={field} rows={3} maxLength={4000} value={note} onChange={e => setNote(e.target.value)} placeholder="أضف سياقًا يساعد فريق المراجعة…" /></label></div>
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--divider)] bg-[var(--background)] px-5 py-4 sm:px-6"><p className="flex max-w-sm items-start gap-2 text-xs leading-6 text-[var(--text-muted)]"><LockKeyhole aria-hidden className="mt-1 size-3.5 shrink-0" />يُحفظ القرار على النسخة المعروضة. أي تعديل على العقار يستلزم مراجعته مجددًا.</p><button className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-3 text-sm font-bold text-[var(--on-action)] transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto" disabled={busy || !ready || !!pending || saved === decision || !detail.actions[decision]?.enabled}>{busy ? <RefreshCw aria-hidden className="size-4 motion-safe:animate-spin" /> : saved === decision ? <Check aria-hidden size={16} /> : <Send aria-hidden size={16} />}{busy ? 'جارٍ تأكيد النتيجة…' : saved === decision ? 'حُفظ القرار' : `تأكيد ${labels[decision]}`}</button></div>
      </form>
      <section className={`${card} p-5 sm:p-6`}><h2 className="mb-5 flex items-center gap-2 font-bold"><Clock3 aria-hidden size={18} />سجل القرارات<span className="rounded-full bg-[var(--background)] px-2 py-0.5 text-xs text-[var(--text-muted)]">{number(detail.review_history.length)}</span></h2>{detail.review_history.length === 0 ? <p className="rounded-xl bg-[var(--background)] p-5 text-center text-sm text-[var(--text-subtle)]">لم يُتخذ قرار بشأن هذا العقار بعد.</p> : <ol className="space-y-5 border-s border-[var(--card-border)] ps-5">{detail.review_history.map(row => <li className="relative space-y-2" key={row.id}><span aria-hidden className="absolute -start-[25px] top-1.5 size-2 rounded-full bg-[var(--primary)]" /><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{labels[row.action as PropertyDecision] || row.action}</h3><time dateTime={row.created_at} className="text-xs text-[var(--text-subtle)]">{new Date(row.created_at).toLocaleString('ar-EG-u-nu-latn')}</time></div><p className="text-xs text-[var(--text-subtle)]">نسخة المراجعة {number(row.revision)}</p>{row.reason && <p className="whitespace-pre-wrap text-sm leading-7">{row.reason}</p>}{row.internal_note && <p className="whitespace-pre-wrap rounded-lg bg-[var(--background)] p-3 text-xs leading-6 text-[var(--text-muted)]">ملاحظة داخلية: {row.internal_note}</p>}</li>)}</ol>}</section>
    </>}
  </section>;
}

export function ReviewQueueContent({ queryId }: { queryId: string }) {
  const [selected, setSelected] = useState(queryId);
  const [items, setItems] = useState<PropertyItem[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [count, setCount] = useState(0);
  const [filter, setFilter] = useState('under_review');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const changed = useCallback(() => { setLoading(true); setRevision(value => value + 1); }, []);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void fetchAdminProperties({status: filter, page, page_size: 20}, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setItems(result.results); setCount(result.count); setPages(Math.max(1, Math.ceil(result.count / 20))); setError('');
      setSelected(current => current || result.results[0]?.id || '');
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filter, page, revision]);
  const changePage = (value: number) => { setLoading(true); setError(''); setPage(value); setSelected(''); };
  return <>
    <Header title="طلبات مراجعة العقارات" subtitle="راجع العقارات المقدمة، وتحقق من تفاصيلها قبل النشر." onRefresh={changed} refreshing={loading} />
    <section dir="rtl" className="mx-auto w-full max-w-[1600px] space-y-5 px-4 pb-8 pt-3 sm:px-6 lg:px-8">
      <div className="grid items-start gap-5 lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside aria-label="قائمة طلبات المراجعة" className={`${card} min-w-0 overflow-hidden lg:sticky lg:top-5`}>
          <div className="space-y-4 border-b border-[var(--divider)] p-4"><div className="flex items-center justify-between gap-2"><h2 className="font-bold">الطلبات</h2><span aria-live="polite" className="rounded-full bg-[var(--primary-subtle)] px-2.5 py-1 text-xs font-bold text-[var(--primary-text)]">{loading ? '…' : error ? '—' : number(count)}</span></div><label className="block space-y-2"><span className="text-xs text-[var(--text-muted)]">حالة الطلب</span><select aria-label="حالة الطلب" className={field} value={filter} onChange={e => {setFilter(e.target.value);setPage(1);setSelected('');setLoading(true);setError('');}}><option value="under_review">قيد المراجعة</option><option value="needs_revision">يحتاج تعديلًا</option><option value="blocked">محظور</option><option value="">جميع العقارات</option></select></label></div>
          <div aria-busy={loading} className="max-h-80 overflow-y-auto p-2 lg:max-h-[65vh]">
            {loading ? <div role="status" className="space-y-2 p-2"><span className="sr-only">جارٍ تحميل الطلبات…</span>{[0,1,2].map(i => <div key={i} className="h-28 rounded-xl bg-[var(--background)] motion-safe:animate-pulse" />)}</div> : error ? <div className="space-y-3 p-2"><Feedback error>{error}</Feedback><button className={`${control} w-full`} onClick={changed}><RefreshCw aria-hidden size={15} />إعادة المحاولة</button></div> : items.length === 0 ? <div className="flex flex-col items-center gap-3 px-3 py-10 text-center"><CheckCheck aria-hidden className="size-8 text-[var(--primary-text)]" /><h3 className="text-sm font-bold">لا توجد طلبات بهذه الحالة</h3><p className="text-xs leading-6 text-[var(--text-subtle)]">ستظهر الطلبات هنا عند تقديمها. يمكنك اختيار حالة أخرى.</p></div> : <div className="space-y-2">{items.map(item => <button className={`block min-h-28 w-full rounded-xl border p-3 text-start transition-colors [overflow-wrap:anywhere] ${selected === item.id ? 'border-[var(--primary)] bg-[var(--primary-subtle)]' : 'border-transparent hover:border-[var(--card-border)] hover:bg-[var(--background)]'}`} aria-pressed={selected === item.id} key={item.id} onClick={() => setSelected(item.id)}><div className="mb-2 flex items-start justify-between gap-2"><span className="text-sm font-bold leading-6">{item.title}</span><ChevronLeft aria-hidden className="mt-1 size-4 shrink-0 text-[var(--text-subtle)]" /></div><p className="mb-3 flex items-center gap-1 text-xs leading-5 text-[var(--text-muted)]"><MapPin aria-hidden className="size-3 shrink-0" />{item.location || [item.district, item.city].filter(Boolean).join('، ') || 'الموقع غير محدد'}</p><div className="flex flex-wrap items-center justify-between gap-2"><span className="flex flex-wrap items-center gap-1.5"><ReviewStatus status={item.status} />{item.district_pending_review && <span className="ui-badge is-dot is-warning">حي جديد</span>}</span><span className="text-xs font-semibold">{typeof item.price === 'number' ? `${number(item.price)} ج` : item.price}</span></div></button>)}</div>}
          </div>
          {pages > 1 && <nav aria-label="صفحات الطلبات" className="flex items-center justify-between gap-2 border-t border-[var(--divider)] p-3"><button className={`${control} min-w-11 px-2`} aria-label="الصفحة السابقة" disabled={loading || page <= 1} onClick={() => changePage(page - 1)}><ChevronRight aria-hidden size={16} /></button><span className="text-xs text-[var(--text-muted)]">صفحة {number(page)} من {number(pages)}</span><button className={`${control} min-w-11 px-2`} aria-label="الصفحة التالية" disabled={loading || page >= pages} onClick={() => changePage(page + 1)}><ChevronLeft aria-hidden size={16} /></button></nav>}
        </aside>
        {selected ? <ReviewDetail key={selected} id={selected} onChanged={changed} /> : <div className={`${card} flex min-h-96 flex-col items-center justify-center gap-3 p-8 text-center`}><span className="mb-2 flex size-16 items-center justify-center rounded-full bg-[var(--chip)] text-[var(--accent)]"><Building2 aria-hidden className="size-7" /></span><h2 className="font-bold">{loading ? 'جارٍ تجهيز مساحة المراجعة…' : 'اختر طلبًا للمراجعة'}</h2><p className="max-w-sm text-sm leading-7 text-[var(--text-muted)]">اختر طلبًا من القائمة لعرض صوره وبياناته واتخاذ القرار المناسب.</p></div>}
      </div>
    </section>
  </>;
}

function ReviewQueue() {
  const queryId = useSearchParams().get('id') || '';
  return <ReviewQueueContent key={queryId} queryId={queryId} />;
}
export default function PropertyReview() { return <Suspense fallback={<p>جارٍ تحميل المراجعة…</p>}><ReviewQueue /></Suspense>; }

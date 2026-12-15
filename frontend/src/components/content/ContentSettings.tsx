'use client';

import { Header } from '@/components/layout/Header';
import React, { useEffect, useRef, useState } from 'react';
import { apiClient, ApiError } from '../../lib/api/client';
import { isBackendEnabled } from '../../lib/api/config';
import { ContentItem, ContentSchema, ContentValues, ContentIntent, ContentPage, contentSchema, contentList, contentDetail, contentTitle, saveContent, recoverContent } from '../../lib/api/content';
import ContentFields from './ContentFields';
import AdminLink from '@/components/ui/AdminLink';
import { FilePlus2, History, Library, ShieldCheck } from 'lucide-react';
import { Empty, Notice, Panel, SkeletonRows, formatDateTime } from '../admin/ui';

function formValues(schema: ContentSchema, item: ContentItem | null): ContentValues {
  const values: ContentValues = {};
  for (const field of schema.fields) {
    let value = item?.values[field.name] ?? (field.type === 'boolean' ? true : field.type === 'integer' && !field.nullable ? 0 : '');
    if (field.type === 'datetime' && typeof value === 'string' && value) {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) value = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
    values[field.name] = value;
  }
  return values;
}

export default function ContentSettings() {
  const [schemas, setSchemas] = useState<ContentSchema[]>([]);
  const [kind, setKind] = useState('pages');
  const [page, setPage] = useState<ContentPage | null>(null);
  const [item, setItem] = useState<ContentItem | null>(null);
  const [values, setValues] = useState<ContentValues>({});
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<ContentIntent | null>(null);
  const [journal, setJournal] = useState('');
  const [storageFailed, setStorageFailed] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [blockingReason, setBlockingReason] = useState('');
  const active = useRef(false);
  const running = useRef(false);
  const generation = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const schema = schemas.find(value => value.kind === kind);
  const dirty = !!schema && page !== null && !loading && (reason.trim() !== '' || JSON.stringify(values) !== JSON.stringify(formValues(schema, item)));
  const mayLeaveForm = () => !dirty || pending !== null || window.confirm('توجد تعديلات لم تُحفظ. هل تريد تركها والانتقال؟');

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty && !pending) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, pending]);

  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    async function init() {
      if (!isBackendEnabled()) throw new Error('إدارة المحتوى تتطلب اتصالًا فعليًا بالخادم.');
      const [session, response] = await Promise.all([apiClient<{id: string; role: string}>('/api/v1/admin/session/', {signal: controller.signal}), contentSchema(controller.signal)]);
      if (!active.current || controller.signal.aborted) return;
      if (session.role !== 'system_owner') throw new Error('هذه الصفحة تتطلب صلاحية مالك النظام الحالية.');
      const key = `sokoun-content-intent:${session.id}`;
      setSchemas(response.catalogs); setJournal(key);
      setCanEdit(response.can_edit === true); setBlockingReason(response.blocking_reason);
      let initialKind = response.catalogs[0].kind;
      try {
        const saved = sessionStorage.getItem(key);
        if (saved) {
          const intent: ContentIntent = JSON.parse(saved);
          if (!/^[a-f0-9-]{36}$/i.test(intent.key) || !response.catalogs.some(c => c.kind === intent.kind) || !(intent.identity === null || typeof intent.identity === 'string')) throw new Error('invalid journal');
          setPending(intent); setKind(intent.kind);
          initialKind = intent.kind;
        }
      } catch { setStorageFailed(true); throw new Error('تعذرت قراءة سجل الحفظ المحلي. راجع المحتوى المسجل قبل إجراء تعديل جديد.'); }
      await load(response.catalogs.find(value => value.kind === initialKind)!);
    }
    void init().catch(e => { if (active.current && !controller.signal.aborted) setError(e.message); }).finally(() => {if (active.current && !controller.signal.aborted) setLoading(false);});
    return () => { active.current = false; controller.abort(); abort.current?.abort(); };
  }, []);

  async function load(target: ContentSchema, pageNumber = 1, identity?: string | null) {
    const epoch = ++generation.current;
    abort.current?.abort(); const controller = new AbortController(); abort.current = controller;
    setLoading(true); setError('');
    try {
      const result = await contentList(target.kind, pageNumber, controller.signal);
      const id = identity === undefined ? result.results[0]?.id : identity;
      const selected = id ? await contentDetail(target.kind, id, controller.signal) : null;
      if (!active.current || controller.signal.aborted || epoch !== generation.current) return;
      setKind(target.kind); setPage(result); setItem(selected); setValues(formValues(target, selected)); setReason('');
    } catch (e) {if (active.current && !controller.signal.aborted && epoch === generation.current) setError(e instanceof Error ? e.message : 'تعذر تحميل المحتوى.');}
    finally {if (active.current && !controller.signal.aborted && epoch === generation.current) setLoading(false);}
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!schema || pending || running.current || loading || storageFailed || !journal || !canEdit || !item && schema.allow_create === false) return;
    running.current = true; setBusy(true); setError(''); setNotice('');
    let attempted = false;
    try {
      const intent: ContentIntent = {key: crypto.randomUUID(), kind, identity: item?.id ?? null};
      sessionStorage.setItem(journal, JSON.stringify(intent)); setPending(intent);
      const payload = {...values};
      for (const field of schema.fields) {
        if (field.type === 'datetime') payload[field.name] = values[field.name] ? new Date(String(values[field.name])).toISOString() : null;
        if (['date', 'decimal'].includes(field.type) && values[field.name] === '') payload[field.name] = null;
        if (field.type === 'integer' && field.nullable && values[field.name] === '') payload[field.name] = null;
      }
      attempted = true;
      const result = await saveContent(intent, item?.revision ?? 0, payload, reason);
      if (!active.current) return;
      const versionConfirmed = schema.revision_type === 'opaque'
        ? typeof result.revision === 'string' && !!result.revision && result.revision !== item?.revision
        : typeof result.revision === 'number' && result.revision === Number(item?.revision ?? 0) + 1;
      if (!result.id || (item && result.id !== item.id) || !versionConfirmed) throw new Error('لم تؤكد الاستجابة إصدار المحتوى المحفوظ.');
      sessionStorage.removeItem(journal); setPending(null); setNotice('تم حفظ المحتوى وإصداره.');
      await load(schema, page?.page ?? 1, result.id);
    } catch (e) {
      if (active.current) {
        if (e instanceof ApiError && e.status < 500) { sessionStorage.removeItem(journal); setPending(null); }
        if (!attempted) setStorageFailed(true);
        setError(e instanceof Error ? e.message : 'لم تتأكد نتيجة الحفظ.');
      }
    } finally { running.current = false; if (active.current) setBusy(false); }
  }
  async function recover() {
    if (!pending || running.current) return;
    running.current = true; setBusy(true); setError('');
    try {
      const original = pending;
      const result = await recoverContent(original);
      if (!active.current) return;
      if (!['confirmed', 'absent_final'].includes(result.status)) throw new Error('النتيجة ما زالت معلقة.');
      sessionStorage.removeItem(journal); setPending(null);
      setNotice(result.status === 'confirmed' ? 'استعيدت نتيجة الحفظ الأصلية.' : 'لم يُنفذ الحفظ السابق. راجع البيانات قبل حفظ جديد.');
      const target = schemas.find(value => value.kind === original.kind)!;
      await load(target, 1, result.receipt?.id ?? original.identity);
    } catch (e) {if (active.current) setError(e instanceof Error ? e.message : 'تعذر استرجاع نتيجة الحفظ.');}
    finally {running.current = false; if (active.current) setBusy(false);}
  }
  const disabled = busy || loading || pending !== null || storageFailed;
  const fatal = !loading && !schemas.length && !!error;
  return <div className="admin-page">
    <Header
      title="محتوى التطبيق والإعدادات"
      subtitle="تحديث المحتوى والكتالوجات المعتمدة. كل حفظ يُصدر نسخة جديدة ويُبقي السابقة في سجل التغيير."
      actions={schemas.length > 0 ? <AdminLink className="ui-btn" href="/roles"><ShieldCheck aria-hidden size={16} />الأدوار والصلاحيات</AdminLink> : undefined}
    />
    <div className="admin-page-body">
    {error && !fatal && <Notice tone="error" role="alert">{error}</Notice>}
    {fatal && <div className="ui-panel" role="alert"><Empty tone="error" icon={Library} title="تعذّر فتح إدارة المحتوى" description={error} /></div>}
    {notice && <Notice tone="success" role="status">{notice}</Notice>}
    {!canEdit && blockingReason && <Notice tone="warning" role="status" action={<AdminLink className="ui-btn ui-btn-sm" href="/security">أمان الحساب</AdminLink>}>{blockingReason}</Notice>}
    {pending && <Notice tone="warning" title="عملية حفظ لم تتأكد نتيجتها" action={<button type="button" className="ui-btn ui-btn-sm ui-btn-primary" disabled={busy} onClick={() => void recover()}>استعادة نتيجة الحفظ</button>}>استعلم عنها قبل أي تعديل آخر.</Notice>}
    {schemas.length > 0 && <nav aria-label="مجموعات المحتوى" className="ui-chips">{schemas.map(target => <button type="button" key={target.kind} className="ui-chip" aria-pressed={kind === target.kind} disabled={disabled} onClick={() => {if (mayLeaveForm()) {setNotice(''); void load(target);}}}>{target.label}</button>)}</nav>}
    {loading && !page && <div className="ui-panel"><SkeletonRows rows={4} label="جارٍ تحميل المحتوى…" /></div>}
    {schema && page && <div className="ui-grid-side">
      <Panel title={schema.label} description={`${page.count} عنصر`} icon={Library} bodyClassName="none" clip aria-busy={loading}
        actions={<button type="button" className="ui-btn ui-btn-sm" disabled={disabled || !canEdit || schema.allow_create === false} onClick={() => {if (mayLeaveForm()) {setItem(null); setValues(formValues(schema, null)); setReason(''); setNotice('');}}}><FilePlus2 aria-hidden size={15} />إضافة</button>}
        footer={<div className="ui-pager"><span>الصفحة <strong>{page.page}</strong> من <strong>{page.total_pages}</strong></span><div className="ui-actions">
          <button type="button" className="ui-btn ui-btn-sm ui-btn-ghost" disabled={busy} onClick={() => {if (mayLeaveForm()) void load(schema, page.page, item?.id ?? null);}}>تحديث</button>
          <button type="button" className="ui-btn ui-btn-sm" disabled={disabled || page.page <= 1} onClick={() => {if (mayLeaveForm()) void load(schema, page.page - 1);}}>السابق</button>
          <button type="button" className="ui-btn ui-btn-sm" disabled={disabled || page.page >= page.total_pages} onClick={() => {if (mayLeaveForm()) void load(schema, page.page + 1);}}>التالي</button>
        </div></div>}>
        {!page.results.length ? <Empty icon={Library} title="لا يوجد محتوى" description="أضف أول عنصر في هذه المجموعة." />
          : <div className="ui-list" role="list">{page.results.map(row => <div key={row.id} role="listitem" style={{ padding: 0 }}>
            <button type="button" className="ui-select-row" disabled={disabled} aria-pressed={item?.id === row.id} onClick={() => {if (mayLeaveForm()) void load(schema, page.page, row.id);}}>
              <span className="ui-list-title">{contentTitle(row)}{(row.values.active === false || row.values.is_active === false) && <span className="ui-badge is-neutral" style={{ marginInlineStart: '.4rem' }}>متوقف</span>}</span>
              <span className="ui-list-sub" dir="ltr" style={{ textAlign: 'right' }}>{row.id}</span>
            </button>
          </div>)}</div>}
      </Panel>
      <Panel title={item ? contentTitle(item) : 'محتوى جديد'} description={item ? `النسخة ${item.revision}` : 'سيُنشأ عند الحفظ.'} aria-busy={loading}>
        <div className="ui-grid" style={{ gap: '1.25rem' }}>
        {schema.guidance && <Notice tone="info"><span style={{ whiteSpace: 'pre-wrap' }}>{schema.guidance}</span></Notice>}
        <form onSubmit={save} className="ui-grid" style={{ gap: '1.1rem' }}>
          <ContentFields fields={schema.fields} values={values} labels={item?.relation_labels} existing={item !== null} disabled={disabled || !canEdit || !item && schema.allow_create === false} change={(name, value) => setValues(old => ({...old, [name]: value}))} />
          <label className="ui-field"><span className="ui-label">سبب التغيير <small>(يظهر في سجل التغيير)</small></span><textarea className="ui-textarea" rows={2} required maxLength={500} disabled={disabled} value={reason} onChange={e => setReason(e.target.value)} /></label>
          <div className="ui-actions"><button className="ui-btn ui-btn-primary" disabled={disabled || !canEdit || !reason.trim() || !item && schema.allow_create === false}>{busy ? <span className="ui-spin" aria-hidden /> : null}{busy ? 'جارٍ الحفظ…' : 'حفظ المحتوى'}</button>{dirty && <span className="ui-help">توجد تعديلات لم تُحفظ.</span>}</div>
        </form>
        {!!item?.history?.length && <section className="ui-grid" style={{ gap: '.6rem' }}>
          <h3 className="ui-label" style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}><History aria-hidden size={15} />سجل التغيير</h3>
          {item.history.map(event => <details key={event.revision} className="ui-details"><summary>النسخة {event.revision} — {event.reason}</summary>
            <p className="ui-help">{formatDateTime(event.created_at)}</p>
            <dl className="ui-kv">{schema.fields.filter(field => event.before.values?.[field.name] !== event.after.values[field.name]).map(field => <div key={field.name} style={{ display: 'grid', gap: '.25rem' }}><dt>{field.label}</dt><dd style={{ textAlign: 'start', fontWeight: 500, whiteSpace: 'pre-wrap' }}><span className="ui-tone-error">قبل:</span> {String(event.before.values?.[field.name] ?? '—')}<br /><span className="ui-tone-success">بعد:</span> {String(event.after.values[field.name] ?? '—')}</dd></div>)}</dl>
          </details>)}
        </section>}
        </div>
      </Panel>
    </div>}
    </div>
  </div>;
}

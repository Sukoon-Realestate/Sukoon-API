'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import { Header } from '../layout/Header';
import { reviewList, reviewDetail, decideTour, TourReview, ReviewPage } from '../../lib/api/tour-review';
import { TourPreviewButton } from './TourPreviewButton';
import { ApiError } from '../../lib/api/client';

const label: Record<string, string> = { pending: 'بانتظار المراجعة', approved: 'معتمد', rejected: 'مرفوض', ready: 'جاهز', panorama_360: 'جولة بانورامية', model_3d: 'جولة ثلاثية الأبعاد' };
const STATE_TONE: Record<string, string> = { pending: 'is-warning', approved: 'is-success', rejected: 'is-error', ready: 'is-success' };
export default function TourReviewPage() {
  const [state, setState] = useState('pending');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ReviewPage | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<TourReview | null>(null);
  const load = useCallback(async (signal?: AbortSignal) => {
    try { const value = await reviewList(state, page, signal); if (!signal?.aborted) setResult(value); }
    catch (failure) { if (!signal?.aborted) setError(failure instanceof Error ? failure.message : 'تعذّر تحميل المراجعات.'); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [state, page]);
  const prepareLoad = () => { setLoading(true); setError(''); };
  const reload = () => { prepareLoad(); return load(); };
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) return load(controller.signal);
    });
    return () => controller.abort();
  }, [load]);
  const changePage = (next: number) => { prepareLoad(); setPage(next); setSelected(null); };
  return <div className="admin-page">
    <Header title="مراجعة الجولات" subtitle="راجع الإصدار والمخرجات ونطاق الغرف قبل القرار. اعتماد الجولة لا يغيّر حالة مراجعة إعلان العقار."
      onRefresh={() => void reload()} refreshing={loading} />
    <div className="admin-page-body">
      {error && <div className="ui-notice is-error" role="alert"><div><strong>تعذّر تحميل المراجعات</strong>{error}</div><button type="button" className="ui-btn ui-btn-sm" disabled={loading} onClick={() => void reload()}>إعادة المحاولة</button></div>}
      <div className="ui-grid-side">
        <section className="ui-panel is-clip" aria-busy={loading}>
          <div className="ui-panel-head is-divided">
            <div><h2 className="ui-panel-title">الإصدارات</h2><p className="ui-panel-desc">{result ? `عدد الإصدارات: ${result.count}` : 'جارٍ قراءة القائمة'}</p></div>
            <label className="ui-field" style={{ minWidth: '9.5rem' }}><span className="sr-only">الحالة</span><select className="ui-select" value={state} disabled={loading} onChange={e => { prepareLoad(); setState(e.target.value); setPage(1); setSelected(null); }}>{['pending', 'approved', 'rejected', 'all'].map(value => <option key={value} value={value}>{label[value] || 'كل المراجعات'}</option>)}</select></label>
          </div>
          {loading && <p role="status" className="ui-loading"><span className="ui-spin" aria-hidden />جارٍ التحميل…</p>}
          {!loading && result && (result.items.length === 0
            ? <div className="ui-empty"><strong>لا توجد إصدارات في هذه القائمة.</strong><p>اختر حالة أخرى أو حدّث القائمة لاحقًا.</p></div>
            : <ul className="ui-list">{result.items.map(item => <li key={item.id} style={{ padding: 0 }}>
              <button type="button" className="ui-select-row" aria-pressed={selected?.id === item.id} onClick={() => setSelected(item)}>
                <span className="ui-list-title">{item.title || 'جولة عقار'}</span>
                <span className="ui-list-sub">{label[item.kind] || item.kind} · الإصدار {item.draft_version}</span>
                <span><span className={`ui-badge is-dot ${STATE_TONE[item.review_state] ?? 'is-neutral'}`}>{label[item.review_state] || item.review_state}</span></span>
              </button>
            </li>)}</ul>)}
          {result && (page > 1 || result.has_next) && <nav className="ui-pager" aria-label="صفحات المراجعات"><span>صفحة <strong>{page}</strong></span><div className="ui-actions">
            <button type="button" className="ui-btn ui-btn-sm" disabled={loading || page === 1} onClick={() => changePage(page - 1)}>السابق</button>
            <button type="button" className="ui-btn ui-btn-sm" disabled={loading || !result.has_next} onClick={() => changePage(page + 1)}>التالي</button>
          </div></nav>}
        </section>
        {selected ? <ReviewEditor key={selected.id} initial={selected} onSaved={reload} />
          : <div className="ui-panel"><div className="ui-empty"><span className="ui-empty-symbol" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" /><path d="M3 7.5 12 12l9-4.5M12 12v9" /></svg></span><h3>اختر إصدارًا للمراجعة</h3><p>افتح إصدارًا من القائمة لمعاينة الجولة وفحص تقرير المعالجة وتسجيل القرار.</p></div></div>}
      </div>
    </div>
  </div>;
}

export function ReviewEditor({ initial, onSaved }: { initial: TourReview; onSaved: () => Promise<void> }) {
  const [item, setItem] = useState(initial);
  const [reason, setReason] = useState('');
  const [publicReason, setPublicReason] = useState('');
  const [decision, setDecision] = useState('approved');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const intent = useRef<{ body: string; key: string } | null>(null);
  async function refresh() {
    setBusy(true); setError('');
    try { const value = await reviewDetail(item.id); setItem(value); if (value.review_state !== 'pending') setUncertain(false); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'تعذّر تحديث الإصدار.'); }
    finally { setBusy(false); }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (busy || !item.can_review) return;
    const body = JSON.stringify({ id: item.id, hash: item.source_hash, decision, reason, publicReason });
    if (!intent.current || intent.current.body !== body) intent.current = { body, key: crypto.randomUUID() };
    setBusy(true); setError(''); setUncertain(true);
    try {
      await decideTour(item, decision, reason, intent.current.key, publicReason);
      setItem(await reviewDetail(item.id)); setUncertain(false); await onSaved();
    } catch (failure) {
      if (failure instanceof ApiError && failure.status < 500 && ![408, 429].includes(failure.status)) setUncertain(false);
      setError(failure instanceof Error ? failure.message : 'تعذّر تأكيد القرار. حدّث الإصدار أو استعد نتيجة القرار نفسه.');
    }
    finally { setBusy(false); }
  }
  const locked = busy || uncertain || !item.can_review;
  return <section className="ui-panel" aria-busy={busy}>
    <div className="ui-panel-head is-divided">
      <div><h2 className="ui-panel-title">{item.title || 'جولة عقار'}</h2><p className="ui-panel-desc">{label[item.kind] || item.kind || 'جولة'} · الإصدار {item.draft_version}</p></div>
      <div className="ui-actions"><span className={`ui-badge is-dot ${STATE_TONE[item.review_state] ?? 'is-neutral'}`}>{label[item.review_state] || item.review_state}</span><button type="button" disabled={busy} className="ui-btn ui-btn-sm ui-btn-ghost" onClick={() => void refresh()}>تحديث الإصدار وسجل القرار</button></div>
    </div>
    <div className="ui-panel-body ui-grid" style={{ gap: '1.1rem' }}>
      <dl className="ui-facts">
        <div><dt>حالة الإصدار</dt><dd>{label[item.review_state] || item.review_state}</dd></div>
        <div><dt>المعالجة</dt><dd>{label[item.processing_state] || item.processing_state}</dd></div>
        <div><dt>المرحلة</dt><dd>{item.stage || '—'}</dd></div>
        <div><dt>نطاقات المعاينة</dt><dd>{item.variants.length}</dd></div>
      </dl>
      {item.variants.length > 0 && <div className="ui-grid" style={{ gap: '.5rem' }}>
        <h3 className="ui-label">نطاقات المعاينة</h3>
        <ul className="ui-list" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>{item.variants.map(variant => <li key={variant.id} style={{ alignItems: 'flex-start' }}>
          <span className="ui-list-main"><span className="ui-list-title">{variant.context === 'overview' ? 'المساحات العامة المسموحة' : variant.context}</span><span className="ui-list-sub">افحص ما يظهر في هذا النطاق قبل القرار.</span></span>
          <TourPreviewButton item={item} context={variant.context} />
        </li>)}</ul>
      </div>}
      <details className="ui-details"><summary>تقرير المعالجة</summary><pre className="ui-code">{JSON.stringify(item.report, null, 2)}</pre></details>
      {!item.can_review && <p className="ui-notice is-warning" role="status">{item.review_blocker || 'لا يمكن مراجعة هذا الإصدار الآن.'}</p>}
      <form onSubmit={submit} className="ui-grid" style={{ gap: '.9rem', paddingTop: '1rem', borderTop: '1px solid var(--line)' }}>
        <label className="ui-field"><span className="ui-label">القرار</span><select className="ui-select" disabled={locked} value={decision} onChange={e => setDecision(e.target.value)}><option value="approved">اعتماد المخرجات بعد فحصها</option><option value="rejected">رفض مع سبب التصحيح</option></select></label>
        <label className="ui-field"><span className="ui-label">توثيق المراجعة الداخلي <small>للموظفين فقط</small></span><textarea className="ui-textarea" rows={3} required maxLength={4000} value={reason} disabled={locked} onChange={e => setReason(e.target.value)} /></label>
        {decision === 'rejected' && <label className="ui-field"><span className="ui-label">سبب التصحيح الظاهر للمالك</span><textarea className="ui-textarea" rows={3} required maxLength={2000} value={publicReason} disabled={locked} onChange={e => setPublicReason(e.target.value)} /></label>}
        {error && <p className="ui-notice is-error" role="alert">{error}</p>}
        <div className="ui-actions"><button className={`ui-btn ${decision === 'rejected' && !uncertain ? 'ui-btn-danger-solid' : 'ui-btn-primary'}`} disabled={busy || !item.can_review}>{uncertain ? 'استعادة نتيجة القرار نفسه' : 'حفظ القرار لهذا الإصدار'}</button></div>
      </form>
      {item.history.length > 0 && <div className="ui-grid" style={{ gap: '.6rem' }}>
        <h3 className="ui-label">سجل القرارات</h3>
        <ol className="ui-timeline">{item.history.map((event, index) => <li key={`${event.created_at}:${index}`}>
          <div className="ui-timeline-title">{label[event.decision] || event.decision}</div>
          {event.reason && <p style={{ fontSize: 13 }}>{event.reason}</p>}
          {event.public_reason && <p className="ui-help">الظاهر للمالك: {event.public_reason}</p>}
          <time className="ui-timeline-meta">{new Date(event.created_at).toLocaleString('ar-EG-u-nu-latn')}</time>
        </li>)}</ol>
      </div>}
    </div>
  </section>;
}

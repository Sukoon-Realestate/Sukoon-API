'use client';

import { Header } from '@/components/layout/Header';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiClient } from '../../lib/api/client';
import { Challenge, verifyReview } from '../../lib/api/security';
import { UserRoundMinus, History, RefreshCw, ShieldAlert } from 'lucide-react';
import { Empty, Notice, Panel, SkeletonRows, StatusPill, formatDateTime } from '../admin/ui';
import { canReviewClosure, ClosureDecision, ClosureRequest, closureChallenge, closureDecide, closureDetail, closureQueue, closureRecover } from '../../lib/api/account-closure';

const statusTone = (status?: string) => status === 'completed' ? 'success' : status === 'rejected' ? 'error' : status === 'withdrawn' ? 'neutral' : 'warning';
const blockerCount = (count: number) => !count ? 'بلا موانع حالية' : count === 1 ? 'مانع واحد قائم' : count === 2 ? 'مانعان قائمان' : `${count} موانع قائمة`;
const labels: Record<string, string> = {in_review: 'قيد المراجعة', awaiting_settlement: 'بانتظار تسوية الموانع', withdrawn: 'سُحب الطلب', rejected: 'رُفض الطلب', completed: 'اكتمل الحذف', requested: 'تقديم الطلب'};

function Decision({ id, onSaved }: { id: string; onSaved: () => void }) {
  const [item, setItem] = useState<ClosureRequest | null>(null);
  const [body, setBody] = useState<ClosureDecision>({expected_revision: 0, decision: 'wait', reason: ''});
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [storageKey, setStorageKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef(true);
  const running = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const load = useCallback(() => {
    abort.current?.abort();
    const controller = new AbortController(); abort.current = controller;
    return Promise.all([closureDetail(id, controller.signal), apiClient<{id: string}>('/api/v1/admin/session/', {signal: controller.signal})]).then(([value, session]) => {
    if (!active.current || controller.signal.aborted) return;
    const key = `account-closure:${session.id}:${id}`;
    setItem(value); setBody({expected_revision: value.revision, decision: 'wait', reason: ''});
    setStorageKey(key); setPending(sessionStorage.getItem(key)); setChallenge(null); setCode('');
      setError('');

    }).catch(failure => { if (!controller.signal.aborted) throw failure; });
  }, [id]);
  useEffect(() => { active.current = true; void load().catch(e => {if (active.current) setError(e.message);}); return () => {active.current = false; abort.current?.abort();}; }, [load]);
  const change = (patch: Partial<ClosureDecision>) => {setBody(value => ({...value, ...patch})); setChallenge(null); setCode('');};
  async function recover() {
    if (!pending || running.current) return;
    running.current = true; setBusy(true); setError('');
    try {
      const result = await closureRecover(id, pending);
      if (!active.current) return;
      if (result.state !== 'confirmed' && result.state !== 'absent_final') throw new Error('النتيجة ما زالت معلقة.');
      sessionStorage.removeItem(storageKey); setPending(null); await load(); onSaved();
    } catch (e) { if (active.current) setError(e instanceof Error ? e.message : 'تعذر الاستعلام.'); }
    finally {running.current = false; if (active.current) setBusy(false);}
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (!item?.active || pending || running.current || !storageKey) return;
    running.current = true; setBusy(true); setError('');
    try {
      if (!challenge) {
        const next = await closureChallenge(item, body); if (active.current) setChallenge(next);
      } else {
        if (Date.parse(challenge.expires_at) <= Date.now()) throw new Error('انتهى التحقق. راجع القرار وابدأ تحققًا جديدًا.');
        const proof = await verifyReview(challenge.id, code);
        if (!active.current) return;
        setCode(''); const key = crypto.randomUUID(); sessionStorage.setItem(storageKey, key); setPending(key);
        const saved = await closureDecide(id, body, proof.proof, key);
        if (!active.current) return;
        if (saved.id !== id || saved.revision <= item.revision) throw new Error('لم تؤكد استجابة الخادم حفظ القرار.');
        sessionStorage.removeItem(storageKey); setPending(null); await load(); onSaved();
      }
    } catch (e) {if (active.current) {setError(e instanceof Error ? e.message : 'تعذر تأكيد القرار.'); setChallenge(null); setCode('');}}
    finally {running.current = false; if (active.current) setBusy(false);}
  }
  return <Panel title={item?.account_name ?? 'طلب حذف الحساب'} icon={UserRoundMinus}
    description={item?.reason || undefined}
    actions={<div className="ui-actions">{item && <StatusPill value={labels[item.status]} tone={statusTone(item.status)} />}<button type="button" className="ui-btn ui-btn-sm ui-btn-ghost" disabled={busy} onClick={() => void load().catch(e => setError(e.message))}><RefreshCw aria-hidden size={14} />تحديث الحالة</button></div>}>
    <div className="ui-grid" style={{ gap: '1.1rem' }}>
    {error && <Notice tone="error" role="alert">{error}</Notice>}
    {pending && <Notice tone="warning" role="status" action={<button type="button" className="ui-btn ui-btn-sm ui-btn-primary" disabled={busy} onClick={() => void recover()}>استعادة نتيجة القرار</button>}>لم تتأكد نتيجة القرار السابق. استعلم قبل اتخاذ إجراء آخر.</Notice>}
    {!item && !error && <SkeletonRows rows={3} />}
    {item && <>
      {item.erasure_pending && <Notice tone="info" role="status">أُزيلت بيانات الملف. حذف ملفات الوسائط غير المرتبطة بسجلات مطلوبة ما زال قيد التنفيذ.</Notice>}
      <div className="ui-grid" style={{ gap: '.5rem' }}>
        <h3 className="ui-label" style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}><ShieldAlert aria-hidden size={15} />الموانع الحالية</h3>
        {item.blockers.length ? <ul className="ui-list" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>{item.blockers.map(b => <li key={b.code}><span className="ui-list-main"><span className="ui-list-title">{b.label}</span></span><span className="ui-badge is-warning">{b.count}</span></li>)}</ul>
          : <p className="ui-notice is-success">لا توجد موانع حالية. يعيد الخادم الفحص عند حسم الطلب.</p>}
        <p className="ui-help">إتمام الحذف يغلق الدخول ويحذف بيانات الملف غير اللازمة. تظل سجلات العقود والمال والتدقيق المطلوبة محفوظة بصلاحياتها.</p>
      </div>
      {item.active && <form onSubmit={submit} className="ui-grid" style={{ gap: '.9rem', paddingTop: '1rem', borderTop: '1px solid var(--line)' }}>
        <fieldset className="ui-options" disabled={busy || !!pending} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} aria-label="القرار">
          {([['wait', 'انتظار تسوية الموانع', 'يبقى الطلب مفتوحًا حتى تُحل الموانع.'], ['reject', 'رفض بسبب', 'يُغلق الطلب ويُبلَّغ المستخدم بالسبب.'], ['complete', 'إتمام الحذف', item.blockers.length ? 'غير متاح مع وجود موانع.' : 'إجراء نهائي لا يمكن التراجع عنه.']] as const).map(([value, label, hint]) =>
            <label key={value} className="ui-option"><input type="radio" name="closure-decision" value={value} checked={body.decision === value} disabled={value === 'complete' && !!item.blockers.length} onChange={() => change({decision: value})} /><span><strong>{label}</strong><small>{hint}</small></span></label>)}
        </fieldset>
        <label className="ui-field"><span className="ui-label">السبب الظاهر للمستخدم</span><textarea className="ui-textarea" rows={3} disabled={busy || !!pending} required maxLength={2000} value={body.reason} onChange={e => change({reason: e.target.value})} /></label>
        {challenge && <label className="ui-field" style={{ maxWidth: '18rem' }}><span className="ui-label">رمز تطبيق التحقق</span><input className="ui-input" dir="ltr" autoComplete="one-time-code" inputMode="numeric" required minLength={6} maxLength={6} disabled={busy} value={code} onChange={e => setCode(e.target.value)} /></label>}
        <div className="ui-actions"><button className={`ui-btn ${body.decision === 'complete' ? 'ui-btn-danger-solid' : 'ui-btn-primary'}`} disabled={busy || !!pending || (body.decision === 'complete' && !!item.blockers.length)}>{busy ? 'جارٍ التحقق…' : challenge ? 'تأكيد القرار' : 'التحقق من القرار'}</button></div>
      </form>}
      {item.history.length > 0 && <details className="ui-details"><summary style={{ gap: '.4rem' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}><History aria-hidden size={15} />سجل الطلب ({item.history.length})</span></summary>
        <ol className="ui-timeline" style={{ paddingTop: '.5rem' }}>{item.history.map(row => <li key={row.revision}><div className="ui-timeline-title">{labels[row.action] || row.action}</div>{row.reason && <p style={{ fontSize: 13 }}>{row.reason}</p>}<time className="ui-timeline-meta">{formatDateTime(row.at)}</time></li>)}</ol>
      </details>}
    </>}
    </div>
  </Panel>;
}

function ClosureReviewContent() {
  const query = useSearchParams();
  const [rows, setRows] = useState<ClosureRequest[]>([]);
  const [page, setPage] = useState(1); const [pages, setPages] = useState(1);
  const [history, setHistory] = useState(false); const [selected, setSelected] = useState(query.get('request') || '');
  const [revision, setRevision] = useState(0); const [error, setError] = useState(''); const [loadedKey, setLoadedKey] = useState('');
  const queryKey = JSON.stringify([page, history, revision]);
  const busy = loadedKey !== queryKey;
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const session = await apiClient<{role: string}>('/api/v1/admin/session/', {signal: controller.signal});
      if (!canReviewClosure(session.role)) throw new Error('مراجعة حذف الحساب تحتاج صلاحيتها المستقلة.');
      const result = await closureQueue(page, history, controller.signal);
      if (!controller.signal.aborted) {setRows(result.results); setPages(result.total_pages); setError('');}
    })().catch(e => {if (!controller.signal.aborted) {setRows([]); setError(e.message);}}).finally(() => {if (!controller.signal.aborted) setLoadedKey(queryKey);});
    return () => controller.abort();
  }, [page, history, revision, queryKey]);
  return <div className="admin-page">
    <Header title="مراجعة حذف الحساب" subtitle="طلب واحد لكل حساب، بمراجعة مستقلة وفحص الالتزامات قبل القرار النهائي."
      onRefresh={() => setRevision(value => value + 1)} refreshing={busy} />
    <div className="admin-page-body">
    {!busy && error && <Notice tone="error" role="alert">{error}</Notice>}
    <div className="ui-grid-side">
      <Panel title="الطلبات" icon={UserRoundMinus} bodyClassName="none" clip
        actions={<label className="ui-check" style={{ fontSize: 12.5 }}><input type="checkbox" checked={history} onChange={e => {setHistory(e.target.checked); setPage(1);}} />الطلبات السابقة</label>}
        footer={pages > 1 ? <nav className="ui-pager" aria-label="صفحات الطلبات"><span>الصفحة <strong>{page}</strong> من <strong>{pages}</strong></span><div className="ui-actions">
          <button type="button" className="ui-btn ui-btn-sm" disabled={busy || page <= 1} onClick={() => setPage(p => p - 1)}>السابق</button>
          <button type="button" className="ui-btn ui-btn-sm" disabled={busy || page >= pages} onClick={() => setPage(p => p + 1)}>التالي</button>
        </div></nav> : undefined}>
        {busy ? <SkeletonRows rows={4} label="جارٍ التحميل…" /> : error && !rows.length ? <Empty tone="error" icon={UserRoundMinus} title="القائمة غير متاحة" description="أعد التحميل بعد عودة الاتصال." /> : !rows.length ? <Empty icon={UserRoundMinus} title="لا توجد طلبات" description={history ? 'لا توجد طلبات سابقة.' : 'لا توجد طلبات حذف بانتظار المراجعة.'} />
          : <div className="ui-list" role="list">{rows.map(row => <div key={row.id} role="listitem" style={{ padding: 0 }}>
            <button type="button" className="ui-select-row" aria-pressed={selected === row.id} onClick={() => {setSelected(row.id); const url = new URL(window.location.href); url.searchParams.set("request", row.id); window.history.replaceState(null, "", url);}}>
              <span className="ui-list-title">{row.account_name}</span>
              <span className="ui-list-sub">{blockerCount(row.blockers.length)}</span>
              <span><StatusPill value={labels[row.status]} tone={statusTone(row.status)} /></span>
            </button>
          </div>)}</div>}
      </Panel>
      {selected ? <Decision key={selected} id={selected} onSaved={() => setRevision(value => value + 1)} />
        : <div className="ui-panel"><Empty icon={UserRoundMinus} title="اختر طلبًا" description="افتح طلبًا من القائمة لعرض الموانع وتسجيل القرار." /></div>}
    </div>
    </div>
  </div>;
}

export default function ClosureReview() { return <Suspense fallback={<div className="admin-page"><div className="admin-state" role="status"><span className="ui-spin" aria-hidden />جارٍ التحميل…</div></div>}><ClosureReviewContent /></Suspense>; }

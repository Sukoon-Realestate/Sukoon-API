'use client';

import { useEffect, useState } from 'react';
import { Header } from '../layout/Header';
import { useAuth } from '../../context/AuthContext';
import { canOpenAdminPath } from '../../lib/admin-access';
import { money, type PayoutPage } from '../../lib/api/payouts';
import { fetchRefunds, fetchRefund, prepareRefund, respondRefund, reconcileRefund, refundStatus, type RefundReview, type RefundApproval } from '../../lib/api/refunds';
import { RefundApprovalForm } from './RefundApprovalForm';
import { Undo2 } from 'lucide-react';
import { Empty, Notice, Panel, SkeletonRows, StatusPill, formatDateTime } from '../admin/ui';

const historyLabels: Record<string, string> = { requested: 'طُلب الاسترداد', approved: 'اعتُمد الطلب', rejected: 'رُفض الطلب', authorized: 'اعتُمد الإرسال', submitted: 'أُرسلت المحاولة', review: 'تحتاج إلى متابعة', reauthorized: 'سُجل اعتماد جديد للمحاولة غير المرسلة', succeeded: 'تأكد الاسترداد', failed: 'تأكد فشل المحاولة', retried: 'اعتُمدت محاولة جديدة بعد فشل مؤكد' };

export default function RefundsPage() {
  const { user } = useAuth();
  return <RefundsWorkspace key={user?.id || 'signed-out'} />;
}

function RefundsWorkspace() {
  const { user } = useAuth();
  const canRead = canOpenAdminPath(user?.allowedPaths, '/financials/refunds');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<PayoutPage<RefundReview> | null>(null);
  const [review, setReview] = useState<RefundReview | null>(null);
  const [approval, setApproval] = useState<RefundApproval | null>(null);
  const [candidate, setCandidate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    void fetchRefunds(page, controller.signal).then(value => { if (!controller.signal.aborted) setRows(value); }).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'تعذّر تحميل الاسترداد.'); });
    return () => controller.abort();
  }, [page, canRead]);
  async function perform(command: () => Promise<void>) {
    if (busy) return; setBusy(true); setError(''); setFresh(false);
    try { await command(); setFresh(true); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'تعذّر تأكيد النتيجة؛ حدّث السجل الأصلي.'); }
    finally { setBusy(false); }
  }
  async function reload(id?: string) {
    const [list, item] = await Promise.all([fetchRefunds(page), id ? fetchRefund(id) : Promise.resolve(null)]);
    setRows(list); setReview(item); setApproval(null); setCandidate(''); setFresh(true);
  }
  async function decision(action: 'approve' | 'reject') {
    if (!review) return;
    await respondRefund(review, action, crypto.randomUUID()); await reload(review.resource.id);
  }
  const locked = busy || !!approval;
  const toneOfRefund = (status?: string | null) => status === 'succeeded' ? 'success' : status === 'failed' || status === 'rejected' ? 'error' : status === 'approved' ? 'info' : 'warning';
  return <div className="admin-page">
    <Header
      title="الاسترداد"
      subtitle="راجع طلب الاسترداد ثم إذن إرساله. النتيجة النهائية تأتي من تأكيد المزود للمحاولة الأصلية."
      onRefresh={canRead ? () => { if (!locked) void perform(() => reload(review?.resource.id)); } : undefined}
      refreshing={busy}
    />
    <div className="admin-page-body">
    {!canRead ? <Notice tone="error" role="alert" title="لا تملك صلاحية هذه المتابعة">تحتاج إلى صلاحية الاسترداد أو مطابقة العمليات.</Notice> : <>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      {approval && <RefundApprovalForm key={approval.command.request_key} value={approval} onSaved={() => reload(approval.review.resource.id)} onCancel={() => setApproval(null)} />}
      <div className={review ? 'ui-grid-side' : 'ui-grid'}>
        <Panel title="طلبات الاسترداد" icon={Undo2} bodyClassName="none" clip
          footer={rows && rows.total_pages > 1 ? <nav className="ui-pager" aria-label="صفحات الاسترداد"><span>الصفحة <strong>{page}</strong> من <strong>{rows.total_pages}</strong></span><div className="ui-actions">
            <button type="button" className="ui-btn ui-btn-sm" disabled={page <= 1 || locked} onClick={() => setPage(value => value - 1)}>السابق</button>
            <button type="button" className="ui-btn ui-btn-sm" disabled={page >= rows.total_pages || locked} onClick={() => setPage(value => value + 1)}>التالي</button>
          </div></nav> : undefined}>
          {!rows ? (error ? <Empty tone="error" icon={Undo2} title="الطلبات غير متاحة" description="ستظهر طلبات الاسترداد بعد نجاح التحميل." /> : <SkeletonRows rows={4} label="جارٍ تحميل الطلبات…" />) : !rows.count ? <Empty icon={Undo2} title="لا توجد طلبات استرداد" description="ستظهر طلبات المستأجرين هنا فور تقديمها." />
            : <ul className="ui-list">{rows.results.map(row => <li key={row.resource.id} style={review?.resource.id === row.resource.id ? { background: 'var(--hover)' } : undefined}>
              <div className="ui-list-main"><span className="ui-list-title">{money(row.resource.amount)}</span><span className="ui-list-sub">{row.resource.reason || 'بدون سبب مسجل'}</span></div>
              <StatusPill value={refundStatus[row.resource.status] || 'تحتاج إلى مراجعة'} tone={toneOfRefund(row.resource.status)} />
              <button type="button" className="ui-btn ui-btn-sm" disabled={locked} aria-pressed={review?.resource.id === row.resource.id} onClick={() => void perform(async () => { setReview(await fetchRefund(row.resource.id)); setCandidate(''); })}>فتح</button>
            </li>)}</ul>}
        </Panel>

        {review && <Panel title="متابعة الاسترداد الأصلي" aria-label="مراجعة الاسترداد"
          actions={<StatusPill value={refundStatus[review.resource.status] || 'حالة تحتاج إلى تحديث'} tone={toneOfRefund(review.resource.status)} />}
          footer={<div className="ui-actions">
            {(['approve', 'reject'] as const).filter(action => review.allowed_actions.includes(action)).map(action => <button type="button" key={action} className={`ui-btn ${action === 'approve' ? 'ui-btn-primary' : 'ui-btn-danger'}`} disabled={busy || !fresh || !!approval} onClick={() => void perform(() => decision(action))}>{action === 'approve' ? 'اعتماد الطلب' : 'رفض الطلب'}</button>)}
            {review.can_execute && <button type="button" className="ui-btn ui-btn-primary" disabled={busy || !fresh || !!approval || !review.allowed_actions.includes('execute')} onClick={() => setApproval(prepareRefund(review, 'execute'))}>مراجعة إذن الإرسال</button>}
            {review.can_reauthorize && <button type="button" className="ui-btn" disabled={busy || !fresh || !!approval || !review.allowed_actions.includes('reauthorize')} onClick={() => setApproval(prepareRefund(review, 'reauthorize'))}>مراجعة اعتماد جديد للمحاولة غير المرسلة</button>}
            {review.can_retry && <button type="button" className="ui-btn ui-btn-warning" disabled={busy || !fresh || !!approval || !review.allowed_actions.includes('retry')} onClick={() => setApproval(prepareRefund(review, 'retry'))}>مراجعة محاولة جديدة بعد الفشل المؤكد</button>}
          </div>}>
          <div className="ui-grid" style={{ gap: '1rem' }}>
            <dl className="ui-kv">
              <div><dt>المبلغ</dt><dd>{money(review.resource.amount)}</dd></div>
              {review.instruction_status && <div><dt>حالة المحاولة</dt><dd>{refundStatus[review.instruction_status] || 'حالة المحاولة تحتاج إلى مراجعة'}</dd></div>}
              {review.resource.reason && <div><dt>السبب</dt><dd>{review.resource.reason}</dd></div>}
              <div><dt>الدفعة الأصلية</dt><dd dir="ltr" style={{ fontSize: 12 }}>{review.resource.payment_attempt_id}</dd></div>
              <div><dt>معرّف الطلب</dt><dd dir="ltr" style={{ fontSize: 12 }}>{review.resource.id}</dd></div>
              {review.provider_reference && <div><dt>مرجع المزود</dt><dd dir="ltr" style={{ fontSize: 12 }}>{review.provider_reference}</dd></div>}
            </dl>
            {review.blocking_reasons.map(reason => <Notice key={reason} tone="warning">{reason}</Notice>)}
            {review.resource.history.length > 0 && <ol className="ui-timeline">{review.resource.history.map((item, index) => <li key={`${item.occurred_at}:${index}`}>
              <div className="ui-timeline-title">{historyLabels[item.action] || 'تحديث الحالة'}</div><div className="ui-timeline-meta">{formatDateTime(item.occurred_at)}</div>
            </li>)}</ol>}
            {!!review.resource.attempts?.length && <details className="ui-details" aria-label="محاولات الاسترداد"><summary>محاولات الاسترداد ({review.resource.attempts.length})</summary><ul className="ui-list">{review.resource.attempts.map(item => <li key={item.id} style={{ paddingInline: 0 }}>
              <div className="ui-list-main"><span className="ui-list-title">{item.current ? 'المحاولة الحالية' : 'محاولة سابقة'} · {refundStatus[item.status] || 'تحتاج إلى مراجعة'}</span>
              <span className="ui-list-sub"><bdi dir="ltr">{item.id}</bdi>{item.retry_of && <> · تعيد محاولة <bdi dir="ltr">{item.retry_of}</bdi></>} · {formatDateTime(item.resolved_at || item.submitted_at || item.created_at)}</span></div>
            </li>)}</ul></details>}
            {review.allowed_actions.includes('reconcile') && <form className="ui-grid" style={{ gap: '.75rem' }} onSubmit={event => { event.preventDefault(); void perform(async () => { await reconcileRefund(review.resource.id, candidate || undefined); await reload(review.resource.id); }); }}>
              {!review.provider_reference && <label className="ui-field"><span className="ui-label">مرجع محاولة الاسترداد لدى المزود <small>(إن توفر)</small></span><input className="ui-input" dir="ltr" inputMode="numeric" pattern="[0-9]{1,18}" value={candidate} onChange={event => setCandidate(event.target.value)} disabled={busy} /><span className="ui-help">إدخال المرجع يستعلم عنه؛ لا يثبت النجاح قبل تطابق نتيجة المزود.</span></label>}
              <div><button className="ui-btn" disabled={locked}>استعلام عن نتيجة الاسترداد</button></div>
            </form>}
          </div>
        </Panel>}
      </div>
    </>}
    </div>
  </div>;
}

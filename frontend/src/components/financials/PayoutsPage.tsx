'use client';

import { useCallback, useEffect, useState } from 'react';
import { Header } from '../layout/Header';
import { useAuth } from '../../context/AuthContext';
import { canOpenAdminPath } from '../../lib/admin-access';
import { fetchPayableQueue, fetchPayoutQueue, fetchPayoutReview, preparePayout, prepareReauthorization, reconcilePayout, payoutStatus, money, type PayableRow, type PayoutRow, type PayoutReview, type PayoutPage, type PayoutApproval } from '../../lib/api/payouts';
import { PayoutApprovalForm } from './PayoutApprovalForm';
import { ArrowRightLeft, HandCoins, Wallet } from 'lucide-react';
import { Empty, Notice, Panel, SkeletonRows, StatusPill, formatDateTime } from '../admin/ui';

function Pager({ page, total, disabled, onChange, label }: { page: number; total: number; disabled: boolean; onChange: (page: number) => void; label: string }) {
  if (total <= 1) return null;
  return <nav className="ui-pager" aria-label={label}>
    <span>الصفحة <strong>{page}</strong> من <strong>{total}</strong></span>
    <div className="ui-actions">
      <button type="button" className="ui-btn ui-btn-sm" disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}>السابق</button>
      <button type="button" className="ui-btn ui-btn-sm" disabled={disabled || page >= total} onClick={() => onChange(page + 1)}>التالي</button>
    </div>
  </nav>;
}

const historyLabels: Record<string, string> = { approved: 'اعتُمد التحويل', submitted: 'أُرسلت المحاولة', held: 'تحتاج إلى متابعة', reauthorized: 'سُجل اعتماد جديد', retry_approved: 'اعتُمدت محاولة جديدة بعد فشل مؤكد', paid: 'تأكد التحويل' };

export default function PayoutsPage() {
  const { user } = useAuth();
  return <PayoutsWorkspace key={user?.id || 'signed-out'} />;
}

function PayoutsWorkspace() {
  const { user } = useAuth();
  const canRead = canOpenAdminPath(user?.allowedPaths, '/financials/payouts');
  const [page, setPage] = useState(1);
  const [queue, setQueue] = useState<PayoutPage<PayoutRow> | null>(null);
  const [payables, setPayables] = useState<PayoutPage<PayableRow> | null>(null);
  const [payablePage, setPayablePage] = useState(1);
  const [review, setReview] = useState<PayoutReview | null>(null);
  const [approval, setApproval] = useState<PayoutApproval | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(false);
  const load = useCallback((signal?: AbortSignal) =>
    Promise.all([fetchPayoutQueue(page, signal), fetchPayableQueue(payablePage, signal)]), [page, payablePage]);
  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    void load(controller.signal).then(([rows, balances]) => {
      if (!controller.signal.aborted) { setQueue(rows); setPayables(balances); setFresh(true); }
    }).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'تعذّر تحميل التحويلات.'); });
    return () => controller.abort();
  }, [canRead, load, user?.id]);
  async function perform(command: () => Promise<void>) {
    if (busy) return; setBusy(true); setError(''); setFresh(false);
    try { await command(); setFresh(true); }
    catch (failure) { setFresh(false); setError(failure instanceof Error ? failure.message : 'تعذّر تأكيد النتيجة. حدّث السجل الأصلي.'); }
    finally { setBusy(false); }
  }
  async function saved(id?: string) {
    const [rows, balances] = await load();
    setQueue(rows); setPayables(balances); setFresh(true);
    setReview(id ? await fetchPayoutReview(id) : null);
    setApproval(null);
  }
  const locked = busy || !!approval;
  return <div className="admin-page">
    <Header
      title="مستحقات الملاك والتحويلات"
      subtitle="الاستحقاق، واعتماد الصرف، وتأكيد التحويل حالات منفصلة. الاستعلام يتابع المحاولة الأصلية دون إرسالها مجددًا."
      onRefresh={canRead ? () => { if (!locked) void perform(() => saved(review?.resource.id)); } : undefined}
      refreshing={busy}
    />
    <div className="admin-page-body">
    {!canRead ? <Notice tone="error" role="alert" title="لا تملك صلاحية هذه المتابعة">تحتاج إلى صلاحية الصرف أو مطابقة العمليات.</Notice> : <>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      {approval && <PayoutApprovalForm key={approval.command.request_key} approval={approval} onSaved={saved} onCancel={() => setApproval(null)} />}
      {review && <Panel title="متابعة المحاولة الأصلية" icon={ArrowRightLeft} aria-label="مراجعة التحويل"
        actions={<StatusPill value={payoutStatus[review.instruction_status] || 'حالة غير معروفة تحتاج إلى تحديث'} tone={review.instruction_status === 'paid' || review.instruction_status === 'confirmed' ? 'success' : review.instruction_status === 'failed' ? 'error' : 'warning'} />}
        footer={<div className="ui-actions">
          {review.allowed_actions.includes('reconcile') && <button type="button" className="ui-btn ui-btn-primary" disabled={locked} onClick={() => void perform(async () => { await reconcilePayout(review.resource.id); await saved(review.resource.id); })}>استعلام عن نتيجة المحاولة</button>}
          {review.can_reauthorize && <button type="button" className="ui-btn" disabled={locked || !fresh || !review.allowed_actions.includes('reauthorize')} onClick={() => setApproval(prepareReauthorization(review))}>مراجعة اعتماد جديد للمحاولة غير المرسلة</button>}
          {review.can_retry && <button type="button" className="ui-btn ui-btn-warning" disabled={locked || !fresh || !review.allowed_actions.includes('retry')} onClick={() => setApproval(prepareReauthorization(review, true))}>مراجعة محاولة جديدة بعد الفشل المؤكد</button>}
          <button type="button" className="ui-btn ui-btn-ghost" disabled={locked} onClick={() => setReview(null)}>إغلاق</button>
        </div>}>
        <dl className="ui-kv">
          <div><dt>المستفيد</dt><dd>{review.resource.masked_beneficiary}</dd></div>
          <div><dt>المبلغ</dt><dd>{money(review.resource.amount)}</dd></div>
          <div><dt>معرّف التحويل</dt><dd dir="ltr" style={{ fontSize: 12 }}>{review.resource.id}</dd></div>
          {review.provider_reference && <div><dt>مرجع المزود</dt><dd dir="ltr" style={{ fontSize: 12 }}>{review.provider_reference}</dd></div>}
          {review.resource.reason && <div><dt>السبب</dt><dd>{review.resource.reason}</dd></div>}
        </dl>
        {review.reauthorize_reason && <div style={{ marginTop: '.9rem' }}><Notice tone="info">{review.reauthorize_reason}</Notice></div>}
        {review.resource.history.length > 0 && <ol className="ui-timeline" style={{ marginTop: '1.1rem' }}>{review.resource.history.map((event, index) => <li key={`${event.occurred_at}:${index}`}>
          <div className="ui-timeline-title">{historyLabels[event.action] || 'تحديث الحالة'}</div>
          <div className="ui-timeline-meta">{formatDateTime(event.occurred_at)}</div>
        </li>)}</ol>}
        {review.attempts.length > 0 && <details className="ui-details" style={{ marginTop: '1rem' }}><summary>المحاولات السابقة والحالية ({review.attempts.length})</summary><ul className="ui-list">{review.attempts.map(attempt => <li key={attempt.id} style={{ paddingInline: 0 }}>
          <div className="ui-list-main"><span className="ui-list-title">{attempt.current ? 'المحاولة الحالية' : 'محاولة سابقة'} · {payoutStatus[attempt.status] || 'تحتاج إلى مراجعة'}</span>
          <span className="ui-list-sub" dir="ltr" style={{ textAlign: 'right' }}>{attempt.provider_reference || 'لا يوجد مرجع مؤكد لدى المزود'} · {formatDateTime(attempt.created_at)}</span></div>
        </li>)}</ul></details>}
      </Panel>}
      <div className="ui-grid-2">
        <Panel title="سجل التحويلات" icon={Wallet} description="محاولات الصرف المرسلة إلى مزود الدفع." bodyClassName="none" clip
          footer={queue ? <Pager label="صفحات التحويلات" page={page} total={queue.total_pages} disabled={locked} onChange={setPage} /> : undefined}>
          {!queue ? (error ? <Empty tone="error" icon={Wallet} title="السجل غير متاح" description="سيظهر سجل التحويلات بعد نجاح التحميل." /> : <SkeletonRows rows={3} label="جارٍ تحميل السجل…" />) : !queue.count ? <Empty icon={Wallet} title="لا توجد تحويلات بعد" description="لا توجد تحويلات مرتبطة بالمزود حتى الآن." />
            : <ul className="ui-list">{queue.results.map(row => <li key={row.resource.id}>
              <div className="ui-list-main"><span className="ui-list-title">{money(row.resource.amount)}</span><span className="ui-list-sub">{row.resource.masked_beneficiary}</span></div>
              <StatusPill value={payoutStatus[row.instruction_status] || 'بانتظار المراجعة'} tone={row.instruction_status === 'paid' || row.instruction_status === 'confirmed' ? 'success' : row.instruction_status === 'failed' ? 'error' : 'warning'} />
              <button type="button" className="ui-btn ui-btn-sm" disabled={locked} onClick={() => void perform(async () => setReview(await fetchPayoutReview(row.resource.id)))}>فتح</button>
            </li>)}</ul>}
        </Panel>
        <Panel title="مستحقات لم تُرسل" icon={HandCoins} description="أرصدة الملاك الجاهزة أو المنتظرة لشروط الاستحقاق." bodyClassName="none" clip
          footer={payables ? <Pager label="صفحات المستحقات" page={payablePage} total={payables.total_pages} disabled={locked} onChange={setPayablePage} /> : undefined}>
          {!payables ? (error ? <Empty tone="error" icon={HandCoins} title="المستحقات غير متاحة" description="ستظهر أرصدة الملاك بعد نجاح التحميل." /> : <SkeletonRows rows={3} label="جارٍ تحميل المستحقات…" />) : !payables.count ? <Empty icon={HandCoins} title="لا توجد مستحقات" description="لا توجد مستحقات متاحة للمراجعة." />
            : <ul className="ui-list">{payables.results.map(row => <li key={row.id} style={{ flexWrap: 'wrap' }}>
              <div className="ui-list-main">
                <span className="ui-list-title">{money(row.amount)} · {row.masked_beneficiary}</span>
                <span className="ui-list-sub">الفاتورة <bdi dir="ltr">{row.invoice_id}</bdi></span>
                {row.blocking_reasons.map(reason => <span key={reason} className="ui-list-sub ui-tone-warning">{reason}</span>)}
                {!row.provider_ready && <span className="ui-list-sub ui-tone-warning">تحتاج قناة الصرف والمستفيد إلى تجهيز ومراجعة قبل الإرسال.</span>}
              </div>
              <StatusPill value={payoutStatus[row.status] || 'تحتاج إلى مراجعة'} tone={row.status === 'ready' ? 'success' : 'warning'} />
              {row.can_prepare && <button type="button" className="ui-btn ui-btn-sm ui-btn-primary" disabled={!row.can_execute || !fresh || locked} onClick={() => void perform(async () => setApproval(await preparePayout(row)))}>مراجعة اعتماد الصرف</button>}
            </li>)}</ul>}
        </Panel>
      </div>
    </>}
    </div>
  </div>;
}

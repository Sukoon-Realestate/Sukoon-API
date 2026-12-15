'use client';

import { useState } from 'react';
import { beginRefundApproval, confirmRefundApproval, type RefundApproval } from '../../lib/api/refunds';
import { money } from '../../lib/api/payouts';
import { verifyReview, type Challenge } from '../../lib/api/security';

export function RefundApprovalForm({ value, onSaved, onCancel }: { value: RefundApproval; onSaved: () => Promise<void>; onCancel: () => void }) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (busy || unknown) return;
    setBusy(true); setError(''); let transmitted = false;
    try {
      if (!challenge) { setChallenge(await beginRefundApproval(value)); return; }
      if (Date.parse(challenge.expires_at) <= Date.now()) throw new Error('انتهى إذن التحقق. اطلب إذنًا جديدًا لهذه البيانات.');
      const result = await verifyReview(challenge.id, code);
      setCode(''); setChallenge(null); transmitted = true;
      await confirmRefundApproval(value, result.proof); await onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'تعذّر تأكيد النتيجة.'); setCode(''); setChallenge(null);
      if (transmitted) setUnknown(true);
    } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="ui-panel" aria-label="إذن الاسترداد">
    <div className="ui-panel-head is-divided"><div>
      <h2 className="ui-panel-title">{value.kind === 'retry' ? 'مراجعة محاولة جديدة بعد فشل مؤكد' : value.kind === 'reauthorize' ? 'اعتماد جديد لاسترداد لم يُرسل' : 'التحقق من إذن إرسال الاسترداد'}</h2>
      <p className="ui-panel-desc">يُعاد المبلغ إلى وسيلة الدفع الأصلية بعد تأكيد المزود. لا تُنشأ دفعة تحصيل جديدة.</p>
    </div></div>
    <div className="ui-panel-body ui-grid" style={{ gap: '1rem' }}>
      {value.kind === 'retry' && <p className="ui-notice is-warning">المحاولة الفاشلة: <bdi dir="ltr">{value.command.failed_instruction_id}</bdi>. يُعاد التحقق من نتيجتها قبل اعتماد المحاولة الجديدة، ويظل تاريخها محفوظًا.</p>}
      <dl className="ui-facts">
        <div><dt>المبلغ</dt><dd>{money(value.review.resource.amount)}</dd></div>
        <div><dt>الدفعة الأصلية</dt><dd dir="ltr" style={{ fontSize: 12 }}>{value.review.resource.payment_attempt_id}</dd></div>
      </dl>
      {challenge && <label className="ui-field" style={{ maxWidth: '18rem' }}><span className="ui-label">رمز تطبيق التحقق</span><input className="ui-input" dir="ltr" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value)} disabled={busy} /></label>}
      {error && <p role="alert" className="ui-notice is-error">{error}</p>}
      {unknown && <p className="ui-notice is-warning">النتيجة غير محسومة؛ تابع السجل الأصلي قبل إجراء آخر.</p>}
    </div>
    <div className="ui-panel-foot"><div className="ui-actions">
      {unknown ? <button type="button" disabled={busy} className="ui-btn ui-btn-primary" onClick={() => { setBusy(true); void onSaved().catch(failure => setError(failure instanceof Error ? failure.message : 'تعذّر التحديث.')).finally(() => setBusy(false)); }}>استعادة الحالة الحالية</button>
        : <><button className="ui-btn ui-btn-primary" disabled={busy}>{busy ? 'جارٍ التحقق…' : challenge ? 'تأكيد الإذن' : 'التحقق من هذه البيانات'}</button><button type="button" className="ui-btn ui-btn-ghost" disabled={busy} onClick={onCancel}>إلغاء المراجعة</button></>}
    </div></div>
  </form>;
}

'use client';

import { useState } from 'react';
import { beginPayoutApproval, confirmPayoutApproval, money, type PayoutApproval } from '../../lib/api/payouts';
import { verifyReview, type Challenge } from '../../lib/api/security';

export function PayoutApprovalForm({ approval, onSaved, onCancel }: { approval: PayoutApproval; onSaved: (id?: string) => Promise<void>; onCancel: () => void }) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (busy || uncertain) return;
    setBusy(true); setError('');
    let transmitted = false;
    try {
      if (!challenge) { setChallenge(await beginPayoutApproval(approval)); return; }
      if (Date.parse(challenge.expires_at) <= Date.now()) throw new Error('انتهى إذن التحقق. اطلب إذنًا جديدًا لهذه البيانات.');
      const result = await verifyReview(challenge.id, code);
      setCode(''); setChallenge(null); transmitted = true;
      const saved = await confirmPayoutApproval(approval, result.proof);
      await onSaved(saved.resource.id);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'تعذّر تأكيد النتيجة.');
      setCode(''); setChallenge(null);
      if (transmitted) setUncertain(true);
    } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="ui-panel" aria-label="اعتماد التحويل">
    <div className="ui-panel-head is-divided"><div>
      <h2 className="ui-panel-title">{approval.kind === 'create' ? 'مراجعة اعتماد التحويل' : approval.kind === 'retry' ? 'اعتماد محاولة جديدة بعد فشل مؤكد' : 'اعتماد جديد للمحاولة التي لم تُرسل'}</h2>
      <p className="ui-panel-desc">راجع المستفيد والمبلغ. الاعتماد يتيح إرسال هذه المحاولة، وتظهر نتيجة التحويل بعد تأكيد المزود.</p>
    </div></div>
    <div className="ui-panel-body ui-grid" style={{ gap: '1rem' }}>
      <dl className="ui-facts">
        <div><dt>المستفيد</dt><dd>{approval.maskedBeneficiary}</dd></div>
        <div><dt>المبلغ</dt><dd>{money({ amount_minor: Number(approval.details.amount_minor), currency: String(approval.details.currency), exponent: 2 })}</dd></div>
      </dl>
      {challenge && <label className="ui-field" style={{ maxWidth: '18rem' }}><span className="ui-label">رمز تطبيق التحقق</span><input className="ui-input" dir="ltr" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value)} disabled={busy} /></label>}
      {error && <p role="alert" className="ui-notice is-error">{error}</p>}
      {uncertain && <p className="ui-notice is-warning">النتيجة غير محسومة. حدّث السجل الأصلي قبل أي متابعة.</p>}
    </div>
    <div className="ui-panel-foot"><div className="ui-actions">
      {uncertain ? <button type="button" disabled={busy} className="ui-btn ui-btn-primary" onClick={() => { setBusy(true); void onSaved(approval.payoutId).catch(failure => setError(failure instanceof Error ? failure.message : 'تعذّر تحديث السجل.')).finally(() => setBusy(false)); }}>استعلام عن الحالة الحالية</button>
        : <><button className="ui-btn ui-btn-primary" disabled={busy}>{busy ? 'جارٍ التحقق…' : challenge ? 'تأكيد الاعتماد' : 'التحقق من هذه البيانات'}</button><button type="button" className="ui-btn ui-btn-ghost" onClick={onCancel} disabled={busy}>إلغاء المراجعة</button></>}
    </div></div>
  </form>;
}

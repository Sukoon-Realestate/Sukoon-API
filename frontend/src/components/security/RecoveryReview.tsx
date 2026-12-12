'use client';

import { useState } from 'react';
import { formatDateTime } from '../admin/ui';
import { beginReview, verifyReview, decideRecovery, RecoveryRequest, RecoveryDecision, Challenge } from '../../lib/api/security';

export function RecoveryReview({ item, onSaved }: { item: RecoveryRequest; onSaved: () => Promise<void> }) {
  const [body, setBody] = useState<RecoveryDecision>({ expected_revision: item.revision, decision: item.status === 'approved' ? 'renew_enrollment' : 'approve', reason: '', verification_method: 'known_channel_video', verification_reference: '', identity_matched: false });
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const change = (update: Partial<RecoveryDecision>) => { setBody(current => ({ ...current, ...update })); setChallenge(null); setCode(''); };
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError('');
    try {
      if (!challenge) {
        setChallenge(await beginReview(item, body));
      } else {
        if (Date.parse(challenge.expires_at) <= Date.now()) throw new Error('انتهى إذن التحقق. راجع البيانات واطلب رمزًا جديدًا.');
        const authorization = await verifyReview(challenge.id, code);
        setCode('');
        await decideRecovery(item.id, body, authorization.proof);
        setChallenge(null);
        await onSaved();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'تعذّر تأكيد القرار. حدّث الطلب لمعرفة حالته الحالية.');
      setChallenge(null); setCode('');
    } finally { setBusy(false); }
  }
  const evidence = ['approve', 'renew_enrollment'].includes(body.decision);
  const options: [RecoveryDecision['decision'], string, string][] = item.status === 'approved'
    ? [['renew_enrollment', 'تجديد إذن الربط', 'بعد مراجعة مستقلة جديدة.']]
    : [['approve', 'اعتماد الاستعادة', 'يتيح للموظف ربط عامل جديد.'], ['request_information', 'طلب معلومات', 'يعود الطلب لمقدمه للاستكمال.'], ['reject', 'رفض', 'تبقى الإجراءات الحساسة موقوفة.']];
  return <form onSubmit={submit} className="ui-grid" style={{ display: 'grid', gap: '.9rem', padding: '1.1rem 1.25rem' }}>
    <div className="ui-toolbar" style={{ alignItems: 'flex-start' }}>
      <div><h3 className="ui-list-title" dir="ltr" style={{ textAlign: 'start' }}>{item.email}</h3><span className="ui-list-sub">طُلب {formatDateTime(item.created_at)}</span></div>
      <span className="ui-badge is-dot is-warning">{item.status === 'approved' ? 'بانتظار ربط العامل' : 'بانتظار المراجعة'}</span>
    </div>
    {item.reason && <p className="ui-quote">{item.reason}</p>}
    <dl className="ui-facts">
      <div><dt>مرجع الهوية</dt><dd>{item.identity_reference || '—'}</dd></div>
      <div><dt>القناة المعروفة</dt><dd>{item.known_channel_reference || '—'}</dd></div>
    </dl>
    <p className="ui-help">يجب إجراء مقابلة مستقلة ومطابقة سجل الهوية. البريد أو الجلسة المفتوحة لا يكفيان.</p>
    <fieldset className="ui-options" disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} aria-label="القرار">
      {options.map(([value, label, hint]) => <label key={value} className="ui-option"><input type="radio" name={`recovery-${item.id}`} value={value} checked={body.decision === value} onChange={() => change({ decision: value })} /><span><strong>{label}</strong><small>{hint}</small></span></label>)}
    </fieldset>
    <label className="ui-field"><span className="ui-label">السبب</span><textarea className="ui-textarea" rows={2} required maxLength={1000} value={body.reason} disabled={busy} onChange={e => change({ reason: e.target.value })} /></label>
    <div className="ui-grid-2" style={{ gap: '.9rem' }}>
      <label className="ui-field"><span className="ui-label">وسيلة التحقق</span><select className="ui-select" value={body.verification_method} disabled={busy} onChange={e => change({ verification_method: e.target.value as RecoveryDecision['verification_method'] })}><option value="known_channel_video">اتصال مرئي بالقناة المعروفة</option><option value="in_person">مقابلة مباشرة</option></select></label>
      <label className="ui-field"><span className="ui-label">مرجع التحقق الموثّق {!evidence && <small>اختياري</small>}</span><input className="ui-input" required={evidence} maxLength={200} value={body.verification_reference} disabled={busy} onChange={e => change({ verification_reference: e.target.value })} /></label>
    </div>
    <label className="ui-check"><input type="checkbox" required={evidence} checked={body.identity_matched} disabled={busy} onChange={e => change({ identity_matched: e.target.checked })} />أؤكد مطابقة الهوية بمراجعة مستقلة موثّقة</label>
    {challenge && <label className="ui-field" style={{ maxWidth: '16rem' }}><span className="ui-label">رمز تطبيق التحقق</span><input className="ui-input" dir="ltr" autoComplete="one-time-code" inputMode="numeric" maxLength={6} minLength={6} required value={code} onChange={e => setCode(e.target.value)} /></label>}
    {error && <p className="ui-notice is-error" role="alert">{error}</p>}
    <div className="ui-actions"><button disabled={busy} className={`ui-btn ${body.decision === 'reject' ? 'ui-btn-danger-solid' : 'ui-btn-primary'}`} type="submit">{busy ? 'جارٍ التحقق…' : challenge ? 'تأكيد القرار' : 'التحقق من القرار'}</button></div>
  </form>;
}

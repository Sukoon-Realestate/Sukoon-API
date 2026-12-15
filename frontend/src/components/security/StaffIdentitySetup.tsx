'use client';

import { useEffect, useState } from 'react';
import {
  beginIdentityReview, documentStaffIdentity, fetchStaffIdentities, verifyReview,
  type Challenge, type StaffIdentity, type StaffIdentityBody,
} from '../../lib/api/security';

const initialBody: StaffIdentityBody = {
  person_reference: '', evidence_reference: '', known_channel_reference: '',
  verification_method: 'known_channel_video', identity_matched: false,
};

export function StaffIdentitySetup({ enabled }: { enabled: boolean }) {
  const [items, setItems] = useState<StaffIdentity[]>([]);
  const [selected, setSelected] = useState('');
  const [body, setBody] = useState(initialBody);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  async function refresh(signal?: AbortSignal) {
    const result = await fetchStaffIdentities(signal);
    if (signal?.aborted) return;
    setItems(result.results); setLoaded(true);
  }
  useEffect(() => {
    const controller = new AbortController();
    void fetchStaffIdentities(controller.signal).then(result => {
      if (!controller.signal.aborted) { setItems(result.results); setLoaded(true); }
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'تعذّر تحميل حالة الموظفين.');
    });
    return () => controller.abort();
  }, []);
  const item = items.find(value => value.user_id === selected);
  function change(update: Partial<StaffIdentityBody>) {
    setBody(value => ({ ...value, ...update })); setChallenge(null); setCode('');
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !enabled || !item || item.documented || item.recovery_pending) return;
    setBusy(true); setError('');
    try {
      if (!challenge) setChallenge(await beginIdentityReview(item.user_id, body));
      else {
        if (Date.parse(challenge.expires_at) <= Date.now()) throw new Error('انتهى إذن التحقق. راجع البيانات وابدأ التحقق مجددًا.');
        const proof = await verifyReview(challenge.id, code);
        setCode('');
        await documentStaffIdentity(item.user_id, body, proof.proof);
        setChallenge(null); setBody(initialBody);
        await refresh();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'تعذّر تأكيد الحفظ. حدّث الحالة قبل إعادة المحاولة.');
      setCode(''); setChallenge(null);
    } finally { setBusy(false); }
  }
  return <section className="ui-panel">
    <div className="ui-panel-head is-divided">
      <div><h2 className="ui-panel-title">توثيق هوية الموظف قبل الربط الأول</h2>
        <p className="ui-panel-desc">سجّل مرجع المقابلة المستقلة ومطابقة الهوية وقناتها المعروفة. الموظف يضيف عامل التحقق بنفسه من حسابه. لا تمنح هذه الخطوة دورًا أو صلاحية استعادة المالك.</p></div>
      <div className="ui-actions"><button type="button" className="ui-btn ui-btn-sm ui-btn-ghost" disabled={busy} onClick={() => {
        setBusy(true); setError('');
        void refresh().catch(failure => setError(failure instanceof Error ? failure.message : 'تعذّر التحديث.')).finally(() => setBusy(false));
      }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" /></svg>تحديث الحالات</button></div>
    </div>
    <div className="ui-panel-body ui-grid" style={{ gap: '.9rem' }}>
    {!enabled && <p role="status" className="ui-notice is-warning">أكمل إعداد عامل حسابك وارفع مانع الإجراءات الحساسة من مساره قبل توثيق موظف آخر.</p>}
    {error && <p role="alert" className="ui-notice is-error">{error}</p>}
    {!loaded ? <p role="status" className="ui-loading"><span className="ui-spin" aria-hidden />جارٍ تحميل الحالات…</p> : items.length === 0 ? <p className="ui-help">لا توجد حسابات موظفين أخرى متاحة.</p> : <form onSubmit={submit} className="ui-grid" style={{ gap: '.9rem' }}>
      <label className="ui-field" style={{ maxWidth: '28rem' }}><span className="ui-label">الموظف</span><select required className="ui-select" value={selected} disabled={busy} onChange={event => {
        setSelected(event.target.value); setBody(initialBody); setCode(''); setChallenge(null); setError('');
      }}><option value="">اختر حساب الموظف</option>{items.map(value => <option key={value.user_id} value={value.user_id}>{value.name || value.email} — {value.email}{value.documented ? ' (موثّق)' : ''}</option>)}</select></label>
      {item?.documented && <div role="status" className="ui-notice is-success"><div><strong>{item.configured ? 'الهوية موثقة والعامل مربوط.' : 'الهوية موثقة؛ يبدأ الموظف الربط من أمان حسابه.'}</strong><p>مرجع الهوية: {item.identity_reference}</p><p>القناة المعروفة: {item.known_channel_reference}</p></div></div>}
      {item?.recovery_pending && <p role="status" className="ui-notice is-warning">يوجد طلب استعادة قائم. تُراجع حالته من قائمة الاستعادة المستقلة.</p>}
      {item && !item.documented && !item.recovery_pending && <fieldset disabled={busy || !enabled} className="ui-grid" style={{ gap: '.9rem', border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="ui-grid-2" style={{ gap: '.9rem' }}>
          <label className="ui-field"><span className="ui-label">مرجع الشخص في سجل الهوية الموثّق</span><input required maxLength={128} className="ui-input" value={body.person_reference} onChange={event => change({ person_reference: event.target.value })} /></label>
          <label className="ui-field"><span className="ui-label">مرجع دليل التحقق</span><input required maxLength={200} className="ui-input" value={body.evidence_reference} onChange={event => change({ evidence_reference: event.target.value })} /></label>
          <label className="ui-field"><span className="ui-label">مرجع قناة الاتصال المعروفة مسبقًا</span><input required maxLength={200} className="ui-input" value={body.known_channel_reference} onChange={event => change({ known_channel_reference: event.target.value })} /></label>
          <label className="ui-field"><span className="ui-label">وسيلة التحقق</span><select className="ui-select" value={body.verification_method} onChange={event => change({ verification_method: event.target.value as StaffIdentityBody['verification_method'] })}><option value="known_channel_video">اتصال مرئي بالقناة المعروفة</option><option value="in_person">مقابلة مباشرة</option></select></label>
        </div>
        <label className="ui-check"><input required type="checkbox" checked={body.identity_matched} onChange={event => change({ identity_matched: event.target.checked })} />أؤكد مطابقة الهوية بمراجعة مستقلة وأن الحساب لا يخصني.</label>
        {challenge && <label className="ui-field" style={{ maxWidth: '16rem' }}><span className="ui-label">رمز تطبيق التحقق للمراجع</span><input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} dir="ltr" className="ui-input" value={code} onChange={event => setCode(event.target.value)} /></label>}
        <div className="ui-actions"><button className="ui-btn ui-btn-primary" type="submit">{challenge ? 'تأكيد توثيق الهوية' : 'التحقق من توثيق الهوية'}</button></div>
      </fieldset>}
    </form>}
    </div>
  </section>;
}

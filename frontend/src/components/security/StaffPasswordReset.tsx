'use client';

import { useState } from 'react';
import { apiClient, ApiError } from '../../lib/api/client';
import { isBackendEnabled } from '../../lib/api/config';
import { BASE_PATH } from '../../lib/basePath';

export default function StaffPasswordReset({ uid, token }: { uid: string; token: string }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState('');
  const [unknown, setUnknown] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || complete || !isBackendEnabled()) return;
    if (password !== confirmation) { setError('كلمتا المرور غير متطابقتين.'); return; }
    setBusy(true); setError(''); setUnknown(false);
    try {
      await apiClient('/api/v1/auth/users/reset_password_confirm/', {
        method: 'POST', anonymous: true,
        body: { uid, token, new_password: password, re_new_password: confirmation },
      });
      setPassword(''); setConfirmation(''); setComplete(true);
      // The reset revokes server sessions; discard the local administrative copy.
      for (const key of ['sukoon_access_token', 'sukoon_admin_auth', 'sukoon_user', 'sukoon_admin_mode']) localStorage.removeItem(key);
      window.dispatchEvent(new Event('auth:unauthorized'));
      window.history.replaceState(null, '', `${BASE_PATH}/password-reset/completed/receipt`);
    } catch (failure) {
      setUnknown(!(failure instanceof ApiError) || failure.status >= 500);
      setError(failure instanceof Error ? failure.message : 'تعذّر تأكيد تغيير كلمة المرور.');
    } finally { setBusy(false); }
  }
  return <main dir="rtl" className="admin-login-main" style={{ minHeight: '100dvh', background: 'var(--canvas)' }}>
    <div className="admin-login-form ui-panel" style={{ display: 'grid', gap: '1.1rem', maxWidth: '28rem', padding: '2rem' }}>
    <div>
      <h1>تعيين كلمة مرور حساب الموظف</h1>
      <p style={{ color: 'var(--muted)', marginTop: '.35rem', lineHeight: 1.8 }}>هذا الرابط يغيّر كلمة المرور فقط. مراجعة هوية الموظف وربط TOTP واستعادته تبقى إجراءات مستقلة.</p>
    </div>
    {!isBackendEnabled() ? <p role="alert" className="ui-notice is-warning">ربط الخادم غير مفعّل في هذه النسخة. لا يمكن تأكيد تغيير كلمة المرور.</p>
      : complete ? <p role="status" className="ui-notice is-success">تم تعيين كلمة المرور وإبطال الجلسات السابقة. سجّل الدخول لإكمال توثيق الهوية وربط عامل التحقق إن لزم.</p>
      : <form onSubmit={submit} style={{ display: 'grid', gap: '1rem' }}>
        <label className="ui-field"><span className="ui-label">كلمة المرور الجديدة</span><input type="password" dir="ltr" required autoComplete="new-password" disabled={busy} value={password} onChange={e => setPassword(e.target.value)} className="ui-input" /></label>
        <label className="ui-field"><span className="ui-label">تأكيد كلمة المرور</span><input type="password" dir="ltr" required autoComplete="new-password" disabled={busy} value={confirmation} onChange={e => setConfirmation(e.target.value)} className="ui-input" /></label>
        {error && <p role="alert" className="ui-notice is-error">{error}</p>}
        {unknown && <p className="ui-notice is-warning">قد يكون التغيير حُفظ قبل انقطاع الاتصال. جرّب الدخول بكلمة المرور التي اخترتها؛ إذا تعذّر ذلك اطلب رابطًا جديدًا من شاشة الدخول.</p>}
        <button disabled={busy} className="ui-btn ui-btn-primary ui-btn-lg ui-btn-block">{busy ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}</button>
        <p className="ui-help">إذا انتهى الرابط أو استُخدم، اطلب رابطًا جديدًا من شاشة الدخول.</p>
      </form>}
    <a className="ui-btn ui-btn-text" style={{ justifySelf: 'start' }} href={`${BASE_PATH}/login`}>العودة لتسجيل الدخول</a>
    </div>
  </main>;
}

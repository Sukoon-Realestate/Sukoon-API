'use client';

import { useState, type FormEvent } from 'react';
import Image from 'next/image';
import PublicLink from 'next/link';
import { ArrowRight, Building2, Eye, EyeOff, Headphones, IdCard, LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import logo from '@/assets/brand/logo.png';
import { isBackendEnabled } from '../../lib/api/config';
import { StaffAccessSetup } from './StaffAccessSetup';
import { BrandSignature } from '../admin/BrandSignature';

export default function AdminLogin({ publicSiteHref }: { publicSiteHref?: string }) {
  const { login, loginDemo } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (!await login(email, password)) setError('لم يتأكد تسجيل الدخول. راجع بيانات الدخول وصلاحية حساب الإدارة ثم أعد المحاولة.');
    } catch { setError('تعذر تأكيد تسجيل الدخول. تحقق من الاتصال ثم أعد المحاولة.'); }
    finally { setBusy(false); }
  }
  return <main dir="rtl" className="admin-login">
    <section className="admin-login-story" aria-label="عن مساحة الإدارة">
      <BrandSignature className="admin-rail-signature" />
      <div className="ui-actions" style={{ gap: '.7rem' }}>
        <span className="admin-brand-mark"><Image src={logo} alt="" width={32} height={32} /></span>
        <span><strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 600, display: 'block' }}>سكون</strong><small style={{ color: 'var(--hero-muted)' }}>مساحة الإدارة</small></span>
      </div>
      <div>
        <h2>كل ما يحتاج قرارك، في مكان واحد.</h2>
        <p>راجع العقارات وطلبات التوثيق، وتابع الدعم والمدفوعات، مع سجل واضح لكل قرار.</p>
        <ul>
          <li><Building2 aria-hidden size={18} />مراجعة العقارات قبل النشر</li>
          <li><IdCard aria-hidden size={18} />توثيق هوية الملاك والمستأجرين</li>
          <li><Headphones aria-hidden size={18} />تذاكر الدعم والتصعيد</li>
          <li><ShieldCheck aria-hidden size={18} />صلاحيات محددة لكل دور</li>
        </ul>
      </div>
      <p style={{ fontSize: 12, marginTop: 0 }}>الدخول مخصص لفريق سكون. تُسجَّل الإجراءات في سجل التدقيق.</p>
    </section>
    <section className="admin-login-main">
      <div className="admin-login-form" style={{ display: 'grid', gap: '1.25rem' }}>
        <div className="ui-toolbar">
          <span className="ui-actions"><span className="admin-brand-mark" style={{ background: 'var(--chip)' }}><Image src={logo} alt="سكون" width={30} height={30} /></span><span className="ui-label">لوحة الإدارة</span></span>
          <ThemeToggle />
        </div>
        <div>
          <h1>أهلًا بعودتك</h1>
          <p style={{ color: 'var(--muted)', marginTop: '.35rem' }}>سجّل الدخول لمتابعة العمل على منصة سكون.</p>
        </div>
        {error && <p id="login-error" role="alert" className="ui-notice is-error">{error}</p>}
        <form onSubmit={submit} style={{ display: 'grid', gap: '1rem' }}>
          <label className="ui-field" htmlFor="admin-email"><span className="ui-label">البريد الإلكتروني</span>
            <input id="admin-email" className="ui-input" dir="ltr" type="email" autoComplete="username" required disabled={busy} value={email} onChange={event => setEmail(event.target.value)} aria-describedby={error ? 'login-error' : undefined} placeholder="name@sukoon.com" />
          </label>
          <label className="ui-field" htmlFor="admin-password"><span className="ui-label">كلمة المرور</span>
            <span style={{ position: 'relative', display: 'block' }}>
              <input id="admin-password" className="ui-input" style={{ paddingInlineStart: '3rem' }} dir="ltr" type={visible ? 'text' : 'password'} autoComplete="current-password" required disabled={busy} value={password} onChange={event => setPassword(event.target.value)} aria-describedby={error ? 'login-error' : undefined} />
              <button type="button" className="ui-btn ui-btn-ghost ui-btn-icon ui-btn-sm" style={{ position: 'absolute', insetInlineStart: '.35rem', top: '50%', transform: 'translateY(-50%)' }} aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff aria-hidden size={18} /> : <Eye aria-hidden size={18} />}</button>
            </span>
          </label>
          <button type="submit" disabled={busy} className="ui-btn ui-btn-primary ui-btn-lg ui-btn-block"><LogIn aria-hidden size={18} />{busy ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}</button>
        </form>
        {isBackendEnabled() && <StaffAccessSetup />}
        {!isBackendEnabled() && <div className="ui-notice is-warning">
          <div><strong>نسخة تجريبية ببيانات توضيحية</strong><p>استكشف اللوحة دون الاتصال بالخادم. لا تُنفَّذ أي أوامر حقيقية.</p>
            <button type="button" disabled={busy} onClick={loginDemo} className="ui-btn ui-btn-sm" style={{ marginTop: '.6rem' }}>استكشاف لوحة الإدارة التجريبية</button></div>
        </div>}
        {publicSiteHref && <PublicLink href={publicSiteHref} className="ui-btn ui-btn-text" style={{ justifySelf: 'start' }}><ArrowRight aria-hidden size={15} />زيارة موقع سكون</PublicLink>}
      </div>
    </section>
  </main>;
}

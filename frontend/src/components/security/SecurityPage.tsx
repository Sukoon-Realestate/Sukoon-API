'use client';

import { Header } from '@/components/layout/Header';

import { useCallback, useEffect, useState } from 'react';
import { History, KeyRound, ShieldCheck, ShieldAlert, Smartphone, UserCheck } from 'lucide-react';
import { apiClient } from '../../lib/api/client';
import { Empty, Notice, Panel, SkeletonRows, Stat, Stats, formatDateTime, type Tone } from '../admin/ui';
import { fetchSecurity, fetchRecoveryQueue, requestRecovery, respondRecovery, enrollFactor, beginInitialEnrollment, confirmFactor, SecurityStatus, Enrollment, RecoveryRequest } from '../../lib/api/security';
import { RecoveryReview } from './RecoveryReview';
import { StaffIdentitySetup } from './StaffIdentitySetup';

const recoveryTone = (status?: string): Tone => status === 'completed' ? 'success' : status === 'rejected' ? 'error' : status === 'approved' ? 'info' : 'warning';
const statuses: Record<string, string> = { pending: 'بانتظار المراجعة المستقلة', approved: 'بانتظار ربط العامل الجديد', rejected: 'مرفوض؛ الإجراءات الحساسة ما زالت موقوفة', information_requested: 'معلومات مطلوبة للمراجعة', completed: 'اكتمل ربط العامل الجديد' };

export default function SecurityPage() {
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [queue, setQueue] = useState<RecoveryRequest[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [reason, setReason] = useState('');
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback((signal?: AbortSignal) =>
    Promise.all([fetchSecurity(signal), apiClient<{ role: string }>('/api/v1/admin/session/', { signal })]).then(async ([value, session]) => {
      const review = ['system_owner', 'security_recovery_reviewer'].includes(session.role);
      const items = review ? await fetchRecoveryQueue(signal) : { results: [] };
      if (signal?.aborted) return;
      setStatus(value); setCanReview(review); setQueue(items.results);
      if (value.configured || (value.recovery && value.recovery.status !== 'approved')) { setEnrollment(null); setCode(''); }
    }), []);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'تعذّر تحميل أمان الحساب.'); });
    return () => controller.abort();
  }, [load]);
  useEffect(() => {
    if (!enrollment) return;
    const timer = window.setTimeout(() => {
      setEnrollment(null); setCode('');
      setError('انتهت مهلة الربط. حدّث الحالة ثم اطلب إذن الربط مجددًا.');
    }, Math.max(0, Date.parse(enrollment.expires_at) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [enrollment]);
  const perform = async (command: () => Promise<unknown>) => {
    if (busy) return; setBusy(true); setError('');
    try { await command(); await load(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'تعذّر تأكيد النتيجة. حدّث الحالة قبل المتابعة.'); }
    finally { setBusy(false); }
  };
  const recovery = status?.recovery;
  const canRequest = !!status && (status.configured || status.initial_setup.requires_recovery) && (!recovery || ['completed', 'rejected', 'information_requested'].includes(recovery.status));
  const responding = !!recovery && recovery.status !== 'completed';
  return <div className="admin-page">
    <Header title="أمان الحساب والتحقق للموظفين" subtitle="تتوقف الإجراءات الحساسة أثناء الاستعادة. تبقى السجلات والمتابعة متاحة، ولا يؤدي الربط الجديد إلى تنفيذ عملية مالية معلّقة."
      onRefresh={() => void perform(() => load())} refreshing={busy} />
    <div className="admin-page-body">
    {error && <Notice tone="error" role="alert">{error}</Notice>}
    {!status ? (!error && <div className="ui-panel"><SkeletonRows rows={3} label="جارٍ تحميل حالة الأمان…" /></div>) : <>
      <Stats label="حالة أمان الحساب">
        <Stat label="عامل التحقق" icon={Smartphone} value={status.configured ? 'مربوط' : 'يحتاج إلى ربط'} tone={status.configured ? 'success' : 'warning'} hint={status.configured ? 'تطبيق التحقق يعمل لهذا الحساب.' : 'لا يمكن تنفيذ الإجراءات الحساسة قبل الربط.'} />
        <Stat label="الإجراءات الحساسة" icon={status.restricted ? ShieldAlert : ShieldCheck} value={status.restricted ? 'موقوفة' : 'متاحة'} tone={status.restricted ? 'error' : 'success'} hint={status.restricted ? 'الإيقاف والصلاحيات تُراجع بصورة مستقلة.' : 'حسب صلاحيات دورك.'} />
        <Stat label="طلب الاستعادة" icon={KeyRound} value={recovery ? statuses[recovery.status] || recovery.status : 'لا يوجد'} tone={recovery ? recoveryTone(recovery.status) : 'neutral'} hint={recovery ? `منذ ${formatDateTime(recovery.created_at, false)}` : 'لم يُسجَّل طلب استعادة.'} />
      </Stats>
      {status.restricted && <Notice tone="warning" role="status">الإجراءات الحساسة موقوفة. الإيقاف الإداري والصلاحيات تُراجع بصورة مستقلة.</Notice>}
      {recovery && recovery.status !== 'completed' && recovery.review_available === false && <Notice tone="warning" role="status">لا يتوفر مراجع مستقل مجهّز لهذا الطلب حاليًا. يبقى الطلب معلقًا والإجراء الحساس متوقفًا حتى تتوفر المراجعة المخوّلة.</Notice>}
      <div className="ui-grid-main">
        <div className="ui-grid">
          {!status.configured && !status.initial_setup.requires_recovery && <Panel title="الربط الأول لتطبيق التحقق" icon={Smartphone} divided
            description={status.initial_setup.identity_documented ? 'تم تسجيل التحقق المستقل من هويتك. أضف العامل إلى تطبيقك ثم أكّد رمزه خلال خمس دقائق.' : 'يلزم توثيق هويتك من مالك نظام مخوّل عبر مقابلة مستقلة قبل الربط. بيانات الدخول والبريد وحدهما لا يكفيان.'}>
            {!enrollment ? <div className="ui-actions"><button type="button" className="ui-btn ui-btn-primary" disabled={busy || !status.initial_setup.available} onClick={() => void perform(async () => setEnrollment(await beginInitialEnrollment()))}>بدء أو استعادة الربط الأول</button>{!status.initial_setup.available && <span className="ui-help">غير متاح قبل توثيق الهوية.</span>}</div>
              : <p className="ui-help">أكمل الربط من النموذج أدناه قبل انتهاء المهلة.</p>}
          </Panel>}
          {enrollment && <Panel title="ربط تطبيق التحقق" icon={KeyRound} divided description="أضف المفتاح إلى تطبيق التحقق الخاص بك، ثم أدخل رمزه. لا تشارك المفتاح مع المراجع.">
            <form className="ui-grid" style={{ gap: '.9rem' }} onSubmit={event => { event.preventDefault(); void perform(async () => { await confirmFactor(enrollment.id, code); setCode(''); setEnrollment(null); }); }}>
              <div className="ui-field"><span className="ui-label">المفتاح السري</span><p className="ui-code" style={{ userSelect: 'all', fontSize: 14, letterSpacing: '.08em' }}>{enrollment.secret}</p><span className="ui-help">صالح حتى {new Date(enrollment.expires_at).toLocaleTimeString('ar-EG-u-nu-latn')}</span></div>
              <label className="ui-field" style={{ maxWidth: '16rem' }}><span className="ui-label">رمز العامل الجديد</span><input className="ui-input" dir="ltr" required inputMode="numeric" autoComplete="one-time-code" minLength={6} maxLength={6} value={code} disabled={busy} onChange={e => setCode(e.target.value)} placeholder="000000" /></label>
              <div className="ui-actions"><button className="ui-btn ui-btn-primary" disabled={busy}>تأكيد الربط</button></div>
            </form>
          </Panel>}
          {recovery?.status === 'approved' && !enrollment && <Notice tone="info" title="اعتُمد طلب الاستعادة" action={<button type="button" className="ui-btn ui-btn-sm ui-btn-primary" disabled={busy} onClick={() => void perform(async () => setEnrollment(await enrollFactor(recovery.id)))}>ربط تطبيق التحقق بنفسي</button>}>اربط تطبيق التحقق من جهازك. لا يستطيع المراجع إتمام الربط نيابة عنك.</Notice>}
          {canRequest && <Panel title={responding ? 'استكمال معلومات الاستعادة' : 'طلب استعادة عامل التحقق'} icon={ShieldAlert} divided description="يتطلب الطلب تحققًا بشريًا مستقلًا. ستتوقف الأذونات السابقة والإجراءات الحساسة فور تسجيله.">
            <form className="ui-grid" style={{ gap: '.9rem' }} onSubmit={event => { event.preventDefault(); void perform(() => recovery && recovery.status !== 'completed' ? respondRecovery(recovery, reason) : requestRecovery(reason)); }}>
              <label className="ui-field"><span className="ui-label">سبب طلب استعادة العامل <small>{reason.length}/1000</small></span><textarea className="ui-textarea" rows={3} required maxLength={1000} value={reason} disabled={busy} onChange={e => setReason(e.target.value)} /></label>
              <div className="ui-actions"><button className="ui-btn ui-btn-warning" disabled={busy || !reason.trim()}>{responding ? 'إرسال المعلومات للمراجعة' : 'تسجيل طلب الاستعادة'}</button></div>
            </form>
          </Panel>}
          {!canRequest && status.configured && !enrollment && !recovery && <Panel><Empty icon={ShieldCheck} title="حسابك محمي" description="عامل التحقق مربوط ولا توجد طلبات استعادة. اطلب الاستعادة فقط إذا فقدت جهاز التحقق." /></Panel>}
        </div>
        <Panel title="طلب الاستعادة" icon={History} divided description={recovery ? statuses[recovery.status] || recovery.status : 'لا يوجد طلب استعادة مسجّل.'}>
          {recovery ? <div className="ui-grid" style={{ gap: '.9rem' }}>
            {recovery.decision_reason && <p className="ui-quote">{recovery.decision_reason}</p>}
            {recovery.decisions.length ? <ol className="ui-timeline">{recovery.decisions.map(decision => <li key={decision.revision}><div className="ui-timeline-title">{decision.reason}</div><time className="ui-timeline-meta">{formatDateTime(decision.created_at)}</time></li>)}</ol>
              : <p className="ui-help">لم تُسجَّل قرارات بعد.</p>}
          </div> : <p className="ui-help">عند تسجيل طلب ستظهر حالته وقرارات المراجعة هنا.</p>}
        </Panel>
      </div>
      {canReview && <Panel title="طلبات المراجعة المستقلة" icon={UserCheck} divided description="راجع هوية مقدم الطلب عبر قناة معروفة قبل أي قرار." bodyClassName={queue.length ? 'none' : ''}>
        {queue.length === 0 ? <p className="ui-help">لا توجد طلبات متاحة لك للمراجعة.</p>
          : <div className="ui-list">{queue.map(item => <RecoveryReview key={`${item.id}:${item.revision}`} item={item} onSaved={() => load()} />)}</div>}
      </Panel>}
      {status.can_document_staff_identity && <StaffIdentitySetup enabled={status.configured && !status.restricted} />}
    </>}
    </div>
  </div>;
}

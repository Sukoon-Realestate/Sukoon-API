'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from '@/components/ui/AdminLink';
import { Header } from '@/components/layout/Header';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/Toast';
import { ArrowRight, Building2, CalendarCheck, Flag, History, UserCheck, UserRoundX, UserX } from 'lucide-react';
import { fetchUserDetail, manuallyVerifyUser, suspendUser, unsuspendUser } from '@/lib/api/users';
import { UserItem } from '@/lib/api/types';
import { Avatar, Empty, Panel, Stats, StatusPill } from '@/components/admin/ui';

// Kept local: this page renders without the shared formatting helpers in isolation tests.
const count = (value?: number) => (value ?? 0).toLocaleString('ar-EG-u-nu-latn');

function UserProfileContent({ userId }: { userId: string }) {
  const { showToast } = useToast();

  const [user, setUser] = useState<UserItem | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showSuspendModal, setShowSuspendModal] = useState(false);
  const [showManualVerification, setShowManualVerification] = useState(false);
  const [verificationReason, setVerificationReason] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    async function loadUser() {
      if (!userId) return;
      try {
        const detail = await fetchUserDetail(userId, controller.signal);
        if (controller.signal.aborted) return;
        if (detail) setUser(detail);
      } catch {
        if (!controller.signal.aborted) setLoadFailed(true);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }
    loadUser();
    return () => controller.abort();
  }, [userId]);

  const handleToggleSuspend = async () => {
    if (!user) return;
    const isSuspended = user.status === 'موقوف';
    try {
      if (isSuspended) {
        await unsuspendUser(user.id);
      } else {
        await suspendUser(user.id, 'إيقاف إداري من صفحة الملف');
      }
      setUser((prev) => (prev ? { ...prev, status: isSuspended ? 'نشط' : 'موقوف' } : null));
      showToast(isSuspended ? `تم رفع الإيقاف عن حساب ${user.name}` : `تم إيقاف حساب ${user.name} مؤقتًا`, 'success');
    } catch {
      showToast('تعذر تحديث حالة الحساب. لم يتغير شيء.', 'error');
    } finally {
      setShowSuspendModal(false);
    }
  };

  const handleManualVerification = async () => {
    if (!user || verificationReason.trim().length < 10) {
      showToast('اكتب سبب التوثيق اليدوي في 10 أحرف على الأقل.', 'error');
      throw new Error('Reason required');
    }
    try {
      setUser(await manuallyVerifyUser(user.id, verificationReason.trim()));
      setVerificationReason('');
      showToast('تم تسجيل التوثيق اليدوي.', 'success');
    } catch (error) {
      showToast('تعذر تأكيد التوثيق. راجع الحالة قبل المحاولة مجددًا.', 'error');
      throw error;
    }
  };

  const back = <Link href="/users" className="ui-btn"><ArrowRight aria-hidden size={16} />كل المستخدمين</Link>;

  if (isLoading) {
    return (
      <div className="admin-page">
        <Header title="ملف المستخدم" subtitle="جارٍ قراءة بيانات الحساب…" actions={back} />
        <div className="admin-page-body">
          <div className="ui-grid-side">
            <div className="ui-panel"><div className="ui-panel-body" style={{ display: 'grid', gap: '.8rem' }}>
              {[90, 70, 80, 60, 75].map(width => <span key={width} className="ui-skeleton" style={{ width: `${width}%` }} />)}
            </div></div>
            <div className="ui-panel"><div className="ui-panel-body" style={{ display: 'grid', gap: '.8rem' }}>
              {[60, 85, 50].map(width => <span key={width} className="ui-skeleton" style={{ width: `${width}%` }} />)}
            </div></div>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="admin-page">
        <Header title={loadFailed ? 'تعذر تحميل الحساب' : 'المستخدم غير موجود'} actions={back} />
        <div className="admin-page-body">
          <div className="ui-panel">
            <Empty icon={UserRoundX} tone={loadFailed ? 'error' : undefined}
              title={loadFailed ? 'لم نتمكن من قراءة بيانات هذا الحساب' : 'لا يوجد حساب بهذا المعرّف'}
              description={loadFailed ? 'تحقق من الاتصال ثم أعد تحميل الصفحة.' : 'ربما حُذف الحساب أو الرابط غير صحيح.'}
              action={<Link href="/users" className="ui-btn ui-btn-primary">العودة إلى المستخدمين</Link>} />
          </div>
        </div>
      </div>
    );
  }

  const activityLog = user.activityLog || [];
  const suspended = user.status === 'موقوف';
  const banned = user.status === 'محظور';

  return (
    <div className="admin-page">
      <Header
        title={user.name}
        subtitle="بيانات الحساب، حالة التوثيق، النشاط، والإجراءات الإدارية."
        badge={<StatusPill value={user.status} />}
        actions={<>
          {back}
          {!banned && <button type="button" className={`ui-btn ${suspended ? 'ui-btn-primary' : 'ui-btn-danger'}`} onClick={() => setShowSuspendModal(true)}>
            {suspended ? <UserCheck aria-hidden size={16} /> : <UserX aria-hidden size={16} />}
            {suspended ? 'رفع الإيقاف' : 'إيقاف الحساب'}
          </button>}
        </>}
      />

      <div className="admin-page-body">
        <div className="ui-grid-side">
          <Panel>
            <div className="ui-cell-main" style={{ marginBottom: '1rem' }}>
              <Avatar name={user.name} src={user.avatar} size="lg" />
              <div>
                <span className="ui-cell-title" style={{ fontSize: 16 }}>{user.name}</span>
                <span className="ui-cell-sub" dir="ltr" style={{ textAlign: 'right' }}>{user.email}</span>
              </div>
            </div>
            <dl className="ui-kv">
              <div><dt>نوع الحساب</dt><dd><StatusBadge type="userType" value={user.type} /></dd></div>
              <div><dt>التوثيق</dt><dd><StatusBadge type="kycStatus" status={user.kycStatus} /></dd></div>
              <div><dt>حالة الحساب</dt><dd><StatusBadge status={user.status} /></dd></div>
              <div><dt>رقم الهاتف</dt><dd dir="ltr">{user.phone || 'غير مسجل'}</dd></div>
              <div><dt>تاريخ الانضمام</dt><dd>{user.regDate || 'غير مسجل'}</dd></div>
              <div><dt>تقييم السلوك</dt><dd style={{ color: 'var(--muted)', fontWeight: 500 }} title="لم تُقدَّم بيانات تقييم موثوقة لهذا الحساب.">غير متاح</dd></div>
            </dl>
            {user.kycStatus !== 'موثق' && !suspended && !banned && <button type="button" className="ui-btn ui-btn-primary ui-btn-block" style={{ marginTop: '1rem' }} onClick={() => setShowManualVerification(true)}>توثيق يدوي بدون مستندات</button>}
            {user.kycStatus === 'قيد المراجعة' && <Link href="/kyc" className="ui-btn ui-btn-block" style={{ marginTop: '1rem' }}>فتح طابور التوثيق</Link>}
          </Panel>

          <div className="ui-grid">
            <Stats label="نشاط الحساب">
              <div className="ui-stat">
                <span className="ui-stat-label"><CalendarCheck aria-hidden size={15} />طلبات المعاينة</span>
                <strong className="ui-stat-value">{count(user.visitRequests)}</strong>
              </div>
              <div className="ui-stat">
                <span className="ui-stat-label"><Building2 aria-hidden size={15} />عقارات معلنة</span>
                <strong className="ui-stat-value">{count(user.properties_count)}</strong>
              </div>
              <div className="ui-stat">
                <span className="ui-stat-label"><Flag aria-hidden size={15} />بلاغات ضد المستخدم</span>
                <strong className={`ui-stat-value ${user.reportsAgainst ? 'ui-tone-error' : ''}`}>{count(user.reportsAgainst)}</strong>
                {Boolean(user.reportsAgainst) && <Link href="/users/reports" className="ui-stat-hint">مراجعة البلاغات</Link>}
              </div>
            </Stats>

            <Panel title="سجل النشاط" icon={History} description="أحدث تفاعلات الحساب على المنصة.">
              {activityLog.length === 0
                ? <p className="ui-help">لا توجد نشاطات مسجلة لهذا الحساب حاليًا.</p>
                : <ol className="ui-timeline">
                  {activityLog.map((log) => <li key={log.id}>
                    <div className="ui-timeline-title">{log.title}</div>
                    <div className="ui-timeline-meta">{log.time}</div>
                  </li>)}
                </ol>}
            </Panel>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={showManualVerification}
        onCancel={() => setShowManualVerification(false)}
        onConfirm={handleManualVerification}
        title={`توثيق ${user.name} يدويًا`}
        description="سيُمنح الحساب حالة موثّق دون رفع مستندات. تأكد من الهوية بطريقة مستقلة واكتب أساس قرارك؛ يُسجَّل اسم المسؤول والسبب."
        confirmLabel="تأكيد التوثيق اليدوي" confirmVariant="warning"
      >
        <label htmlFor="manual-verification-reason">سبب التوثيق وطريقة التحقق</label>
        <textarea id="manual-verification-reason" value={verificationReason} onChange={(event) => setVerificationReason(event.target.value)} minLength={10} maxLength={1000} rows={3} className="ui-input" />
      </ConfirmModal>
      <ConfirmModal
        isOpen={showSuspendModal}
        onConfirm={handleToggleSuspend}
        title={suspended ? `رفع الإيقاف عن ${user.name}` : `إيقاف حساب ${user.name}`}
        description={suspended
          ? 'سيستعيد المستخدم الدخول إلى حسابه فورًا. يُسجَّل الإجراء في سجل التدقيق.'
          : 'لن يتمكن المستخدم من الدخول أو استخدام المنصة حتى يُرفع الإيقاف. يُسجَّل الإجراء في سجل التدقيق.'}
        confirmLabel={suspended ? 'رفع الإيقاف' : 'إيقاف الحساب'}
        confirmVariant={suspended ? 'success' : 'danger'}
        onCancel={() => setShowSuspendModal(false)}
      />
    </div>
  );
}

export default function UserProfilePage() {
  const { id } = useParams<{ id: string }>();
  return <UserProfileContent key={id} userId={id} />;
}

'use client';

import { IdentityImage } from '@/components/ui/IdentityImage';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from '@/components/ui/AdminLink';
import { Header } from '@/components/layout/Header';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/Toast';
import {
  ArrowRight,
  Check,
  ClipboardList,
  FileImage,
  Maximize2,
  Minimize2,
  RotateCcw,
  ScanFace,
  X,
} from 'lucide-react';
import { fetchKycDetail, approveKyc, rejectKyc } from '@/lib/api/kyc';
import { KycDetail, KycDocumentDecisions } from '@/lib/api/types';
import { KycDocumentReview } from './kyc-document-review';
import { Avatar, Badge, Empty, Notice, Panel, StatusPill } from '@/components/admin/ui';

type Decision = 'approve' | 'reject' | 'reupload';

function Evidence({ title, src, emptyText, wide = false }: { title: string; src: string | null | undefined; emptyText: string; wide?: boolean }) {
  // Faces are shown whole by default; documents fill the frame for a quick scan.
  const [expanded, setExpanded] = useState(false);
  const contain = expanded || wide;
  return <figure className="ui-grid" style={{ gap: '.5rem', margin: 0, gridColumn: wide ? '1 / -1' : undefined }}>
    <figcaption className="ui-toolbar" style={{ gap: '.5rem' }}>
      <span className="ui-label">{title}</span>
      {src && <button type="button" className="ui-btn ui-btn-sm ui-btn-ghost" aria-pressed={expanded} onClick={() => setExpanded(v => !v)}>
        {expanded ? <Minimize2 aria-hidden size={14} /> : <Maximize2 aria-hidden size={14} />}{expanded ? 'تصغير' : 'عرض كامل'}
      </button>}
    </figcaption>
    <div className={`ui-media ${contain ? 'is-contain' : ''}`} style={expanded ? { maxHeight: '36rem', aspectRatio: wide ? '4 / 3' : '3 / 2' } : { aspectRatio: wide ? '21 / 9' : '16 / 10' }}>
      {src ? <IdentityImage src={src} alt={title} /> : <div style={{ display: 'grid', justifyItems: 'center', gap: '.4rem', padding: '1rem', textAlign: 'center' }}>
        <FileImage aria-hidden size={28} /><span style={{ fontSize: 12.5 }}>{emptyText}</span>
      </div>}
    </div>
  </figure>;
}

function IndividualKycReviewContent({ submissionId }: { submissionId: string }) {
  const [kycData, setKycData] = useState<KycDetail | null>(null);
  const [documentDecisions, setDocumentDecisions] = useState<KycDocumentDecisions>({});
  const [internalNote, setInternalNote] = useState('');
  const [status, setStatus] = useState<'غير متاح' | 'قيد المراجعة' | 'مقبول' | 'مرفوض'>('غير متاح');
  const [modalType, setModalType] = useState<Decision | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(submissionId));
  const [loadFailed, setLoadFailed] = useState(false);
  const [isDeciding, setIsDeciding] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    let current = true;
    async function loadDetail() {
      if (!submissionId) return;
      try {
        const data = await fetchKycDetail(submissionId);
        if (!current) return;
        setKycData(data);
        if (data) setStatus(data.status === 'approved' ? 'مقبول' : data.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة');
      } catch {
        if (current) { setLoadFailed(true); showToast('تعذّر تحميل مستندات الهوية.', 'error'); }
      } finally {
        if (current) setIsLoading(false);
      }
    }
    void loadDetail();
    return () => { current = false; };
  }, [submissionId, showToast]);

  const userName = kycData?.userName || 'مستخدم';

  const handleConfirmDecision = async () => {
    if (isDeciding || !modalType || kycData?.id !== submissionId || !kycData?.canReview) { showToast('حمّل الطلب الحالي قيد الانتظار قبل اتخاذ القرار.', 'error'); return; }
    if (modalType !== 'approve' && !internalNote.trim()) { showToast('اكتب السبب الذي سيظهر لمقدم الطلب.', 'error'); return; }
    if (modalType !== 'approve' && kycData.documentFields?.length) {
      const complete = kycData.documentFields.every(field => {
        const decision = documentDecisions[field];
        return decision && (decision.status === 'approved' || Boolean(decision.reason?.trim()));
      });
      const rejected = Object.values(documentDecisions).some(item => item?.status === 'rejected');
      if (!complete || !rejected) {
        showToast('حدد قرار كل مستند واكتب سببًا لكل مستند مرفوض.', 'error');
        return;
      }
    }
    setIsDeciding(true);
    try {
      if (modalType === 'approve') {
        if (kycData?.id) await approveKyc(kycData.id);
        setStatus('مقبول');
        showToast(`تم توثيق هوية ${userName}`, 'success');
      } else if (modalType === 'reject') {
        if (kycData?.id) await rejectKyc(kycData.id, internalNote.trim(), documentDecisions);
        setStatus('مرفوض');
        showToast('تم رفض طلب التوثيق وتسجيل السبب', 'success');
      } else if (modalType === 'reupload') {
        await rejectKyc(kycData.id, internalNote.trim(), documentDecisions);
        setStatus('مرفوض');
        showToast('تم طلب إعادة الرفع مع السبب المسجل', 'success');
      }
    } catch { showToast('لم تتأكد النتيجة. أعد تحميل السجل الأصلي قبل إعادة المحاولة.', 'error'); } finally {
      // Reconcile the authoritative original record before permitting another decision.
      setKycData(null);
      setStatus('غير متاح');
      try {
        const current = await fetchKycDetail(submissionId);
        setKycData(current);
        if (current) setStatus(current.status === 'approved' ? 'مقبول' : current.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة');
      } catch { showToast('أعد تحميل الصفحة لمعرفة نتيجة المراجعة الحالية.', 'error'); }
      setIsDeciding(false);
      setModalType(null);
    }
  };

  const canDecide = !isLoading && !isDeciding && kycData?.id === submissionId && kycData?.canReview === true;
  const backToQueue = <Link href="/kyc" className="ui-btn"><ArrowRight aria-hidden size={16} />طابور التوثيق</Link>;

  if (!submissionId || (!isLoading && !kycData && !isDeciding)) {
    return <div className="admin-page">
      <Header title="مراجعة توثيق الهوية" actions={backToQueue} />
      <div className="admin-page-body">
        <div className="ui-panel">
          <Empty icon={ClipboardList} tone={loadFailed ? 'error' : undefined}
            title={!submissionId ? 'لم يُحدد طلب للمراجعة' : 'تعذر تحميل طلب التوثيق'}
            description={!submissionId ? 'اختر طلبًا من طابور التوثيق لفتح مستنداته.' : 'ربما عولج الطلب أو انتهت صلاحية الجلسة. عد إلى الطابور وافتحه مجددًا.'}
            action={<Link href="/kyc" className="ui-btn ui-btn-primary">فتح طابور التوثيق</Link>} />
        </div>
      </div>
    </div>;
  }

  return (
    <div className="admin-page">
      <Header
        title={isLoading ? 'مراجعة توثيق الهوية' : `مراجعة توثيق ${userName}`}
        subtitle="طابق بيانات البطاقة مع الصور المرفوعة، ثم سجّل قرارًا واضحًا يراه المستخدم."
        badge={status !== 'غير متاح' ? <StatusPill value={status} /> : undefined}
        actions={backToQueue}
      />

      <div className="admin-page-body">
        {isDeciding && <Notice tone="info" role="status">جارٍ تسجيل القرار ثم إعادة قراءة السجل الأصلي…</Notice>}
        {!isLoading && kycData && !kycData.canReview && status === 'قيد المراجعة' && <Notice tone="warning">لا تملك صلاحية اتخاذ قرار في هذا الطلب، أو أنه محجوز لمراجع آخر.</Notice>}

        <div className="ui-grid-side">
          <div className="ui-grid">
            <Panel>
              {isLoading ? <div style={{ display: 'grid', gap: '.8rem' }}>{Array.from({ length: 6 }, (_, i) => <span key={i} className="ui-skeleton" style={{ width: `${90 - i * 9}%` }} />)}</div> : <>
                <div className="ui-cell-main" style={{ marginBottom: '1rem' }}>
                  <Avatar name={userName} size="lg" />
                  <div>
                    {kycData?.user_id ? <Link href={`/users/${kycData.user_id}`} className="ui-cell-title" style={{ fontSize: 16 }}>{userName}</Link> : <span className="ui-cell-title" style={{ fontSize: 16 }}>{userName}</span>}
                    <span className="ui-cell-sub">{kycData?.userType ? <Badge tone="neutral">{kycData.userType}</Badge> : 'نوع الحساب غير مسجل'}</span>
                  </div>
                </div>
                <dl className="ui-kv">
                  <div><dt>الرقم القومي المُدخل</dt><dd dir="ltr" style={{ fontVariantNumeric: 'tabular-nums' }}>{kycData?.nationalId || 'غير مسجل'}</dd></div>
                  <div><dt>تاريخ الميلاد</dt><dd>{kycData?.birthDate || 'غير محدد'}</dd></div>
                  <div><dt>النوع</dt><dd>{kycData?.gender || 'غير محدد'}</dd></div>
                  <div><dt>البريد</dt><dd dir="ltr">{kycData?.userEmail || '—'}</dd></div>
                  <div><dt>الهاتف</dt><dd dir="ltr">{kycData?.userPhone || '—'}</dd></div>
                  <div><dt>تاريخ رفع الطلب</dt><dd>{kycData?.submittedAt || 'غير متاح'}</dd></div>
                  {kycData?.reviewedBy && <div><dt>آخر مراجع</dt><dd>{kycData.reviewedBy}{kycData.reviewedAt ? ` · ${kycData.reviewedAt}` : ''}</dd></div>}
                </dl>
              </>}
            </Panel>
            {kycData?.rejectionReason && <Notice tone="error" title="سبب الرفض المسجل">{kycData.rejectionReason}</Notice>}
            {/* No biometric provider result is present in this request contract. */}
            <Notice tone="warning" title="لا تتوفر نتيجة تحقق آلي معتمدة">
              عرض الصور لا يثبت حيوية الوجه أو تطابقه مع الهوية. قارن المستندات بنفسك قبل تسجيل القرار.
            </Notice>
          </div>

          <div className="ui-grid">
            <Panel title="المستندات المرفوعة" icon={ScanFace} description="الصور تُقرأ بجلستك الحالية ولا تُحفظ على هذا الجهاز.">
              {isLoading ? <div className="ui-grid-2">{[0, 1].map(i => <span key={i} className="ui-skeleton" style={{ display: 'block', height: 'auto', aspectRatio: '16 / 10', borderRadius: 12 }} />)}</div>
                : <div className="ui-grid-2">
                  <Evidence title="وجه بطاقة الهوية" src={kycData?.idFaceUrl} emptyText="لم تُرفق صورة وجه البطاقة" />
                  <Evidence title="ظهر بطاقة الهوية" src={kycData?.idBackUrl} emptyText="لم تُرفق صورة ظهر البطاقة" />
                  <Evidence title="الصورة الشخصية (سيلفي)" src={kycData?.selfieUrl} emptyText="لم تُرفق صورة شخصية" wide />
                </div>}
            </Panel>

            <Panel title="قرار المراجعة" description={canDecide ? 'القبول يوثّق الحساب فورًا. الرفض وطلب إعادة الرفع يتطلبان سببًا يظهر للمستخدم.' : 'القرار غير متاح لهذا الطلب حاليًا.'}
              footer={<div className="ui-actions" style={{ justifyContent: 'flex-start' }}>
                <button type="button" className="ui-btn ui-btn-primary" disabled={!canDecide} onClick={() => setModalType('approve')}><Check aria-hidden size={16} />قبول وتوثيق الحساب</button>
                <button type="button" className="ui-btn ui-btn-warning" disabled={!canDecide} onClick={() => setModalType('reupload')}><RotateCcw aria-hidden size={16} />طلب إعادة الرفع</button>
                <button type="button" className="ui-btn ui-btn-danger" disabled={!canDecide} onClick={() => setModalType('reject')}><X aria-hidden size={16} />رفض التوثيق</button>
              </div>}>
              <div className="ui-grid" style={{ gap: '1rem' }}>
                <label className="ui-field">
                  <span className="ui-label">سبب الرفض أو طلب إعادة الرفع <small>(يظهر للمستخدم)</small></span>
                  <textarea className="ui-textarea" value={internalNote} disabled={!canDecide} onChange={(e) => setInternalNote(e.target.value)} rows={3}
                    placeholder="مثال: صورة ظهر البطاقة غير واضحة، يرجى إعادة تصويرها في إضاءة جيدة." />
                </label>
                {kycData?.documentFields && <KycDocumentReview
                  fields={kycData.documentFields}
                  value={canDecide ? documentDecisions : kycData.documentDecisions ?? {}}
                  disabled={!canDecide}
                  onChange={setDocumentDecisions}
                />}
              </div>
            </Panel>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={!!modalType}
        onClose={() => setModalType(null)}
        onConfirm={handleConfirmDecision}
        title={
          modalType === 'approve'
            ? `قبول وتوثيق حساب ${userName}`
            : modalType === 'reject'
            ? `رفض طلب توثيق ${userName}`
            : `طلب إعادة رفع المستندات من ${userName}`
        }
        message={
          modalType === 'approve'
            ? 'سيُسجَّل اعتماد الهوية. تظل المعاملات الأخرى خاضعة لصلاحياتها وشروطها المستقلة.'
            : modalType === 'reject'
            ? 'سيُسجَّل رفض المستندات والسبب ليتمكن المستخدم من مراجعته وإعادة التقديم.'
            : 'سيُسجَّل رفض الطلب مع السبب الذي أدخلته ليتمكن المستخدم من إعادة التقديم.'
        }
        variant={
          modalType === 'approve' ? 'success' : modalType === 'reject' ? 'danger' : 'warning'
        }
        confirmText={
          modalType === 'approve' ? 'تأكيد القبول' : modalType === 'reject' ? 'تأكيد الرفض' : 'إرسال الطلب'
        }
      />
    </div>
  );
}

function CurrentKycReview() {
  const submissionId = useSearchParams().get('id') || '';
  return <IndividualKycReviewContent key={submissionId} submissionId={submissionId} />;
}

export default function IndividualKycReviewPage() {
  return (
    <Suspense fallback={<div className="admin-page"><div className="admin-state" role="status"><span className="ui-spin" aria-hidden />جارٍ فتح صفحة المراجعة…</div></div>}>
      <CurrentKycReview />
    </Suspense>
  );
}

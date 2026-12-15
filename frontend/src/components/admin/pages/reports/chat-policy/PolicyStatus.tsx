'use client';
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { formatDateTime } from '@/components/admin/ui';
import { fetchPolicyStatus, type PolicyStatus as Status } from '@/lib/api/chatPolicy';
export function PolicyStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    fetchPolicyStatus().then(value => { if (current) { setStatus(value); setFailed(false); } }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [revision]);
  const ok = status && status.private_inputs_approved && !status.last_failure_code;
  return <aside className="ui-panel" aria-label="حالة تحليل المحادثات">
    <div className="ui-panel-head">
      <div><h2 className="ui-panel-title">حالة التحليل الآلي</h2>
        {status && <p className="ui-panel-desc">الوضع: <bdi>{status.mode}</bdi> · النموذج: <bdi>{status.model}</bdi></p>}</div>
      <div className="ui-actions">
        {status && <span className={`ui-badge is-dot ${ok ? 'is-success' : 'is-warning'}`}>{ok ? 'يعمل' : 'يحتاج متابعة'}</span>}
        <button type="button" className="ui-btn ui-btn-sm ui-btn-ghost" onClick={() => setRevision(value => value + 1)}><RefreshCw aria-hidden size={14} />تحديث الحالة</button>
      </div>
    </div>
    <div className="ui-panel-body ui-grid" style={{ gap: '.75rem' }}>
      {failed && <p role="alert" className="ui-notice is-error">تعذر التحقق من الحالة الحالية.</p>}
      {!status && !failed && <p className="ui-help" role="status">جارٍ قراءة حالة الخدمة…</p>}
      {status && <>
        {!status.private_inputs_approved && <p className="ui-notice is-warning">إرسال المحتوى الخاص للمزوّد غير مفعّل. لا يجري تحليل محادثات المستخدمين.</p>}
        <dl className="ui-facts">
          <div><dt>طلبات اليوم</dt><dd>{status.daily_requests} / {status.daily_limit}</dd></div>
          <div><dt>رسائل في الانتظار</dt><dd>{status.pending.count}</dd></div>
          <div><dt>تجاوزت ٤٨ ساعة</dt><dd className={status.overdue_reviews ? 'ui-tone-error' : ''}>{status.overdue_reviews}</dd></div>
          <div><dt>آخر تحليل ناجح</dt><dd style={{ fontSize: 13 }}>{status.last_success_at ? formatDateTime(status.last_success_at) : 'لا يوجد'}</dd></div>
          {status.last_failure_code && <div><dt>آخر عطل</dt><dd dir="ltr" style={{ fontSize: 12.5 }}>{status.last_failure_code}</dd></div>}
        </dl>
      </>}
    </div>
  </aside>;
}

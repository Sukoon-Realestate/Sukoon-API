'use client';

import React, { Suspense, useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { canOpenAdminPath } from '../../../../../lib/admin-access';
import Link from '@/components/ui/AdminLink';
import { TableScroll } from '@/components/ui/TableScroll';
import { Header } from '@/components/layout/Header';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/Toast';
import { Flag, Eye, UserX } from 'lucide-react';
import { fetchReports, fetchReportMetrics, takeReportAction } from '@/lib/api/reports';
import { ReportItem, ReportMetrics } from '@/lib/api/types';
import { Avatar, Empty, Notice, SearchField, SkeletonRows, formatNumber } from '@/components/admin/ui';

type Tab = 'active' | 'suspended' | 'banned';

function ReportsQueue() {
  const reportId = useSearchParams().get('id');
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [metrics, setMetrics] = useState<ReportMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [target, setTarget] = useState<ReportItem | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    let current = true;
    fetchReportMetrics().then(res => { if (current && res) setMetrics(res); }).catch(() => { if (current) setMetrics(null); });
    return () => { current = false; };
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadReports() {
      setIsLoading(true);
      setError('');
      setReports([]);
      try {
        if (reportId !== null && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(reportId)) throw new Error('معرف البلاغ غير صالح.');
        const res = await fetchReports(reportId !== null ? { id: reportId } : { status: activeTab }, controller.signal);
        if (!controller.signal.aborted && res?.results) {
          if (reportId !== null && res.results.some(item => item.id !== reportId)) throw new Error('البلاغ المستلم لا يطابق البلاغ المطلوب.');
          setReports(res.results);
        }
      } catch {
        if (!controller.signal.aborted) setError('تعذر تحميل البلاغات المطلوبة. تحقق من المعرف والصلاحية ثم أعد المحاولة.');
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }
    loadReports();
    return () => controller.abort();
  }, [activeTab, reportId, refresh]);

  const filteredReports = useMemo(() => {
    const query = searchQuery.trim();
    return reports.filter((report) => {
      const matchesSearch = !query ||
        report.reportedUser.includes(query) ||
        report.reason.includes(query) ||
        report.reporter.includes(query);
      if (!matchesSearch) return false;
      if (reportId !== null) return report.id === reportId;
      if (activeTab === 'suspended') return report.status === 'موقوف مؤقتاً' || report.status === 'suspended';
      if (activeTab === 'banned') return report.status === 'محظور نهائياً' || report.status === 'banned';
      return report.status === 'نشط' || report.status === 'active';
    });
  }, [reports, searchQuery, reportId, activeTab]);

  const handleSuspendUser = async () => {
    if (!target) return;
    const report = target;
    try {
      await takeReportAction(report.id, 'suspend_user', 'إيقاف بناء على بلاغ مخالفة');
      setReports((prev) => prev.map((r) => (r.id === report.id ? { ...r, status: 'موقوف مؤقتاً' } : r)));
      showToast(`تم إيقاف حساب ${report.reportedUser} وتحديث حالة البلاغ`, 'success');
      setRefresh(value => value + 1);
    } catch {
      showToast('لم تتأكد النتيجة. حدّث السجل الأصلي قبل إعادة المحاولة.', 'error');
    } finally {
      setTarget(null);
    }
  };

  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: 'active', label: 'بلاغات نشطة', count: metrics?.active },
    { id: 'suspended', label: 'موقوف مؤقتًا', count: metrics?.suspended },
    { id: 'banned', label: 'محظور نهائيًا', count: metrics?.banned },
  ];
  const canUsers = canOpenAdminPath(user?.allowedPaths, '/users');

  return (
    <div className="admin-page">
      <Header
        title="بلاغات المستخدمين"
        subtitle="بلاغات المستخدمين والنظام الآلي ضد الحسابات. كل بلاغ يحتاج مراجعة بشرية قبل أي إجراء."
        onRefresh={() => setRefresh(value => value + 1)}
        refreshing={isLoading}
      />

      <div className="admin-page-body">
        {error && <Notice tone="error" action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(value => value + 1)}>إعادة المحاولة</button>}>{error}</Notice>}
        {reportId !== null && <Notice tone="info" title="متابعة بلاغ محدد" action={<Link className="ui-btn ui-btn-sm" href="/users/reports">عرض كل البلاغات</Link>}>
          المعرّف: <bdi>{reportId}</bdi>
        </Notice>}

        <section className="ui-panel is-clip" aria-label="طابور البلاغات" aria-busy={isLoading}>
          <div className="ui-toolbar">
            {reportId === null ? <div className="ui-segmented" role="group" aria-label="حالة الحساب المُبلّغ عنه">
              {tabs.map(tab => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id} onClick={() => setActiveTab(tab.id)}>
                {tab.label}<span className="ui-count">{typeof tab.count === 'number' ? formatNumber(tab.count) : '—'}</span>
              </button>)}
            </div> : <span className="ui-label">البلاغ المطلوب</span>}
            <SearchField value={searchQuery} onChange={setSearchQuery} placeholder="الاسم أو السبب أو المُبلِّغ…" label="بحث في البلاغات" />
          </div>
          <div style={{ padding: '.9rem 1.25rem 0' }}>
            <Notice tone="warning" role="status">النظام الآلي يرصد البريد المزعج والاحتيال واللغة المسيئة، لكن مستوى الأتمتة لا يُغني عن قراءة البلاغ قبل الإيقاف.</Notice>
          </div>

          {isLoading ? <SkeletonRows rows={5} label="جارٍ تحميل البلاغات…" />
            : filteredReports.length === 0 ? (
              <Empty icon={Flag} tone={error ? 'error' : undefined}
                title={error ? 'لم تتأكد نتيجة القراءة' : reportId !== null ? 'البلاغ المحدد غير متاح' : 'لا توجد بلاغات هنا'}
                description={error ? 'أعد المحاولة بعد التحقق من الاتصال.' : reportId !== null ? 'لم يُفتح بلاغ بديل. عد إلى القائمة الكاملة.' : searchQuery ? 'لا توجد نتائج لهذا البحث.' : 'لا توجد بلاغات بهذه الحالة حاليًا.'} />
            ) : (
              <TableScroll label="جدول البلاغات">
                <table className="ui-table">
                  <thead>
                    <tr>
                      <th>المُبلّغ عنه</th>
                      <th>سبب البلاغ</th>
                      <th>المُبلِّغ</th>
                      <th>التاريخ</th>
                      <th>الأتمتة</th>
                      <th className="is-actions"><span className="sr-only">إجراء</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReports.map((report) => {
                      const reviewHref = report.chatPolicyCaseId ? '/reports/chat-policy' : `/users/${report.reportedUserId}`;
                      return <tr key={report.id}>
                        <td>
                          <div className="ui-cell-main">
                            <Avatar name={report.reportedUser} />
                            <div>
                              <span className="ui-cell-title">{report.reportedUser}</span>
                              <span className="ui-cell-sub">{report.userType}</span>
                            </div>
                          </div>
                        </td>
                        <td style={{ minWidth: '14rem' }}>{report.reason}</td>
                        <td className="is-muted">{report.reporter}</td>
                        <td className="is-muted is-nowrap">{report.date}</td>
                        <td><StatusBadge type="automation" value={report.automationLevelDisplay || report.automation_level} /></td>
                        <td className="is-actions">
                          <div>
                            {canOpenAdminPath(user?.allowedPaths, report.chatPolicyCaseId ? '/reports/chat-policy' : '/users') && <Link href={reviewHref} className="ui-btn ui-btn-sm">
                              <Eye aria-hidden size={15} />{report.chatPolicyCaseId ? 'ملف المحادثة' : 'الملف'}
                            </Link>}
                            {!report.chatPolicyCaseId && canUsers && activeTab === 'active' && reportId === null && <button type="button" className="ui-btn ui-btn-sm ui-btn-danger" onClick={() => setTarget(report)}>
                              <UserX aria-hidden size={15} />إيقاف
                            </button>}
                          </div>
                        </td>
                      </tr>;
                    })}
                  </tbody>
                </table>
              </TableScroll>
            )}
        </section>
      </div>

      {target && <ConfirmModal
        isOpen
        title={`إيقاف حساب ${target.reportedUser}`}
        description={`سبب البلاغ: ${target.reason}. سيُوقف الحساب مؤقتًا ويُحدَّث البلاغ، ويُسجَّل الإجراء في سجل التدقيق.`}
        confirmLabel="إيقاف الحساب"
        confirmVariant="danger"
        onConfirm={handleSuspendUser}
        onCancel={() => setTarget(null)}
      />}
    </div>
  );
}

export default function ReportsQueuePage() {
  return <Suspense fallback={<div className="admin-page"><div className="admin-state" role="status"><span className="ui-spin" aria-hidden />جارٍ تحميل البلاغات…</div></div>}><ReportsQueue /></Suspense>;
}

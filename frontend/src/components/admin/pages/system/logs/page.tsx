'use client';

import React, { useState, useEffect, useRef } from 'react';
import { TableScroll } from '@/components/ui/TableScroll';
import { Header } from '@/components/layout/Header';
import { Search, Download } from 'lucide-react';
import { fetchAuditLogs } from '@/lib/api/system';
import { Pagination } from '@/components/ui/Pagination';
import { auditLogPage, downloadAuditLogPage, type AuditLogPage } from '@/lib/api/auditLogs';

export default function SystemAuditLogsPage() {
  type AuditType = 'all' | 'system' | 'users' | 'props' | 'kyc';
  const [query, setQuery] = useState({ type: 'all' as AuditType, search: '', page: 1 });
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; page: AuditLogPage | null; failed: boolean }>({
    key: '', page: null, failed: false,
  });
  const [exportMessage, setExportMessage] = useState('');
  const [exportFailed, setExportFailed] = useState(false);
  const version = useRef(0);
  const requestKey = JSON.stringify([query.type, query.search, query.page, retry]);
  const activeTab = query.type;
  const searchQuery = query.search;
  const isLoading = result.key !== requestKey;
  const hasError = !isLoading && result.failed;
  const currentPage = !isLoading && !hasError ? result.page : null;
  const logs = currentPage?.results ?? [];

  function filter(type: AuditType, search: string) {
    if (type === query.type && search === query.search) return;
    version.current += 1;
    setExportMessage('');
    setQuery({ type, search, page: 1 });
  }

  function changePage(page: number) {
    if (!currentPage || !Number.isSafeInteger(page) || page < 1 ||
        page > currentPage.total_pages || page === query.page) return;
    version.current += 1;
    setExportMessage('');
    setQuery({ ...query, page });
  }

  function exportPage() {
    if (!currentPage || logs.length === 0) return;
    try {
      downloadAuditLogPage(currentPage);
      setExportFailed(false);
      setExportMessage(`تم تجهيز ${logs.length} سجل من الصفحة ${query.page} للتنزيل.`);
    } catch {
      setExportFailed(true);
      setExportMessage('تعذر تجهيز ملف CSV. أعد المحاولة.');
    }
  }

  useEffect(() => {
    let cancelled = false;
    const requestVersion = ++version.current;
    const timer = setTimeout(async () => {
      try {
        const response = await fetchAuditLogs({
          type: query.type,
          search: query.search.trim() || undefined,
          page: query.page,
        });
        const page = auditLogPage(response, query.page);
        if (!cancelled && requestVersion === version.current) {
          setResult({ key: requestKey, page, failed: false });
        }
      } catch {
        if (!cancelled && requestVersion === version.current) {
          setResult({ key: requestKey, page: null, failed: true });
        }
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query.type, query.search, query.page, requestKey]);

  const tabs: Array<[AuditType, string]> = [['all', 'كل الإجراءات'], ['kyc', 'التوثيق'], ['props', 'العقارات'], ['users', 'المستخدمون'], ['system', 'النظام']];
  const badgeTone: Record<string, string> = { 'KYC': 'is-success', 'عقار': 'is-info', 'مستخدم': 'is-warning', 'دور': 'is-neutral', 'دعم': 'is-info', 'بلاغ': 'is-error', 'نظام': 'is-neutral' };

  return (
    <div className="admin-page">
      <Header
        title="سجل النشاط"
        subtitle="كل إجراء إداري مسجل: من نفّذه، وعلى ماذا، ومتى."
      />

      <div className="admin-page-body">
        {exportMessage && <p role={exportFailed ? 'alert' : 'status'} className={`ui-notice ${exportFailed ? 'is-error' : 'is-success'}`}><span>{exportMessage}</span></p>}

        <section className="ui-panel is-clip" aria-label="سجل النشاط">
          <div className="ui-toolbar">
            <div className="ui-segmented" role="group" aria-label="نوع الإجراء">
              {tabs.map(([type, label]) => <button key={type} type="button" aria-pressed={activeTab === type} onClick={() => filter(type, query.search)}>{label}</button>)}
            </div>
            <div className="ui-actions">
              <label className="ui-search">
                <Search aria-hidden size={16} />
                <input
                  type="search"
                  placeholder="بحث في السجل…"
                  aria-label="بحث في السجل"
                  value={searchQuery}
                  onChange={(e) => filter(query.type, e.target.value)}
                />
              </label>
              <button type="button" onClick={exportPage} disabled={!currentPage || logs.length === 0} className="ui-btn" title="تصدير الصفحة المعروضة فقط وفق البحث والتصفية الحاليين">
                <Download aria-hidden size={16} />تصدير الصفحة CSV
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="ui-loading" role="status"><span className="ui-spin" aria-hidden />جاري تحميل السجل…</div>
          ) : hasError ? (
            <div className="ui-empty">
              <div role="alert" className="ui-notice is-error"><span>تعذر تحميل سجل النشاط. لا يمكن تأكيد النتائج.</span></div>
              <button type="button" onClick={() => { setExportMessage(''); setRetry(value => value + 1); }} className="ui-btn">إعادة المحاولة</button>
            </div>
          ) : logs.length === 0 ? (
            <div className="ui-empty"><strong>لا توجد سجلات مطابقة</strong><p>غيّر نوع الإجراء أو كلمة البحث.</p></div>
          ) : (
            <TableScroll label="جدول سجل النشاط">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th>الوقت</th>
                    <th>الإجراء</th>
                    <th>النوع</th>
                    <th>المستهدف</th>
                    <th>المشرف</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="is-muted is-nowrap" dir="ltr" style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{log.time}</td>
                      <td style={{ fontWeight: 600, minWidth: '14rem' }}>{log.action}</td>
                      <td><span className={`ui-badge ${badgeTone[log.typeBadge] ?? 'is-neutral'}`}>{log.typeBadge}</span></td>
                      <td className="is-muted">{log.target}</td>
                      <td style={{ fontWeight: 600 }}>{log.operator}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
          {currentPage && <Pagination currentPage={currentPage.page}
            totalPages={currentPage.total_pages} totalItems={currentPage.count}
            itemsPerPage={currentPage.per_page} onPageChange={changePage} />}
        </section>
        <p className="ui-help">تصدير CSV يشمل سجلات الصفحة المعروضة فقط وفق البحث والتصفية الحاليين، وليس جميع صفحات السجل.</p>
      </div>
    </div>
  );
}

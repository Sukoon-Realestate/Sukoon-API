'use client';

import React, { useState, useEffect, useRef } from 'react';
import { TableScroll } from '@/components/ui/TableScroll';
import { Header } from '@/components/layout/Header';
import { Search } from 'lucide-react';
import { fetchTransactions } from '@/lib/api/financials';
import { Pagination } from '@/components/ui/Pagination';
import { PaginatedResponse, TransactionItem } from '@/lib/api/types';

type TransactionStatus = 'all' | 'paid' | 'pending' | 'refunded';
type TransactionPage = PaginatedResponse<TransactionItem> & {
  page: number;
  per_page: number;
  total_pages: number;
};

function transactionPage(response: unknown, requestedPage: number): TransactionPage {
  const value = response as Partial<TransactionPage> | null;
  if (!value || !Array.isArray(value.results) ||
      !Number.isSafeInteger(value.page) || value.page !== requestedPage ||
      !Number.isSafeInteger(value.per_page) || value.per_page! < 1 ||
      !Number.isSafeInteger(value.count) || value.count! < 0 ||
      !Number.isSafeInteger(value.total_pages) || value.total_pages! < 1) {
    throw new Error('بيانات تصفح المعاملات غير صالحة.');
  }
  const { page, per_page: perPage, count, total_pages: totalPages } = value as TransactionPage;
  if (totalPages !== Math.max(1, Math.ceil(count / perPage)) || page > totalPages ||
      value.results.length !== Math.min(perPage, Math.max(0, count - (page - 1) * perPage)) ||
      value.next !== (page < totalPages ? `?page=${page + 1}` : null) ||
      value.previous !== (page > 1 ? `?page=${page - 1}` : null)) {
    throw new Error('بيانات تصفح المعاملات غير صالحة.');
  }
  return value as TransactionPage;
}

export default function FinancialTransactionsPage() {
  const [query, setQuery] = useState({ status: 'all' as TransactionStatus, search: '', page: 1 });
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; page: TransactionPage | null; failed: boolean }>({
    key: '', page: null, failed: false,
  });
  const requestVersion = useRef(0);
  const requestKey = JSON.stringify([query.status, query.search, query.page, retry]);
  const activeTab = query.status;
  const searchQuery = query.search;
  const isLoading = result.key !== requestKey;
  const hasError = !isLoading && result.failed;
  const currentPage = !isLoading && !hasError ? result.page : null;
  const transactions = currentPage?.results ?? [];

  function filter(status: TransactionStatus, search: string) {
    if (status === query.status && search === query.search) return;
    requestVersion.current += 1;
    setQuery({ status, search, page: 1 });
  }

  function changePage(page: number) {
    if (!currentPage || !Number.isSafeInteger(page) || page < 1 ||
        page > currentPage.total_pages || page === query.page) return;
    requestVersion.current += 1;
    setQuery({ ...query, page });
  }

  useEffect(() => {
    let isCancelled = false;
    const version = ++requestVersion.current;
    const timer = setTimeout(async () => {
      try {
        const response = await fetchTransactions({
          status: query.status,
          search: query.search.trim() || undefined,
          page: query.page,
        });
        const page = transactionPage(response, query.page);
        if (!isCancelled && version === requestVersion.current) {
          setResult({ key: requestKey, page, failed: false });
        }
      } catch {
        if (!isCancelled && version === requestVersion.current) {
          setResult({ key: requestKey, page: null, failed: true });
        }
      }
    }, 300);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [query.status, query.search, query.page, requestKey]);

  const tabs: Array<[TransactionStatus, string]> = [['all', 'الكل'], ['paid', 'مدفوع'], ['pending', 'معلق'], ['refunded', 'مسترد']];
  const tone: Record<string, string> = { 'مدفوع': 'is-success', 'معلق': 'is-warning', 'مسترد': 'is-error' };

  return (
    <div className="admin-page">
      <Header
        title="سجل المعاملات المالية"
        subtitle="إيجارات المنصة، رسوم التوثيق، والاسترداد كما رُحّلت في السجل المالي."
      />

      <div className="admin-page-body">
        {hasError && (
          <div role="alert" className="ui-notice is-error">
            <div><strong>تعذر تحميل المعاملات</strong><p>أعد المحاولة لقراءة الصفحة الحالية.</p></div>
            <button
              type="button"
              onClick={() => { requestVersion.current += 1; setRetry((value) => value + 1); }}
              className="ui-btn ui-btn-sm"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        <section className="ui-panel is-clip" aria-label="المعاملات">
          <div className="ui-toolbar">
            <div className="ui-segmented" role="group" aria-label="حالة المعاملة">
              {tabs.map(([status, label]) => <button key={status} type="button" aria-pressed={activeTab === status} onClick={() => filter(status, searchQuery)}>{label}</button>)}
            </div>
            <label className="ui-search">
              <Search aria-hidden size={16} />
              <input
                type="search"
                placeholder="بحث برقم المعاملة…"
                value={searchQuery}
                aria-label="بحث برقم المعاملة"
                onChange={(e) => filter(activeTab, e.target.value)}
              />
            </label>
          </div>

          <div aria-busy={isLoading}>
            {isLoading ? (
              <div className="ui-loading" role="status"><span className="ui-spin" aria-hidden />جاري تحميل المعاملات…</div>
            ) : hasError ? null : transactions.length === 0 ? (
              <div className="ui-empty"><strong>لا توجد معاملات مطابقة</strong><p>غيّر الحالة أو رقم المعاملة.</p></div>
            ) : (
              <TableScroll label="جدول المعاملات">
                <table className="ui-table">
                  <thead>
                    <tr>
                      <th>رقم المعاملة</th>
                      <th>الوصف</th>
                      <th>المالك</th>
                      <th>المستأجر</th>
                      <th className="is-num">المبلغ</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((txn) => (
                      <tr key={txn.id}>
                        <td className="is-nowrap" dir="ltr" style={{ textAlign: 'right', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12.5 }}>{txn.id}</td>
                        <td style={{ minWidth: '14rem', fontWeight: 600 }}>{txn.description}</td>
                        <td className="is-muted">{txn.landlord}</td>
                        <td>{txn.tenant}</td>
                        <td className={`is-num is-nowrap ${txn.isPositive ? 'ui-tone-success' : 'ui-tone-error'}`} dir="ltr" style={{ fontWeight: 700 }}>{txn.amount}</td>
                        <td><span className={`ui-badge is-dot ${tone[txn.status] ?? 'is-neutral'}`}>{txn.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            )}
          </div>
          {currentPage && (
            <nav aria-label="صفحات المعاملات المالية">
              <p role="status" aria-live="polite" className="sr-only">
                الصفحة {currentPage.page} من {currentPage.total_pages} — إجمالي المعاملات: {currentPage.count}
              </p>
              <Pagination
                currentPage={currentPage.page}
                totalPages={currentPage.total_pages}
                totalItems={currentPage.count}
                itemsPerPage={currentPage.per_page}
                onPageChange={changePage}
              />
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}

'use client';

import { Header } from '@/components/layout/Header';

import { useEffect, useState } from 'react';
import Link from '@/components/ui/AdminLink';
import { Pagination } from '@/components/ui/Pagination';
import { TableScroll } from '@/components/ui/TableScroll';
import { ArrowUpRight, CheckCircle2, Clock3, Inbox, LifeBuoy, Timer } from 'lucide-react';
import { Avatar, Empty, Notice, SkeletonRows, Stat, Stats, StatusPill, countLabel, durationLabel, formatNumber } from '@/components/admin/ui';
import { fetchSupportMetrics, fetchSupportTickets } from '../../lib/api/support';
import { SupportMetrics, SupportTicket } from '../../lib/api/types';

const PAGE_SIZE = 20;
const TABS = [
  ['all', 'كل التذاكر'],
  ['high', 'تصعيد المشرفين'],
  ['landlord', 'الملاك'],
  ['tenant', 'الباحثون'],
] as const;

export default function SupportInbox() {
  const [tab, setTab] = useState('all');
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [metrics, setMetrics] = useState<SupportMetrics | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const queryKey = JSON.stringify([tab, page, refresh]);
  const [loadedKey, setLoadedKey] = useState('');
  const busy = loadedKey !== queryKey;
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([fetchSupportTickets({ tab, page, page_size: PAGE_SIZE }, controller.signal), fetchSupportMetrics(controller.signal)])
      .then(([result, values]) => {
        if (controller.signal.aborted) return;
        setTickets(result.results); setCount(result.count); setMetrics(values); setError('');
      }).catch(e => { if (!controller.signal.aborted) { setTickets([]); setMetrics(null); setError(e.message || 'تعذر تحميل التذاكر.'); } })
      .finally(() => { if (!controller.signal.aborted) setLoadedKey(queryKey); });
    return () => controller.abort();
  }, [tab, page, refresh, queryKey]);

  const showMetric = (value: number | string | undefined) => busy && !metrics ? '…' : typeof value === 'number' ? formatNumber(value) : value || '—';

  return <div className="admin-page">
    <Header
      title="تذاكر الدعم"
      subtitle="المحادثات المحفوظة، إسناد المسؤول، ومتابعة التصعيد حتى الحل."
      onRefresh={() => setRefresh(value => value + 1)}
      refreshing={busy}
    />
    <div className="admin-page-body">
      {!busy && error && <Notice tone="error" title="تعذر تحميل التذاكر" action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(value => value + 1)}>إعادة المحاولة</button>}>{error}</Notice>}

      <Stats label="مؤشرات الدعم">
        <Stat icon={Inbox} label="مفتوحة" value={showMetric(metrics?.openTickets)} tone={metrics?.openTickets ? 'info' : undefined} hint="بانتظار أول رد أو إسناد" />
        <Stat icon={Clock3} label="قيد المعالجة" value={showMetric(metrics?.inProgress)} tone={metrics?.inProgress ? 'warning' : undefined} />
        <Stat icon={CheckCircle2} label="محلولة اليوم" value={showMetric(metrics?.solvedToday)} tone={metrics?.solvedToday ? 'success' : undefined} />
        <Stat icon={Timer} label="متوسط مدة الحل" value={showMetric(durationLabel(metrics?.avgResolutionTime))} hint="حسب التذاكر المغلقة المسجلة" />
      </Stats>

      <section className="ui-panel is-clip" aria-label="قائمة التذاكر" aria-busy={busy}>
        <div className="ui-toolbar">
          <nav className="ui-segmented" aria-label="تصفية التذاكر">
            {TABS.map(([value, label]) => <button type="button" aria-pressed={tab === value} key={value} disabled={busy && tab !== value}
              onClick={() => { setTab(value); setPage(1); }}>{label}</button>)}
          </nav>
          {!busy && !error && <span className="admin-page-meta">{count === 0 ? 'لا توجد تذاكر' : countLabel(count, { one: 'تذكرة واحدة', two: 'تذكرتان', few: 'تذاكر', many: 'تذكرة' })}</span>}
        </div>

        {busy ? <SkeletonRows rows={6} label="جارٍ تحميل التذاكر…" />
          : tickets.length === 0 ? (!error && <Empty icon={LifeBuoy} title="لا توجد تذاكر ضمن هذا القسم" description={tab === 'high' ? 'لا توجد تذاكر مصعّدة للمشرفين حاليًا.' : 'ستظهر التذاكر الجديدة هنا فور وصولها.'} />)
          : <TableScroll label="جدول التذاكر">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>الموضوع</th>
                  <th>صاحب الطلب</th>
                  <th>الأولوية</th>
                  <th>الحالة</th>
                  <th>المسؤول</th>
                  <th>آخر نشاط</th>
                  <th className="is-actions"><span className="sr-only">فتح</span></th>
                </tr>
              </thead>
              <tbody>
                {tickets.map(ticket => {
                  const href = `/support/${encodeURIComponent(ticket.rawId || ticket.id)}`;
                  return <tr key={ticket.id}>
                    <td style={{ minWidth: '16rem' }}>
                      <Link href={href} className="ui-cell-title">{ticket.subject}</Link>
                      <span className="ui-cell-sub" dir="ltr" style={{ textAlign: 'right' }}>#{ticket.id}</span>
                    </td>
                    <td>
                      <div className="ui-cell-main">
                        <Avatar name={ticket.user} size="sm" />
                        <div><span className="ui-cell-title">{ticket.user}</span><span className="ui-cell-sub">{ticket.userType}</span></div>
                      </div>
                    </td>
                    <td><StatusPill value={ticket.priority} /></td>
                    <td><StatusPill value={ticket.status} /></td>
                    <td className={ticket.assignedTo ? 'is-nowrap' : 'is-muted is-nowrap'}>{ticket.assignedTo || 'لم تُسند بعد'}</td>
                    <td className="is-muted is-nowrap">{ticket.timeAgo}</td>
                    <td className="is-actions"><div><Link className="ui-btn ui-btn-sm" href={href}>فتح التذكرة<ArrowUpRight aria-hidden size={15} style={{ transform: 'scaleX(-1)' }} /></Link></div></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </TableScroll>}

        {!busy && <Pagination currentPage={page} totalItems={count} itemsPerPage={PAGE_SIZE} onPageChange={setPage} />}
      </section>
    </div>
  </div>;
}

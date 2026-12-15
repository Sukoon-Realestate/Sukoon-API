'use client';

import { useEffect, useState } from 'react';
import Link from '@/components/ui/AdminLink';
import { TableScroll } from '@/components/ui/TableScroll';
import { Header } from '@/components/layout/Header';
import { fetchReportsOverview } from '@/lib/api/reports';
import type { ReportsOverviewStats } from '@/lib/api/types';
import { CalendarCheck, CheckCircle2, Flag, PieChart, Timer, TriangleAlert } from 'lucide-react';
import { Empty, Notice, Panel, Stat, Stats, StatusPill, durationLabel, formatDateTime } from '@/components/admin/ui';

const tabs = [['all', 'كل البلاغات'], ['خلاف', 'خلاف'], ['بلاغ عقار', 'بلاغ عقار'], ['بلاغ مستخدم', 'بلاغ مستخدم']];
export default function ReportsOverviewPage() {
  const [tab, setTab] = useState('all');
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ key: number; data: ReportsOverviewStats | null } | null>(null);
  const current = result?.key === refresh ? result : null;
  const loading = !current;
  const data = current?.data;
  useEffect(() => {
    const controller = new AbortController();
    void fetchReportsOverview(controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key: refresh, data });
    }).catch(() => { if (!controller.signal.aborted) setResult({ key: refresh, data: null }); });
    return () => controller.abort();
  }, [refresh]);
  const tickets = data?.tickets.filter(item => tab === 'all' || item.type === tab) ?? [];
  const reasonsTotal = data?.disputeReasons.reduce((sum, item) => sum + item.count, 0) ?? 0;
  return <div className="admin-page">
    <Header title="متابعة البلاغات" subtitle="أحدث البلاغات ونتائج مراجعتها، أسبابها، وسجل المعاينات."
      lastUpdated={data ? formatDateTime(data.measured_at) : 'لم تكتمل القراءة'}
      onRefresh={() => setRefresh(value => value + 1)} refreshing={loading} />
    <main className="admin-page-body" aria-busy={loading}>
      {current && !data && <Notice tone="error" role="alert" action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(value => value + 1)}>إعادة المحاولة</button>}>تعذر تحميل البلاغات. أعد المحاولة للتحقق من حالتها الحالية.</Notice>}
      {loading && !data && <div className="ui-panel"><div className="ui-loading" role="status"><span className="ui-spin" aria-hidden />جارٍ تحميل البلاغات…</div></div>}
      {data && <>
        <Stats label="مؤشرات البلاغات">
          <Stat icon={Flag} label="البلاغات النشطة" value={data.metrics.openTickets} tone="warning" href="/users/reports" />
          <Stat icon={TriangleAlert} label="خلافات نشطة" value={data.metrics.activeDisputes} hint="الاحتيال والوصف وأسباب أخرى" />
          <Stat icon={CheckCircle2} label="حُسمت اليوم" value={data.metrics.solvedToday} tone="success" />
          <Stat icon={Timer} label="متوسط وقت الحل" value={durationLabel(data.metrics.avgResolutionTime)} />
        </Stats>
        <section className="ui-panel is-clip" aria-label="البلاغات الحالية">
          <div className="ui-panel-head is-divided" style={{ alignItems: 'center' }}><div><h2 className="ui-panel-title"><Flag aria-hidden size={18} />أحدث 20 بلاغًا</h2></div>
            <div className="ui-segmented" role="group" aria-label="نوع البلاغ">{tabs.map(([value, label]) => <button type="button" key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>{label}</button>)}</div>
          </div>
          {!tickets.length ? <Empty icon={Flag} title="لا توجد بلاغات مطابقة" description="لا توجد بلاغات من هذا النوع في هذه القراءة." /> : <TableScroll label="أحدث البلاغات"><table className="ui-table">
            <thead><tr>{['البلاغ', 'الموضوع', 'المُبلِّغ', 'النوع', 'الحالة', 'المراجع'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{tickets.map(ticket => <tr key={ticket.rawId ?? ticket.id}>
              <th scope="row" className="is-nowrap" style={{ fontWeight: 600 }}>{ticket.rawId ? <Link className="ui-cell-title" href={`/users/reports?id=${encodeURIComponent(ticket.rawId)}`}>{ticket.id}</Link> : ticket.id}</th>
              <td style={{ minWidth: '14rem' }}>{ticket.subject}</td><td className="is-muted">{ticket.reporter}</td><td><span className="ui-badge is-neutral">{ticket.type}</span></td><td><StatusPill value={ticket.status} /></td><td className="is-muted">{ticket.reviewer || '—'}</td>
            </tr>)}</tbody>
          </table></TableScroll>}
        </section>
        <div className="ui-grid-2">
          <Panel title="أسباب البلاغات المسجلة" icon={PieChart} description={`جميع الحالات، بما فيها المغلقة. الإجمالي: ${reasonsTotal}`} aria-label="أسباب البلاغات">
            {!data.disputeReasons.length ? <p className="ui-help">لا توجد أسباب مسجلة.</p> : <ul className="ui-grid" style={{ gap: '.9rem' }}>{data.disputeReasons.map(item => <li key={item.title} className="ui-grid" style={{ gap: '.35rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.75rem', fontSize: 13 }}><span style={{ fontWeight: 600 }}>{item.title}</span><span className="ui-help">{item.count}</span></div>
              <div className="ui-meter" aria-hidden><span style={{ width: `${reasonsTotal ? item.count / reasonsTotal * 100 : 0}%` }} /></div>
            </li>)}</ul>}
          </Panel>
          <Panel title="آخر المعاينات المسجلة" icon={CalendarCheck} bodyClassName="none" clip aria-label="سجل المعاينات">
            {!data.bookingLog.length ? <p className="ui-panel-body ui-help">لا توجد معاينات مسجلة.</p> : <ul className="ui-list">{data.bookingLog.map(item => <li key={item.id}>
              <div className="ui-list-main"><span className="ui-list-title">{item.title}</span><span className="ui-list-sub" dir="ltr" style={{ textAlign: 'right' }}>{item.id}</span></div>
              <StatusPill value={item.status} />
            </li>)}</ul>}
          </Panel>
        </div>
      </>}
    </main>
  </div>;
}

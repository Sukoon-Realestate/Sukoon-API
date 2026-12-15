'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronLeft, ClipboardCheck, Headphones, IdCard, ListChecks, PieChart, UserRoundMinus, Wallet } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import Link from '@/components/ui/AdminLink';
import { useAuth } from '@/context/AuthContext';
import { BarChartComponent } from '../ui/BarChartComponent';
import { ActivityFeed } from '../ui/ActivityFeed';
import { MetricCard, METRIC_DESTINATIONS } from '../ui/MetricCard';
import { SkeletonLoader } from '../ui/SkeletonLoader';
import { Notice, Panel, Stats, formatDateTime, formatNumber } from '../admin/ui';
import { fetchDashboardStats } from '../../lib/api/dashboard';
import { fetchAdminFollowups, type AdminFollowups } from '../../lib/api/followups';
import { fetchFinancialSummary } from '../../lib/api/financials';
import { canOpenAdminPath } from '../../lib/admin-access';
import type { DashboardStatsResponse, FinancialSummary } from '../../lib/api/types';

type Result = { key: string; dashboard: DashboardStatsResponse | null; followups: AdminFollowups | null; financials: FinancialSummary | null; errors: string[] };
const QUEUE_ICONS: Record<string, typeof ListChecks> = {
  '/admin/kyc': IdCard, '/admin/properties/review': ClipboardCheck, '/admin/support': Headphones, '/admin/account-closure': UserRoundMinus,
};

export default function OverviewDashboard() {
  const { user } = useAuth();
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const canFinance = canOpenAdminPath(user?.allowedPaths, '/financials');
  const key = `${user?.id}:${canFinance}:${refresh}`;
  const current = result?.key === key ? result : null;
  const loading = current === null;
  useEffect(() => {
    const controller = new AbortController();
    void Promise.allSettled([fetchDashboardStats(controller.signal), fetchAdminFollowups(controller.signal),
      canFinance ? fetchFinancialSummary(controller.signal) : Promise.resolve(null)]).then(([dashboard, followups, financials]) => {
      if (controller.signal.aborted) return;
      setResult({ key, dashboard: dashboard.status === 'fulfilled' ? dashboard.value : null,
        followups: followups.status === 'fulfilled' ? followups.value : null,
        financials: financials.status === 'fulfilled' ? financials.value : null,
        errors: [dashboard.status === 'rejected' ? 'ملخص المنصة' : '', followups.status === 'rejected' ? 'مهام المتابعة' : '',
          financials.status === 'rejected' ? 'الملخص المالي' : ''].filter(Boolean) });
    });
    return () => controller.abort();
  }, [key, canFinance]);
  // Keep the previous reading on screen while a refresh is in flight.
  const shown = current ?? result;
  const dashboard = shown?.dashboard;
  const followups = shown?.followups;
  const finance = shown?.financials;
  const distribution = dashboard?.user_distribution;
  const queue = followups?.results.filter(row => canOpenAdminPath(user?.allowedPaths, row.href.replace(/^\/admin/, '') || '/')) ?? [];
  const landlordShare = distribution && distribution.total > 0 ? Math.round((distribution.landlords / distribution.total) * 100) : 0;
  return <div dir="rtl" className="admin-page">
    <Header title="ملخص المنصة" subtitle="مؤشرات المنصة والمهام المتاحة لصلاحياتك الحالية."
      lastUpdated={dashboard ? formatDateTime(dashboard.period.measured_at) : loading ? 'جارٍ القراءة…' : 'لم تكتمل القراءة'}
      onRefresh={() => setRefresh(value => value + 1)} refreshing={loading} />
    <div className="admin-page-body" aria-busy={loading}>
      {!!current?.errors.length && <Notice tone="error" title={`تعذر تحميل: ${current.errors.join('، ')}`}
        action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(value => value + 1)}>إعادة المحاولة</button>}>
        <p>بقية الأقسام معروضة من آخر قراءة ناجحة.</p>
      </Notice>}

      {dashboard ? <Stats label="مؤشرات المنصة">
        {dashboard.metrics.map(metric => <MetricCard key={`${metric.icon}:${metric.title}`} metric={metric}
          href={canOpenAdminPath(user?.allowedPaths, METRIC_DESTINATIONS[metric.icon]) ? undefined : ''} />)}
      </Stats> : loading ? <SkeletonLoader variant="metric" count={4} /> : null}

      <div className="ui-grid-main">
        {dashboard ? <BarChartComponent title="الحسابات الجديدة" data={dashboard.chart_data} periodLabel="آخر 30 يومًا"
          description={`من ${formatDateTime(dashboard.period.from, false)} إلى ${formatDateTime(dashboard.period.through, false)} · يمثل كل عمود خمسة أيام.`} />
          : <Panel title="الحسابات الجديدة" description={loading ? 'جارٍ تحميل القراءة…' : 'القراءة غير متاحة الآن.'}><span className="ui-skeleton" style={{ height: '13rem', borderRadius: 12 }} /></Panel>}

        <Panel title="يحتاج إلى متابعة" icon={ListChecks} divided bodyClassName="none"
          description={followups ? `قراءة المهام: ${formatDateTime(followups.measured_at)}` : loading ? 'جارٍ تحميل المهام…' : 'تعذّر تحميل قوائم المتابعة.'}
          footer={followups ? <span>قد تتداخل التذاكر المصعّدة مع المسندة؛ لذلك لا تُجمع الأعداد.</span> : undefined}>
          {followups ? (queue.length === 0 ? <div className="ui-empty"><span className="ui-empty-symbol"><ListChecks aria-hidden /></span><h3>لا توجد قوائم متابعة لهذا الدور</h3></div>
            : <ul className="ui-list">{queue.map(row => {
              const Icon = QUEUE_ICONS[row.href] ?? ListChecks;
              return <li key={row.id} style={{ padding: 0 }}>
                <Link href={row.href.replace(/^\/admin/, '') || '/'} style={{ display: 'flex', alignItems: 'center', gap: '.8rem', padding: '.85rem 1.25rem', width: '100%', textDecoration: 'none', color: 'inherit' }}>
                  <span className={`ui-list-icon ${row.count > 0 ? '' : 'is-neutral'}`}><Icon aria-hidden size={17} /></span>
                  <span className="ui-list-main"><span className="ui-list-title">{row.title}</span>{row.count === 0 && <span className="ui-list-sub">لا شيء معلق</span>}</span>
                  <strong className="tabular" style={{ fontSize: '1.15rem', color: row.count > 0 ? 'var(--text)' : 'var(--muted)' }}>{formatNumber(row.count)}</strong>
                  <ChevronLeft aria-hidden size={16} style={{ color: 'var(--muted)' }} />
                </Link>
              </li>;
            })}</ul>) : <SkeletonLoaderList />}
        </Panel>
      </div>

      <div className={canFinance ? 'ui-grid-3' : 'ui-grid-2'}>
        <Panel title="توزيع الحسابات" icon={PieChart} description={distribution ? `${formatNumber(distribution.total)} حساب مسجل` : undefined}>
          {distribution ? <div style={{ display: 'grid', gap: '1rem' }}>
            <div className="ui-meter" role="img" aria-label={`أصحاب عقارات ${formatNumber(distribution.landlords)}، حسابات أخرى ${formatNumber(distribution.tenants)}`}>
              <span style={{ width: `${landlordShare}%` }} /><span style={{ width: `${100 - landlordShare}%`, background: 'color-mix(in srgb, var(--accent) 35%, var(--surface))' }} />
            </div>
            <div className="ui-legend">
              <span><i />أصحاب عقارات <strong>{formatNumber(distribution.landlords)}</strong></span>
              <span><i style={{ background: 'color-mix(in srgb, var(--accent) 35%, var(--surface))' }} />حسابات أخرى <strong>{formatNumber(distribution.tenants)}</strong></span>
            </div>
            <dl className="ui-kv">
              <div><dt>حسابات موثقة الهوية</dt><dd className="ui-tone-success">{formatNumber(distribution.verified)}</dd></div>
              <div><dt>طلبات توثيق معلقة</dt><dd className="ui-tone-warning">{formatNumber(distribution.pending)}</dd></div>
              <div><dt>حسابات موقوفة</dt><dd className="ui-tone-error">{formatNumber(distribution.suspended)}</dd></div>
            </dl>
          </div> : <p className="ui-help">{loading ? 'جارٍ التحميل…' : 'غير متاح'}</p>}
        </Panel>

        {canFinance && <Panel title="إيرادات هذا الشهر" icon={Wallet} description="الإيراد المرحّل في السجل المحاسبي بالجنيه المصري.">
          {finance ? <div style={{ display: 'grid', gap: '.9rem' }}>
            <strong className="ui-stat-value" style={{ fontSize: '2rem' }}>{finance.metrics.totalRevenueMonth}</strong>
            <p className="ui-help">مستحقات الإيجار والتأمين والعمولات غير المكتسبة منفصلة عن هذا الرقم.</p>
            <Link className="ui-btn ui-btn-soft" href="/financials" style={{ justifySelf: 'start' }}>تفاصيل الإيرادات<ArrowLeft aria-hidden size={15} /></Link>
          </div> : <p className="ui-help">{loading ? 'جارٍ التحميل…' : 'غير متاح'}</p>}
        </Panel>}

        {dashboard ? <ActivityFeed activities={dashboard.recent_activities.slice(0, 6)} showViewAll={canOpenAdminPath(user?.allowedPaths, '/system/logs')} />
          : <Panel title="آخر الأنشطة المسجلة"><p className="ui-help">{loading ? 'جارٍ التحميل…' : 'غير متاح'}</p></Panel>}
      </div>
    </div>
  </div>;
}

function SkeletonLoaderList() {
  return <SkeletonLoader variant="table-row" count={4} />;
}

'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/Header';
import { BarChartComponent } from '../ui/BarChartComponent';
import { fetchAnalyticsStats } from '../../lib/api/analytics';
import type { AnalyticsPeriod, AnalyticsStats } from '../../lib/api/types';
import { MapPin, ShieldCheck, Building2 } from 'lucide-react';
import { Notice, Panel, Stat, Stats, deltaOf } from '../admin/ui';

type Result = { key: string; data: AnalyticsStats | null; error: string };

function measuredAt(value: string) {
  return new Date(value).toLocaleString('ar-EG-u-nu-latn');
}

export default function AnalyticsReports() {
  const [period, setPeriod] = useState<AnalyticsPeriod>('30');
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${period}:${refresh}`;
  const current = result?.key === key ? result : null;
  const stats = current?.data;
  const busy = current === null;

  useEffect(() => {
    const controller = new AbortController();
    void fetchAnalyticsStats(period, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key, data, error: '' });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, data: null, error: 'تعذر تحميل التحليلات لهذه الفترة. أعد المحاولة.' });
    });
    return () => controller.abort();
  }, [period, key]);

  const maxRegion = stats ? Math.max(1, ...stats.topRegions.map(item => item.count)) : 1;
  return <div className="admin-page">
    <Header title="التحليلات" subtitle="طلبات المعاينة والتقييمات خلال الفترة، وحالة الحسابات والعقارات الحالية."
      lastUpdated={stats ? measuredAt(stats.snapshot_measured_at) : 'لم تُحمّل البيانات'}
      onRefresh={() => setRefresh(value => value + 1)} refreshing={busy}
      actions={<div className="ui-segmented" role="group" aria-label="فترة التحليلات">
        {(['7', '30', '90'] as const).map(value => <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>آخر {value} يومًا</button>)}
      </div>} />
    <main className="admin-page-body" aria-busy={busy}>
      {current?.error && <Notice tone="error" role="alert" action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(value => value + 1)}>إعادة المحاولة</button>}>{current.error}</Notice>}
      {busy && !stats && <div className="ui-panel"><div className="ui-loading" role="status"><span className="ui-spin" aria-hidden />جارٍ تحميل التحليلات…</div></div>}
      {stats && <>
        <Stats label="مؤشرات الأداء">
          <Stat label="طلبات المعاينة" value={stats.visitRequests} delta={deltaOf(stats.visitRequestsChange)} />
          <Stat label="طلبات بحضور مؤكد" value={stats.completedVisits} delta={deltaOf(stats.completedVisitsChange)} />
          <Stat label="متوسط التقييم المسجل" value={stats.avgRating} delta={deltaOf(stats.avgRatingChange)} />
          <Stat label="معدل الاحتفاظ" value={stats.retentionRate} delta={deltaOf(stats.retentionRateChange)} />
        </Stats>
        <div className="ui-grid-main">
          <div className="ui-grid" style={{ gap: '.75rem' }}>
            <BarChartComponent title="طلبات المعاينة خلال الفترة" description="كل عمود يمثل 24 ساعة بدءًا من بداية الفترة." data={stats.dailyChart} periodLabel={`${stats.period.days} يومًا`} />
            <details className="ui-details"><summary>عرض أعداد الطلبات بالتاريخ</summary>
              <div className="ui-table-wrap" style={{ maxHeight: '18rem' }}><table className="ui-table"><caption className="sr-only">بداية كل فترة وعدد الطلبات</caption>
                <thead><tr><th scope="col">البداية</th><th scope="col" className="is-num">الطلبات</th></tr></thead><tbody>
                  {stats.dailyChart.map(row => <tr key={row.from}><th scope="row" style={{ fontWeight: 500 }}>{measuredAt(row.from)}</th><td className="is-num">{row.value}</td></tr>)}
                </tbody></table></div>
            </details>
          </div>
          <Panel title="أكثر المناطق طلبًا للمعاينة" icon={MapPin} description="حسب طلبات الفترة والمنطقة المسجلة حاليًا للعقار. الطلبات دون منطقة لا تدخل هذا التوزيع.">
            {stats.topRegions.length === 0 ? <p className="ui-help">لا توجد طلبات ذات منطقة مسجلة خلال الفترة.</p>
              : <ul className="ui-grid" style={{ gap: '.9rem' }}>{stats.topRegions.map(region => <li key={region.name} className="ui-grid" style={{ gap: '.35rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.75rem', fontSize: 13 }}><span style={{ fontWeight: 600 }}>{region.name}</span><span className="ui-help">{region.count} طلب</span></div>
                <div className="ui-meter" aria-hidden><span style={{ width: `${region.count / maxRegion * 100}%` }} /></div>
              </li>)}</ul>}
          </Panel>
        </div>
        <h2 className="ui-section-title">الحالة الحالية عند القياس <small>لا تتقيد بالفترة المختارة</small></h2>
        <div className="ui-grid-2">
          <Panel title="آخر حالة توثيق لكل حساب" icon={ShieldCheck}><dl className="ui-kv">
            {stats.kycBreakdown.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.count} <span className="ui-help">({item.pct})</span></dd></div>)}
          </dl></Panel>
          <Panel title="حالات مراجعة العقارات" icon={Building2} footer={<p className="ui-help">الاعتماد حالة مراجعة، ولا يثبت إتاحة السكن للحجز.</p>}><dl className="ui-kv">
            {stats.propertyActivity.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.count}</dd></div>)}
          </dl></Panel>
        </div>
        <p className="ui-help">من {measuredAt(stats.period.from)} إلى {measuredAt(stats.period.through)}. تُحسب الطلبات حسب تاريخ إنشائها، والمكتملة منها حسب إفادة حضور محفوظة حتى وقت القياس. التقييمات حسب تاريخ تسجيلها.</p>
      </>}
    </main>
  </div>;
}

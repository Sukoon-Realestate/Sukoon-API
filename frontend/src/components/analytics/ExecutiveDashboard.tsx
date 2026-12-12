'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/Header';
import { BarChartComponent } from '../ui/BarChartComponent';
import { fetchExecutiveDashboardStats } from '../../lib/api/dashboard';
import type { ExecutiveDashboardStats } from '../../lib/api/types';
import { Activity, UsersRound } from 'lucide-react';
import { Notice, Panel, Stat, Stats, deltaOf, formatDateTime, formatNumber } from '../admin/ui';


export default function ExecutiveDashboard() {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; data: ExecutiveDashboardStats | null; error: string } | null>(null);
  const current = result?.attempt === attempt ? result : null;
  const data = current?.data;
  useEffect(() => {
    const controller = new AbortController();
    void fetchExecutiveDashboardStats(controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ attempt, data, error: '' });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ attempt, data: null, error: 'تعذر تحميل مؤشرات الإدارة. أعد المحاولة.' });
    });
    return () => controller.abort();
  }, [attempt]);
  const dist = data?.userDistribution;
  const distRows: Array<[string, number, string]> = dist ? [
    ['حسابات لها عقارات مدرجة', dist.landlords, 'var(--accent)'],
    ['حسابات دون عقار مدرج', dist.tenants, 'var(--info)'],
  ] : [];
  return <div className="admin-page">
    <Header title="التقرير التنفيذي" subtitle="مؤشرات من السجلات الحالية والنشاط المسجل خلال آخر 30 يومًا."
      lastUpdated={data ? formatDateTime(data.period.measured_at) : 'لم تُحمّل البيانات'}
      onRefresh={() => setAttempt(value => value + 1)} refreshing={!current} />
    <main className="admin-page-body">
      {current?.error && <Notice tone="error" role="alert" action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setAttempt(value => value + 1)}>إعادة المحاولة</button>}>{current.error}</Notice>}
      {!current && !data && <div className="ui-stats" aria-label="جارٍ تحميل المؤشرات" role="status">{Array.from({ length: 5 }, (_, i) => <div key={i} className="ui-stat"><span className="ui-skeleton" style={{ width: '60%' }} /><span className="ui-skeleton" style={{ width: '40%', height: '1.6rem', marginTop: '.6rem' }} /></div>)}</div>}
      {data && <>
        <Stats label="مؤشرات الإدارة">
          {data.executiveMetrics.map(metric => <Stat key={metric.title} label={metric.title} value={metric.value} delta={deltaOf(metric.change)} hint={deltaOf(metric.change) ? 'مقارنة بالفترة السابقة' : undefined} />)}
        </Stats>
        <div className="ui-grid-2">
          <BarChartComponent title="تسجيل الحسابات" description="حسابات جديدة يوميًا خلال الفترة." data={data.monthlyUserChartData} periodLabel="30 يومًا" />
          <BarChartComponent title="البلاغات المسجلة" description="بلاغات جديدة يوميًا خلال الفترة." data={data.reportTrendData} color="red" periodLabel="30 يومًا" />
        </div>
        <div className="ui-grid-2">
          <Panel title="حالة الحسابات الحالية" icon={UsersRound}>
            <div className="ui-grid" style={{ gap: '1rem' }}>
              <div className="ui-meter" aria-hidden style={{ height: '.65rem' }}>{distRows.map(([label, value, color]) => <span key={label} style={{ width: `${dist && dist.total ? value / dist.total * 100 : 0}%`, background: color }} />)}</div>
              <dl className="ui-kv">
                {([
                  ['إجمالي الحسابات', data.userDistribution.total, ''],
                  ...distRows,
                  ['حسابات موثقة الهوية', data.userDistribution.verified, ''],
                  ['حسابات موقوفة', data.userDistribution.suspended, ''],
                ] as Array<[string, number, string]>).map(([label, value, color]) => <div key={label}><dt style={{ display: 'inline-flex', alignItems: 'center', gap: '.45rem' }}>{color && <i aria-hidden style={{ width: '.6rem', height: '.6rem', borderRadius: 3, background: color }} />}{label}</dt><dd>{formatNumber(value)}</dd></div>)}
              </dl>
            </div>
          </Panel>
          <Panel title="آخر الأنشطة" icon={Activity} description="التسجيل والعقارات والتوثيق." bodyClassName="none" clip>
            {data.executiveActivities.length === 0 ? <p className="ui-panel-body ui-help">لا توجد أنشطة مسجلة.</p> : <ul className="ui-list">
              {data.executiveActivities.map(item => <li key={item.id}><div className="ui-list-main"><span className="ui-list-title">{item.title}</span><span className="ui-list-sub">{item.time} · {item.role}</span></div></li>)}
            </ul>}
          </Panel>
        </div>
        <p className="ui-help">الفترة من {formatDateTime(data.period.from)} إلى {formatDateTime(data.period.through)} بتوقيت النظام، واليوم الحالي حتى وقت القياس. الحساب المفعّل لا يعني أنه متصل الآن، واعتماد العقار لا يثبت إتاحته للحجز.</p>
      </>}
    </main>
  </div>;
}

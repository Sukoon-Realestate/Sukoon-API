'use client';

import React, { useEffect, useState } from 'react';
import { Header } from '@/components/layout/Header';
import { fetchSystemHealth } from '../../lib/api/system';
import { ApiError } from '../../lib/api/client';
import type { SystemHealth } from '../../lib/api/types';

const unavailable = 'غير متاح';
const seconds = (value: number | null | undefined) => value == null ? unavailable : `${Math.round(value)} ثانية`;
const millis = (value: number | null | undefined) => value == null ? unavailable : `${value.toLocaleString('ar-EG', { maximumFractionDigits: 1 })} مللي ثانية`;
const date = (value: string | number | null | undefined) => value == null ? unavailable : new Date(value).toLocaleString('ar-EG');
const stateLabels: Record<string, string> = { measured: 'قياسات متاحة', no_samples: 'لا توجد طلبات مسجلة في النافذة', unavailable, disabled: 'غير مفعّل' };
const incidentLabels: Record<string, string> = {
  'runtime.telemetry': 'تعذر جمع القياسات', 'runtime.api_errors': 'أخطاء الاستجابة',
  'runtime.api_latency': 'زمن الاستجابة', 'runtime.memory': 'استخدام الذاكرة',
  'runtime.scheduler': 'تشغيل المهام المجدولة', 'runtime.queue_backlog': 'تراكم الطابور',
  'runtime.queue_delay': 'تأخر المهام',
};

export function SystemHealthReadings({ data }: { data: SystemHealth }) {
  const t = data.telemetry;
  const incidents = data.incidents ?? [];
  const windowLabel = t ? `خلال نافذة القياس: ${seconds(t.window_seconds)}` : 'فترة القياس غير متاحة';
  const database = data.metrics.dbStatus === 'Reachable' ? 'الاتصال متاح' : 'الاتصال غير مؤكد';
  const reachable = data.metrics.dbStatus === 'Reachable';
  const openIncidents = incidents.filter(item => item.state === 'open').length;
  return <>
    <div className="ui-stats" role="group" aria-label="المؤشرات الرئيسية">
      {[
        ['التوفر التاريخي', unavailable, 'لا يتوفر قياس تاريخي لنسبة التوفر.', ''],
        ['متوسط استجابة API', millis(t?.average_ms), windowLabel, ''],
        ['أخطاء الخادم 5xx', t?.server_errors ?? unavailable, windowLabel, t?.server_errors ? 'ui-tone-error' : ''],
        ['قاعدة البيانات', database, `وقت فحص الاتصال: ${date(data.metrics.dbSub)}`, reachable ? 'ui-tone-success' : 'ui-tone-warning'],
      ].map(([label, value, description, tone]) => <dl className="ui-stat" key={label}>
        <dt className="ui-stat-label">{label}</dt><dd className={`ui-stat-value ${value === unavailable ? 'is-muted' : tone}`}>{value}</dd>
        <dd className="ui-stat-hint">{description}</dd>
      </dl>)}
    </div>
    {openIncidents > 0 && <p className="ui-notice is-error" role="status"><span><strong>{openIncidents} تنبيه تشغيلي مفتوح</strong> راجع قسم التنبيهات أدناه.</span></p>}
    <div className="ui-grid-main">
      <div className="ui-grid">
        {t && <section className="ui-panel" aria-label="القياسات المسجلة">
          <div className="ui-panel-head"><div><h2 className="ui-panel-title">القياسات المسجلة</h2><p className="ui-panel-desc">الحالة: {stateLabels[t.state] ?? unavailable} · {windowLabel}</p></div></div>
          <div className="ui-panel-body ui-grid" style={{ gap: '1rem' }}>
            <dl className="ui-facts">
              <div><dt>عدد الطلبات</dt><dd>{t.requests ?? unavailable}</dd></div>
              <div><dt>نسبة أخطاء الخادم</dt><dd>{t.error_rate == null ? unavailable : `${(t.error_rate * 100).toLocaleString('ar-EG', { maximumFractionDigits: 2 })}%`}</dd></div>
              <div><dt>زمن 95٪ من الطلبات (p95)</dt><dd>{t.p95_upper_ms != null ? `حتى ${millis(t.p95_upper_ms)}`
                : t.p95_lower_ms != null ? `يتجاوز ${millis(t.p95_lower_ms)}` : unavailable}</dd></div>
              <div><dt>ذاكرة الحاوية</dt><dd>{t.memory.ratio == null ? unavailable : `${(t.memory.ratio * 100).toLocaleString('ar-EG', { maximumFractionDigits: 1 })}%`}</dd></div>
              <div><dt>المهام المنتظرة</dt><dd>{t.queue?.pending ?? unavailable} · {stateLabels[t.queue?.state ?? 'unavailable'] ?? unavailable}</dd></div>
              <div><dt>عمر أقدم مهمة</dt><dd>{seconds(t.queue?.oldest_seconds)}</dd></div>
            </dl>
            {t.memory.ratio != null && <div className="ui-meter" aria-hidden><span style={{ width: `${Math.min(100, t.memory.ratio * 100)}%`, background: t.memory.ratio > .85 ? 'var(--error)' : t.memory.ratio > .7 ? 'var(--warning)' : 'var(--accent)' }} /></div>}
            <p className={`ui-notice ${t.runtime == null ? 'is-warning' : t.runtime.failures.length ? 'is-error' : 'is-success'}`}><span>تشغيل العمال والجدولة: {t.runtime == null ? 'غير مؤكد' : t.runtime.failures.length ? 'توجد حالات تحتاج متابعة' : 'لم تُرصد أعطال في هذه القراءة'}</span></p>
            {!!t.runtime?.failures.length && <ul className="ui-chips">{t.runtime.failures.map(code => <li key={code} dir="ltr" className="ui-badge is-error">{code}</li>)}</ul>}
            <p className="ui-help">إصدار الخدمة: <bdi dir="ltr">{t.release_sha || unavailable}</bdi></p>
          </div>
        </section>}
        <section className="ui-panel is-clip" aria-label="أداء المسارات">
          <div className="ui-panel-head is-divided"><div><h2 className="ui-panel-title">أداء مسارات API</h2><p className="ui-panel-desc">{windowLabel}</p></div></div>
          {!t?.routes.length ? <p className="ui-panel-body ui-help">لا تتوفر قياسات للمسارات في هذه القراءة.</p> : <ul className="ui-list">{t.routes.map(row => <li key={row.route}>
            <div className="ui-list-main">
              <span className="ui-list-title" dir="ltr" style={{ textAlign: 'right', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12.5 }}>{row.route}</span>
              <span className="ui-list-sub">الطلبات: {row.requests} · أخطاء 5xx: {row.errors} · متوسط الاستجابة: {row.requests ? millis(row.duration_ms / row.requests) : unavailable}</span>
            </div>
            {row.errors > 0 && <span className="ui-badge is-dot is-error">أخطاء</span>}
          </li>)}</ul>}
        </section>
      </div>
      <div className="ui-grid">
        <section className="ui-panel is-clip" aria-label="التنبيهات التشغيلية">
          <div className="ui-panel-head is-divided"><div><h2 className="ui-panel-title">التنبيهات التشغيلية المسجلة</h2><p className="ui-panel-desc">القياس المفقود لا يثبت استعادة الخدمة. الحالات المفتوحة تظل بحاجة إلى متابعة.</p></div></div>
          {!incidents.length ? <p className="ui-panel-body ui-help">لا توجد تنبيهات مسجلة.</p> : <ul className="ui-list">{incidents.map(item => <li key={item.code}>
            <span className={`ui-list-icon ${item.state === 'open' ? 'is-error' : 'is-neutral'}`} aria-hidden>!</span>
            <div className="ui-list-main">
              <span className="ui-list-title">{incidentLabels[item.code] ?? item.code} — {item.state === 'open' ? 'مفتوح' : 'تمت الاستعادة'}</span>
              <span className="ui-list-sub">مرات الحدوث: {item.occurrences} · بدأ: {date(item.opened_at)}{item.resolved_at && ` · تمت الاستعادة: ${date(item.resolved_at)}`}</span>
            </div>
          </li>)}</ul>}
        </section>
        <section className="ui-panel is-clip" aria-label="سجل التدقيق">
          <div className="ui-panel-head is-divided"><div><h2 className="ui-panel-title">أحدث عمليات الإدارة</h2></div></div>
          {!data.auditLogs.length ? <p className="ui-panel-body ui-help">لا توجد عمليات مسجلة.</p> : <ul className="ui-list">{data.auditLogs.slice(0, 6).map(log => <li key={log.id}>
            <div className="ui-list-main">
              <span className="ui-list-title">{log.action}</span>
              <span className="ui-list-sub">{log.operator} · {log.time}</span>
              <span className="ui-list-sub">{log.target}</span>
            </div>
            <span className="ui-badge is-neutral">{log.typeBadge}</span>
          </li>)}</ul>}
        </section>
      </div>
    </div>
  </>;
}

type Result = { key: number; data: SystemHealth | null; error: string };
export default function SystemHealthPage() {
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const busy = result?.key !== refresh;
  const data = result?.data;
  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem('sukoon_access_token');
    void fetchSystemHealth(controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key: refresh, data, error: '' });
    }).catch(error => {
      if (controller.signal.aborted) return;
      const denied = (error instanceof ApiError && [401, 403].includes(error.status)) || localStorage.getItem('sukoon_access_token') !== token;
      setResult(previous => ({ key: refresh, data: denied ? null : previous?.data ?? null,
        error: denied ? 'لم تعد هذه القراءة متاحة لهذه الجلسة أو الصلاحية.' : 'تعذر تحديث القياسات. أعد المحاولة.' }));
    });
    return () => controller.abort();
  }, [refresh]);

  return <div className="admin-page">
    <Header title="صحة النظام" subtitle="القياسات المسجلة، حالة المهام، التنبيهات التشغيلية، وأحدث عمليات الإدارة."
      lastUpdated={data?.telemetry ? date(data.telemetry.measured_at * 1000) : 'لم تكتمل القراءة'}
      onRefresh={() => setRefresh(value => value + 1)} refreshing={busy} />
    <main className="admin-page-body" aria-busy={busy}>
      {!busy && result?.error && <p role="alert" className="ui-notice is-error"><span>{result.error}{data && ' البيانات الظاهرة تخص آخر قراءة ناجحة، وليست نتيجة التحديث الحالي.'}</span></p>}
      {busy && data && <p role="status" className="ui-notice is-info"><span>البيانات الظاهرة تخص آخر قراءة ناجحة حتى اكتمال التحديث.</span></p>}
      {busy && !data && <div className="ui-panel"><div className="ui-loading" role="status"><span className="ui-spin" aria-hidden />جارٍ تحديث القياسات…</div></div>}
      {data && <SystemHealthReadings data={data} />}
    </main>
  </div>;
}

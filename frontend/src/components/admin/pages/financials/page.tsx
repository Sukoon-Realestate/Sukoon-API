'use client';

import React, { useState, useEffect } from 'react';
import Link from '@/components/ui/AdminLink';
import { Header } from '@/components/layout/Header';
import { BarChartComponent } from '@/components/ui/BarChartComponent';
import { ArrowLeftRight, Banknote, HandCoins, Home, Landmark, Receipt, Undo2 } from 'lucide-react';
import { fetchFinancialSummary } from '@/lib/api/financials';
import { FinancialSummary } from '@/lib/api/types';
import { Notice, Panel, Stat, Stats } from '@/components/admin/ui';

const BREAKDOWN = [
  { key: 'platformFees', label: 'عمولات مستحقة (مُرحّلة في السجل)', color: 'var(--accent)' },
  { key: 'subscriptions', label: 'إيرادات الاشتراكات', color: 'var(--info)' },
  { key: 'advertising', label: 'إيرادات الإعلانات', color: 'var(--warning)' },
] as const;

export default function FinancialDashboardPage() {
  const [data, setData] = useState<FinancialSummary | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [failed, setFailed] = useState(false);
  const isLoading = loadedKey !== refresh;

  useEffect(() => {
    let current = true;
    fetchFinancialSummary().then(res => { if (current) { setData(res); setFailed(false); } })
      .catch(() => { if (current) setFailed(true); })
      .finally(() => { if (current) setLoadedKey(refresh); });
    return () => { current = false; };
  }, [refresh]);

  const chartData = data?.sixMonthTrend?.map((item, idx) => ({ day: idx + 1, label: item.month || String(idx + 1), value: item.value, isCurrent: item.isCurrent })) ?? [];
  const value = (text?: string) => text ?? (isLoading ? '…' : null);
  const breakdown = data?.revenueBreakdown;

  return (
    <div className="admin-page">
      <Header
        title="الإيرادات"
        subtitle="الإيرادات المُرحّلة في السجل بالجنيه المصري، وتوزيعها على مصادرها خلال آخر ستة أشهر."
        onRefresh={() => setRefresh(v => v + 1)}
        refreshing={isLoading}
        actions={<Link href="/financials/transactions" className="ui-btn"><ArrowLeftRight aria-hidden size={16} />سجل المعاملات</Link>}
      />

      <div className="admin-page-body">
        {failed && !isLoading && <Notice tone="error" action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(v => v + 1)}>إعادة المحاولة</button>}>تعذر تحميل الملخص المالي.</Notice>}

        <Stats label="ملخص الشهر">
          <Stat icon={Banknote} label="إجمالي الإيرادات هذا الشهر" value={value(data?.metrics.totalRevenueMonth)} tone="success" />
          <Stat icon={Landmark} label="رسوم المنصة" value={value(data?.metrics.platformFees)} />
          <Stat icon={Receipt} label="معاملات نشطة" value={value(data?.metrics.activeTransactions)} href="/financials/transactions" />
          <Stat icon={Home} label="متوسط الإيجار" value={value(data?.metrics.avgRent)} />
        </Stats>

        <div className="ui-grid-main">
          <BarChartComponent title="الإيرادات خلال آخر 6 أشهر" description="المبالغ المُرحّلة فقط، والشهر الحالي مميَّز." data={chartData} periodLabel="6 أشهر" />

          <div className="ui-grid">
            <Panel title="مصادر الإيرادات" description="نصيب كل مصدر من إيرادات الشهر.">
              {breakdown ? <div className="ui-grid" style={{ gap: '1.1rem' }}>
                <div className="ui-meter" aria-hidden style={{ height: '.65rem' }}>
                  {BREAKDOWN.map(row => <span key={row.key} style={{ width: `${breakdown[row.key].percent}%`, background: row.color }} />)}
                </div>
                <dl className="ui-kv">
                  {BREAKDOWN.map(row => <div key={row.key}>
                    <dt style={{ display: 'inline-flex', alignItems: 'center', gap: '.5rem' }}><i aria-hidden style={{ width: '.6rem', height: '.6rem', borderRadius: 3, background: row.color }} />{row.label}</dt>
                    <dd><span style={{ fontVariantNumeric: 'tabular-nums' }}>{breakdown[row.key].value}</span> <span className="ui-help">· {Math.round(breakdown[row.key].percent)}٪</span></dd>
                  </div>)}
                </dl>
              </div> : isLoading ? <div className="ui-grid" style={{ gap: '.8rem' }}>{[80, 60, 70].map(w => <span key={w} className="ui-skeleton" style={{ width: `${w}%` }} />)}</div>
                : <p className="ui-help">التوزيع غير متاح.</p>}
            </Panel>

            <Panel title="عمليات مالية" bodyClassName="none">
              <nav className="ui-list" aria-label="عمليات مالية">
                <Link href="/financials/payouts"><span className="ui-list-icon" aria-hidden><HandCoins size={18} /></span><span className="ui-list-main"><span className="ui-list-title">مستحقات الملاك والتحويلات</span><span className="ui-list-sub">اعتماد دفعات الملاك وتنفيذها</span></span></Link>
                <Link href="/financials/refunds"><span className="ui-list-icon" aria-hidden><Undo2 size={18} /></span><span className="ui-list-main"><span className="ui-list-title">الاسترداد</span><span className="ui-list-sub">طلبات استرداد المستأجرين</span></span></Link>
              </nav>
            </Panel>
          </div>
        </div>

        <p className="ui-help">لا تشمل الأرقام التزامات الإيجار والتأمين والعمولات غير المستحقة. تسوية مزوّد الدفع تُدار بشكل مستقل.</p>
      </div>
    </div>
  );
}

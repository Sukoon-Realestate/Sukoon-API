'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from '@/components/ui/AdminLink';
import { TableScroll } from '@/components/ui/TableScroll';
import { Header } from '@/components/layout/Header';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AlertTriangle, CheckCircle2, ClipboardList, Hourglass, IdCard, ScanEye, XCircle } from 'lucide-react';
import { fetchKycQueue, fetchKycMetrics } from '@/lib/api/kyc';
import { KycRequest, KycMetrics } from '@/lib/api/types';
import { Avatar, Badge, Empty, Notice, SearchField, SkeletonRows, Stat, Stats, StatusPill, formatNumber } from '@/components/admin/ui';

type Tab = 'all' | 'pending' | 'tenants' | 'landlords';
const isPending = (req: KycRequest) => req.status === 'pending' || req.statusDisplay === 'انتظار المراجعة';

export default function KycReviewQueuePage() {
  const [activeTab, setActiveTab] = useState<Tab>('pending');
  const [search, setSearch] = useState('');
  const [requests, setRequests] = useState<KycRequest[]>([]);
  const [metrics, setMetrics] = useState<KycMetrics | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [loadError, setLoadError] = useState('');
  const isLoading = loadedKey !== refresh;

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([fetchKycQueue(), fetchKycMetrics()]).then(([queueRes, metricsRes]) => {
      if (cancelled) return;
      setRequests(queueRes.status === 'fulfilled' && queueRes.value?.results ? queueRes.value.results : []);
      setMetrics(metricsRes.status === 'fulfilled' && metricsRes.value ? metricsRes.value : null);
      setLoadError(queueRes.status === 'rejected' ? 'تعذر تحميل طلبات التوثيق. أعد المحاولة.' : metricsRes.status === 'rejected' ? 'تعذر تحميل مؤشرات اليوم؛ القائمة معروضة كما وصلت.' : '');
      setLoadedKey(refresh);
    });
    return () => { cancelled = true; };
  }, [refresh]);

  const counts = useMemo(() => ({
    all: requests.length,
    pending: requests.filter(isPending).length,
    tenants: requests.filter(r => r.type === 'مستأجر').length,
    landlords: requests.filter(r => r.type === 'مالك').length,
  }), [requests]);

  const filteredRequests = useMemo(() => {
    const query = search.trim().toLowerCase();
    return requests.filter((req) => {
      if (activeTab === 'tenants' && req.type !== 'مستأجر') return false;
      if (activeTab === 'landlords' && req.type !== 'مالك') return false;
      if (activeTab === 'pending' && !isPending(req)) return false;
      return !query || req.user.toLowerCase().includes(query) || req.nationalIdMask?.includes(query);
    });
  }, [requests, activeTab, search]);

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'pending', label: 'بانتظار المراجعة' },
    { id: 'all', label: 'كل الطلبات' },
    { id: 'tenants', label: 'مستأجرون' },
    { id: 'landlords', label: 'ملاك' },
  ];
  const metric = (value?: number) => metrics ? formatNumber(value) : isLoading ? '…' : null;

  return (
    <div className="admin-page">
      <Header
        title="طابور توثيق الهوية"
        subtitle="افحص بطاقات الهوية وصور التحقق، ثم اعتمد التوثيق أو ارفضه مع سبب واضح للمستخدم."
        onRefresh={() => setRefresh(v => v + 1)}
        refreshing={isLoading}
      />

      <div className="admin-page-body">
        {loadError && !isLoading && <Notice tone={requests.length ? 'warning' : 'error'} action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(v => v + 1)}>إعادة المحاولة</button>}>{loadError}</Notice>}

        <Stats label="مؤشرات التوثيق اليوم">
          <Stat icon={Hourglass} label="بانتظار المراجعة" value={metric(metrics?.pendingReview)} tone={metrics?.pendingReview ? 'warning' : undefined} />
          <Stat icon={ScanEye} label="روجع اليوم" value={metric(metrics?.reviewedToday)} />
          <Stat icon={CheckCircle2} label="قُبل اليوم" value={metric(metrics?.acceptedToday)} tone={metrics?.acceptedToday ? 'success' : undefined} />
          <Stat icon={XCircle} label="رُفض اليوم" value={metric(metrics?.rejectedToday)} tone={metrics?.rejectedToday ? 'error' : undefined} />
        </Stats>

        <section className="ui-panel is-clip" aria-label="طلبات التوثيق">
          <div className="ui-toolbar">
            <div className="ui-segmented" role="group" aria-label="تصفية الطلبات">
              {tabs.map(tab => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id} onClick={() => setActiveTab(tab.id)}>
                {tab.label}{!isLoading && <span className="ui-count">{formatNumber(counts[tab.id])}</span>}
              </button>)}
            </div>
            <SearchField value={search} onChange={setSearch} placeholder="ابحث باسم المستخدم…" label="بحث في طلبات التوثيق" />
          </div>

          {isLoading ? <SkeletonRows rows={5} label="جارٍ تحميل طلبات التوثيق…" />
            : filteredRequests.length === 0 ? (
              <Empty
                icon={activeTab === 'pending' && !search ? CheckCircle2 : ClipboardList}
                title={activeTab === 'pending' && !search ? 'لا طلبات بانتظار المراجعة' : 'لا توجد طلبات مطابقة'}
                description={activeTab === 'pending' && !search ? 'أنهيت الطابور. ستظهر الطلبات الجديدة هنا فور إرسالها.' : 'غيّر التصفية أو كلمة البحث.'}
              />
            ) : (
              <TableScroll label="جدول طلبات التوثيق">
                <table className="ui-table">
                  <thead>
                    <tr>
                      <th>المستخدم</th>
                      <th>النوع</th>
                      <th>رقم البطاقة</th>
                      <th>الانتظار</th>
                      <th>الحالة</th>
                      <th className="is-actions"><span className="sr-only">إجراء</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRequests.map((req) => (
                      <tr key={req.id}>
                        <td>
                          <div className="ui-cell-main">
                            <Avatar name={req.user} />
                            <div>
                              <Link href={`/kyc/review?id=${encodeURIComponent(req.id)}`} className="ui-cell-title">{req.user}</Link>
                              {req.hasWarning && <span className="ui-cell-sub"><Badge tone="warning" icon={AlertTriangle}>يحتاج تدقيقًا إضافيًا</Badge></span>}
                            </div>
                          </div>
                        </td>
                        <td><StatusBadge type="userType" value={req.type} /></td>
                        <td className="is-muted is-nowrap" dir="ltr" style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{req.nationalIdMask || '—'}</td>
                        <td className="is-muted is-nowrap">{req.waitTime || '—'}</td>
                        <td><StatusPill value={req.statusDisplay || req.status} /></td>
                        <td className="is-actions">
                          <div>
                            <Link href={`/kyc/review?id=${encodeURIComponent(req.id)}`} className={`ui-btn ui-btn-sm ${isPending(req) ? 'ui-btn-primary' : ''}`}>
                              <IdCard aria-hidden size={15} />{isPending(req) ? 'مراجعة' : 'عرض'}
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            )}
        </section>
      </div>
    </div>
  );
}

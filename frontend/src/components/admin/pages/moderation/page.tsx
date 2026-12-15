'use client';

import React, { useState, useEffect } from 'react';
import Link from '@/components/ui/AdminLink';
import { Header } from '@/components/layout/Header';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/Toast';
import { Image as ImageIcon, FileText, Trash2, Eye, ShieldCheck, ImageOff, PhoneOff, FileWarning, Ban } from 'lucide-react';
import { ModerationItem, ModerationMetrics } from '@/lib/api/types';
import {
  fetchModerationItems,
  fetchModerationMetrics,
  deleteModerationItem,
} from '@/lib/api/moderation';
import { Empty, Notice, SkeletonRows, Stat, Stats, StatusPill, formatNumber } from '@/components/admin/ui';

type Tab = 'all' | 'texts' | 'images';
const RISK_ORDER: Record<string, number> = { 'عالي': 0, 'متوسط': 1, 'منخفض': 2 };
const RISK_LABEL: Record<string, string> = { 'عالي': 'خطورة عالية', 'متوسط': 'خطورة متوسطة', 'منخفض': 'خطورة منخفضة' };

export default function ContentModerationPage() {
  const [activeTab, setActiveTab] = useState<Tab>('all');
  const [items, setItems] = useState<ModerationItem[]>([]);
  const [metrics, setMetrics] = useState<ModerationMetrics | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [loadError, setLoadError] = useState('');
  const [selectedToDelete, setSelectedToDelete] = useState<ModerationItem | null>(null);
  const isLoading = loadedKey !== refresh;
  const { showToast } = useToast();

  useEffect(() => {
    let current = true;
    void Promise.allSettled([fetchModerationItems(), fetchModerationMetrics()]).then(([itemsRes, metricsRes]) => {
      if (!current) return;
      setItems(itemsRes.status === 'fulfilled' && itemsRes.value?.results ? itemsRes.value.results : []);
      setMetrics(metricsRes.status === 'fulfilled' && metricsRes.value ? metricsRes.value : null);
      setLoadError(itemsRes.status === 'rejected' ? 'تعذر تحميل المحتوى المرصود. أعد المحاولة.' : '');
      setLoadedKey(refresh);
    });
    return () => { current = false; };
  }, [refresh]);

  const counts = { all: items.length, texts: items.filter(i => i.type === 'نصوص').length, images: items.filter(i => i.type === 'صور').length };
  const filteredItems = items
    .filter((item) => activeTab === 'texts' ? item.type === 'نصوص' : activeTab === 'images' ? item.type === 'صور' : true)
    .sort((a, b) => (RISK_ORDER[a.riskLevel] ?? 3) - (RISK_ORDER[b.riskLevel] ?? 3));

  const handleDeleteItem = async () => {
    if (!selectedToDelete) return;
    try {
      const targetId = selectedToDelete.rawId || selectedToDelete.property_id || selectedToDelete.id;
      await deleteModerationItem(targetId);
      setItems((prev) => prev.filter((i) => i.id !== selectedToDelete.id));
      showToast(`تم حذف المحتوى المخالف «${selectedToDelete.title}»`, 'success');
    } catch { showToast('لم تتأكد النتيجة. حدّث السجل الأصلي قبل إعادة المحاولة.', 'error'); } finally {
      setSelectedToDelete(null);
    }
  };

  const metric = (value?: number) => metrics ? formatNumber(value) : isLoading ? '…' : null;
  const tabs: Array<{ id: Tab; label: string }> = [{ id: 'all', label: 'الكل' }, { id: 'images', label: 'صور' }, { id: 'texts', label: 'نصوص' }];

  return (
    <div className="admin-page">
      <Header
        title="مراجعة المحتوى"
        subtitle="صور وأوصاف رصدها النظام كمخالفة محتملة، مرتبة حسب درجة الخطورة."
        onRefresh={() => setRefresh(v => v + 1)}
        refreshing={isLoading}
      />

      <div className="admin-page-body">
        {loadError && !isLoading && <Notice tone="error" action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(v => v + 1)}>إعادة المحاولة</button>}>{loadError}</Notice>}

        <Stats label="أنواع المخالفات المرصودة">
          <Stat icon={ImageOff} label="صور مشبوهة" value={metric(metrics?.suspiciousImages)} tone={metrics?.suspiciousImages ? 'error' : undefined} />
          <Stat icon={FileWarning} label="أوصاف مضللة" value={metric(metrics?.misleadingDesc)} tone={metrics?.misleadingDesc ? 'warning' : undefined} />
          <Stat icon={PhoneOff} label="أرقام هواتف داخل الصور" value={metric(metrics?.phoneNumInPhotos)} tone={metrics?.phoneNumInPhotos ? 'error' : undefined} />
          <Stat icon={Ban} label="محتوى غير لائق" value={metric(metrics?.inappropriateContent)} tone={metrics?.inappropriateContent ? 'warning' : undefined} />
        </Stats>

        <section className="ui-panel is-clip" aria-label="المحتوى بانتظار المراجعة" aria-busy={isLoading}>
          <div className="ui-toolbar">
            <div className="ui-segmented" role="group" aria-label="نوع المحتوى">
              {tabs.map(tab => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id} onClick={() => setActiveTab(tab.id)}>
                {tab.label}{!isLoading && <span className="ui-count">{formatNumber(counts[tab.id])}</span>}
              </button>)}
            </div>
            <span className="ui-help">الأعلى خطورة أولًا</span>
          </div>

          {isLoading ? <SkeletonRows rows={4} label="جارٍ تحميل المحتوى المرصود…" />
            : filteredItems.length === 0 ? <Empty icon={ShieldCheck} title="لا يوجد محتوى بانتظار المراجعة" description="لم يرصد النظام مخالفات جديدة في هذا القسم." />
            : <ul className="ui-list" aria-label="عناصر المراجعة">
              {filteredItems.map((item) => {
                const propertyId = item.property_id || item.rawId;
                return <li key={item.id}>
                  <span className={`ui-list-icon ${item.riskLevel === 'عالي' ? 'is-error' : item.riskLevel === 'متوسط' ? 'is-warning' : 'is-neutral'}`} aria-hidden>
                    {item.type === 'صور' ? <ImageIcon size={18} /> : <FileText size={18} />}
                  </span>
                  <div className="ui-list-main">
                    <span className="ui-list-title">{item.title}</span>
                    <span className="ui-list-sub">{item.type} · {item.reason}</span>
                  </div>
                  <StatusPill value={item.riskLevel} label={RISK_LABEL[item.riskLevel] ?? `خطورة ${item.riskLevel}`} />
                  <div className="ui-actions">
                    <Link href={propertyId ? `/properties/review?id=${encodeURIComponent(propertyId)}` : '/properties/review'} className="ui-btn ui-btn-sm">
                      <Eye aria-hidden size={15} />مراجعة العقار
                    </Link>
                    <button type="button" onClick={() => setSelectedToDelete(item)} className="ui-btn ui-btn-sm ui-btn-danger">
                      <Trash2 aria-hidden size={15} />حذف
                    </button>
                  </div>
                </li>;
              })}
            </ul>}
        </section>
      </div>

      <ConfirmModal
        isOpen={!!selectedToDelete}
        onClose={() => setSelectedToDelete(null)}
        onConfirm={handleDeleteItem}
        title={`حذف المحتوى المخالف: ${selectedToDelete?.title ?? ''}`}
        message="سيُزال هذا المحتوى من سكون ويُنبَّه الناشر بالسبب. لا يمكن التراجع عن الحذف."
        variant="danger"
        confirmText="تأكيد الحذف"
      />
    </div>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import Link from '@/components/ui/AdminLink';
import { TableScroll } from '@/components/ui/TableScroll';
import { Header } from '@/components/layout/Header';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { Building2, CheckCircle2, ClipboardCheck, Clock3, Eye, FilePenLine } from 'lucide-react';
import {
  fetchAdminProperties,
  fetchAdminPropertyMetrics,
} from '@/lib/api/properties';
import { PropertyItem, PropertyMetrics } from '@/lib/api/types';
import { Notice, SearchField, Stat, Stats, StatusPill, formatNumber, useDebouncedValue } from '@/components/admin/ui';

// The admin API accepts these Arabic labels as status filters.
const STATUS_TABS = [
  { id: 'all', label: 'الكل' },
  { id: 'قيد المراجعة', label: 'قيد المراجعة' },
  { id: 'مقبول', label: 'مقبول' },
  { id: 'تعديل', label: 'يحتاج تعديلًا' },
  { id: 'محظور', label: 'محظور' },
] as const;
const STATUS_LABELS: Record<string, string> = { 'تعديل': 'طلب تعديل' };

function place(prop: PropertyItem) {
  return prop.location || [prop.district, prop.city, prop.governorate].filter(Boolean).join('، ');
}

export default function PropertiesManagementPage() {
  const [searchInput, setSearchInput] = useState('');
  const searchQuery = useDebouncedValue(searchInput.trim(), 350);
  const [propertiesList, setPropertiesList] = useState<PropertyItem[]>([]);
  const [metrics, setMetrics] = useState<PropertyMetrics | null>(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState('');
  const queryKey = JSON.stringify([currentPage, itemsPerPage, searchQuery, typeFilter, statusFilter, refresh]);
  const isLoading = loadedKey !== queryKey;

  // A new search term starts from the first page (adjusted during render, not in an effect).
  const [pageQuery, setPageQuery] = useState(searchQuery);
  if (pageQuery !== searchQuery) { setPageQuery(searchQuery); setCurrentPage(1); }

  useEffect(() => {
    const controller = new AbortController();
    const params: import('@/lib/api/properties').FetchPropertiesParams = { page: currentPage, page_size: itemsPerPage };
    if (searchQuery) params.search = searchQuery;
    if (typeFilter !== 'all') params.property_type_id = typeFilter;
    if (statusFilter !== 'all') params.status = statusFilter;
    void Promise.allSettled([fetchAdminProperties(params, controller.signal), fetchAdminPropertyMetrics(controller.signal)]).then(([properties, metrics]) => {
      if (controller.signal.aborted) return;
      setPropertiesList(properties.status === 'fulfilled' ? properties.value.results : []);
      setTotalCount(properties.status === 'fulfilled' ? properties.value.count : 0);
      setMetrics(metrics.status === 'fulfilled' ? metrics.value : null);
      setLoadError(properties.status === 'rejected' || metrics.status === 'rejected' ? 'تعذر تحميل القائمة أو بعض إحصاءاتها. أعد المحاولة.' : '');
      setLoadedKey(queryKey);
    });
    return () => controller.abort();
  }, [queryKey, currentPage, itemsPerPage, searchQuery, typeFilter, statusFilter]);

  const handleResetFilters = () => {
    setSearchInput('');
    setTypeFilter('all');
    setStatusFilter('all');
    setCurrentPage(1);
  };
  const filtered = !!searchQuery || typeFilter !== 'all' || statusFilter !== 'all';
  const metric = (value?: number) => !metrics && isLoading ? '…' : metrics ? formatNumber(value) : null;

  return (
    <div className="admin-page">
      <Header
        title="إدارة العقارات"
        subtitle="كل العقارات المدرجة وحالة مراجعتها، مع الانتقال المباشر إلى قرار الموافقة أو طلب التعديل."
        onRefresh={() => setRefresh(value => value + 1)}
        refreshing={isLoading}
        actions={<Link href="/properties/review" className="ui-btn ui-btn-primary"><ClipboardCheck aria-hidden size={17} />طلبات المراجعة{metrics?.pending ? <span className="ui-count">{formatNumber(metrics.pending)}</span> : null}</Link>}
      />

      <div className="admin-page-body">
        {loadError && !isLoading && <Notice tone="error" action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(value => value + 1)}>إعادة المحاولة</button>}>{loadError}</Notice>}

        <Stats label="ملخص العقارات">
          <Stat icon={Building2} label="إجمالي العقارات" value={metric(metrics?.total)} />
          <Stat icon={CheckCircle2} label="نشط ومقبول" value={metric(metrics?.active)} tone="success"
            hint={metrics ? `${formatNumber(metrics.acceptedToday)} قُبل اليوم` : undefined} />
          <Stat icon={Clock3} label="قيد المراجعة" value={metric(metrics?.pending)} tone={metrics?.pending ? 'warning' : undefined} href="/properties/review" hint="افتح طابور المراجعة" />
          <Stat icon={FilePenLine} label="مرفوض أو يحتاج تعديلًا" value={metric(metrics?.rejected)} tone={metrics?.rejected ? 'error' : undefined}
            hint={metrics ? `${formatNumber(metrics.openReports)} بلاغ مفتوح` : undefined} />
        </Stats>

        <section className="ui-panel is-clip" aria-label="قائمة العقارات">
          <div className="ui-toolbar">
            <div className="ui-segmented" role="group" aria-label="حالة العقار">
              {STATUS_TABS.map(tab => <button key={tab.id} type="button" aria-pressed={statusFilter === tab.id}
                onClick={() => { setStatusFilter(tab.id); setCurrentPage(1); }}>{tab.label}</button>)}
            </div>
            <div className="ui-actions">
              <SearchField value={searchInput} onChange={setSearchInput} placeholder="العقار أو المالك أو المدينة…" label="بحث في العقارات" />
              <select aria-label="نوع العقار" className="ui-select" style={{ width: 'auto', minWidth: '10rem' }} value={typeFilter} disabled={isLoading || !metrics?.propertyTypes}
                onChange={event => { setTypeFilter(event.target.value); setCurrentPage(1); }}>
                <option value="all">جميع الأنواع</option>
                {metrics?.propertyTypes?.map(kind => <option key={kind.id} value={kind.id}>
                  {kind.name}{kind.is_active ? '' : ' — موقوف للاختيار الجديد'}
                </option>)}
              </select>
            </div>
          </div>
          {!isLoading && !metrics?.propertyTypes && <div style={{ padding: '.75rem 1.25rem 0' }}><Notice tone="warning" role="status">تعذر تحميل أنواع العقارات؛ التصفية حسب النوع غير متاحة حاليًا.</Notice></div>}

          {isLoading ? <SkeletonLoader variant="table-row" count={6} />
            : propertiesList.length === 0 ? (
              <EmptyState
                icon={<Building2 aria-hidden />}
                title={filtered ? 'لا يوجد عقار يطابق التصفية' : 'لا توجد عقارات مدرجة بعد'}
                description={filtered ? 'ابحث باسم العقار أو المالك، أو غيّر الحالة والنوع.' : 'ستظهر العقارات هنا فور إرسالها من الملاك.'}
                actionLabel="إعادة ضبط التصفية"
                onAction={filtered ? handleResetFilters : undefined}
              />
            ) : (
              <TableScroll label="جدول العقارات">
                <table className="ui-table">
                  <thead>
                    <tr>
                      <th>العقار</th>
                      <th>المالك</th>
                      <th>النوع</th>
                      <th>الحالة</th>
                      <th className="is-num">السعر</th>
                      <th className="is-num">المشاهدات</th>
                      <th className="is-actions"><span className="sr-only">الإجراءات</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {propertiesList.map((prop) => {
                      const image = prop.main_image || prop.image;
                      return <tr key={prop.id}>
                        <td style={{ minWidth: '15rem' }}>
                          <div className="ui-cell-main">
                            <span className="ui-thumb" aria-hidden>
                              {/* eslint-disable-next-line @next/next/no-img-element -- signed media URLs are served as-is */}
                              {image ? <img src={image} alt="" loading="lazy" /> : <Building2 size={18} />}
                            </span>
                            <div>
                              <Link href={`/properties/${prop.id}`} className="ui-cell-title">{prop.title}</Link>
                              <span className="ui-cell-sub">{place(prop) || 'الموقع غير محدد'}</span>
                            </div>
                          </div>
                        </td>
                        <td>{prop.owner || prop.owner_name ? <span className="ui-cell-title">{prop.owner || prop.owner_name}</span> : <span className="is-muted">—</span>}</td>
                        <td><span className="ui-badge is-neutral">{prop.type || prop.property_type || '—'}</span></td>
                        <td><StatusPill value={prop.status} label={STATUS_LABELS[prop.status]} /></td>
                        <td className="is-num is-nowrap">{typeof prop.price === 'number' ? `${formatNumber(prop.price)} ج` : prop.price || '—'}</td>
                        <td className="is-num is-muted">{formatNumber(prop.views ?? 0)}</td>
                        <td className="is-actions">
                          <div>
                            <Link href={`/properties/review?id=${encodeURIComponent(prop.id)}`} className={`ui-btn ui-btn-sm ${prop.status === 'قيد المراجعة' ? 'ui-btn-primary' : ''}`}>
                              <ClipboardCheck aria-hidden size={15} />مراجعة
                            </Link>
                            <Link href={`/properties/${prop.id}`} className="ui-btn ui-btn-sm ui-btn-ghost ui-btn-icon" title="تفاصيل العقار" aria-label={`تفاصيل ${prop.title}`}>
                              <Eye aria-hidden size={16} />
                            </Link>
                          </div>
                        </td>
                      </tr>;
                    })}
                  </tbody>
                </table>
              </TableScroll>
            )}

          {!isLoading && <Pagination
            currentPage={currentPage}
            totalItems={totalCount || 0}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(size) => {
              setItemsPerPage(size);
              setCurrentPage(1);
            }}
          />}
        </section>
      </div>
    </div>
  );
}

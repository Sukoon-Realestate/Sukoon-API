'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from '@/components/ui/AdminLink';
import { Header } from '@/components/layout/Header';
import { useToast } from '@/components/ui/Toast';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  ClipboardCheck,
  Download,
  Eye,
  Flag,
  History,
  ShieldAlert,
  UserRound,
} from 'lucide-react';
import { fetchAdminPropertyDetail, exportProperty } from '@/lib/api/properties';
import { PropertyDetail } from '@/lib/api/types';
import { Badge, Empty, Notice, Panel, Stat, Stats, StatusPill, formatDateTime, formatNumber, toneOf } from '@/components/admin/ui';

const REVIEW_ACTIONS: Record<string, string> = {
  approve: 'اعتماد العقار', reject: 'رفض العقار', request_revision: 'طلب تعديل', block: 'حظر العقار', unblock: 'رفع الحظر', submit: 'إرسال للمراجعة',
};

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  const empty = value === undefined || value === null || value === '' || value === 0;
  return <div><dt>{label}</dt><dd>{empty ? <span style={{ color: 'var(--muted)', fontWeight: 500 }}>غير محدد</span> : value}</dd></div>;
}

function PropertyDetailContent({ propId }: { propId: string }) {
  const { showToast } = useToast();
  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [activeImage, setActiveImage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const queryKey = `${propId}:${refresh}`;
  const isLoading = loadedKey !== queryKey;

  useEffect(() => {
    const controller = new AbortController();
    if (!propId) return;
    fetchAdminPropertyDetail(propId, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setProperty(data || null); setLoadFailed(false);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true);
    }).finally(() => { if (!controller.signal.aborted) setLoadedKey(`${propId}:${refresh}`); });
    return () => controller.abort();
  }, [propId, refresh]);

  const handleExportData = async () => {
    if (!property) return;
    setExporting(true);
    try { await exportProperty(property.id); showToast('بدأ تنزيل ملف العقار', 'success'); }
    catch (e) { showToast(e instanceof Error ? e.message : 'تعذّر التصدير', 'error'); }
    finally { setExporting(false); }
  };

  if (isLoading && !property) {
    return (
      <div className="admin-page">
        <Header title="تفاصيل العقار" subtitle="جارٍ قراءة بيانات العقار وسجل مراجعته…" />
        <div className="admin-page-body">
          <div className="ui-grid-main">
            <div className="ui-panel"><div className="ui-panel-body"><span className="ui-skeleton" style={{ display: 'block', aspectRatio: '16 / 9', height: 'auto', borderRadius: 12 }} /></div></div>
            <div className="ui-panel"><div className="ui-panel-body" style={{ display: 'grid', gap: '.8rem' }}>
              {Array.from({ length: 6 }, (_, i) => <span key={i} className="ui-skeleton" style={{ width: `${90 - i * 8}%` }} />)}
            </div></div>
          </div>
        </div>
      </div>
    );
  }

  if (!property) {
    return (
      <div className="admin-page">
        <Header title={loadFailed ? 'تعذر تحميل العقار' : 'العقار غير موجود'} />
        <div className="admin-page-body">
          <div className="ui-panel">
            <Empty
              icon={loadFailed ? ShieldAlert : Building2}
              tone={loadFailed ? 'error' : undefined}
              title={loadFailed ? 'لم نتمكن من قراءة بيانات العقار' : 'العقار المطلوب غير متوفر أو حُذف'}
              description={loadFailed ? 'تحقق من الاتصال ثم أعد المحاولة. لم يتغير شيء في العقار.' : 'ربما أزال المالك الإدراج، أو الرابط غير صحيح.'}
              action={<div className="ui-actions">
                {loadFailed && <button type="button" className="ui-btn ui-btn-primary" onClick={() => setRefresh(v => v + 1)}>إعادة المحاولة</button>}
                <Link href="/properties" className="ui-btn"><ArrowRight aria-hidden size={16} />العودة إلى العقارات</Link>
              </div>}
            />
          </div>
        </div>
      </div>
    );
  }

  const images = property.images ?? [];
  const current = images[Math.min(activeImage, Math.max(0, images.length - 1))];
  const place = property.location || [property.district, property.city, property.governorate].filter(Boolean).join('، ');
  const history = [...(property.review_history ?? [])].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const riskTone = toneOf(property.riskLevel);

  return (
    <div className="admin-page">
      <Header
        title={property.title}
        subtitle={[property.type, place].filter(Boolean).join(' · ') || undefined}
        onRefresh={() => setRefresh(v => v + 1)}
        refreshing={isLoading}
        badge={<StatusPill value={property.status} />}
        actions={<>
          <button type="button" className="ui-btn" onClick={handleExportData} disabled={exporting}>
            {exporting ? <span className="ui-spin" aria-hidden /> : <Download aria-hidden size={16} />}تصدير
          </button>
          <Link href={`/properties/review?id=${encodeURIComponent(property.id)}`} className="ui-btn ui-btn-primary">
            <ClipboardCheck aria-hidden size={17} />فتح المراجعة
          </Link>
        </>}
      />

      <div className="admin-page-body">
        {property.moderation_blocked && <Notice tone="error" title="العقار محظور من الظهور">{property.moderation_reason || 'لم يُسجَّل سبب للحظر.'}</Notice>}

        <Stats label="نشاط العقار">
          <Stat icon={Eye} label="المشاهدات" value={formatNumber(property.views)} />
          <Stat icon={CalendarCheck} label="طلبات الزيارة" value={formatNumber(property.visits)} />
          <Stat icon={Flag} label="البلاغات" value={formatNumber(property.reports)} tone={property.reports ? 'error' : undefined} href={property.reports ? '/users/reports' : undefined} />
          <Stat icon={ShieldAlert} label="تقييم المخاطر" value={property.riskLevel || null} tone={riskTone === 'accent' ? undefined : riskTone} hint="تقدير النظام الآلي" />
        </Stats>

        <div className="ui-grid-main">
          <div className="ui-grid">
            <Panel title="الصور" description={images.length ? `${formatNumber(images.length)} صورة مرفوعة` : undefined} bodyClassName="ui-gallery">
              {images.length ? <>
                <div className="ui-media" style={{ aspectRatio: '16 / 9' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- signed media URLs are served as-is */}
                  <img src={current} alt={`${property.title} — صورة ${activeImage + 1}`} />
                  <span className="ui-media-label">{formatNumber(activeImage + 1)} / {formatNumber(images.length)}</span>
                </div>
                {images.length > 1 && <div className="ui-gallery-thumbs" role="group" aria-label="اختيار صورة">
                  {images.map((src, index) => <button key={src + index} type="button" aria-pressed={index === activeImage} aria-label={`الصورة ${index + 1}`} onClick={() => setActiveImage(index)}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed media URLs are served as-is */}
                    <img src={src} alt="" loading="lazy" />
                  </button>)}
                </div>}
              </> : <Empty icon={Building2} title="لا توجد صور" description="لم يرفع المالك صورًا لهذا العقار بعد." />}
            </Panel>

            <Panel title="الوصف">
              {property.description
                ? <p style={{ whiteSpace: 'pre-line', lineHeight: 1.9, fontSize: 14 }}>{property.description}</p>
                : <p className="ui-help">لم يكتب المالك وصفًا لهذا العقار.</p>}
            </Panel>

            <Panel title="سجل المراجعة" icon={History} description="قرارات الإشراف على هذا العقار، الأحدث أولًا.">
              {history.length ? <ol className="ui-timeline">
                {history.map(entry => <li key={entry.id}>
                  <div className="ui-timeline-title">{REVIEW_ACTIONS[entry.action] || entry.action}{entry.reviewer ? ` — ${entry.reviewer}` : ''}</div>
                  <div className="ui-timeline-meta">{formatDateTime(entry.created_at)} · المراجعة رقم {formatNumber(entry.revision)}</div>
                  {entry.reason && <p style={{ marginTop: '.35rem', fontSize: 13 }}>{entry.reason}</p>}
                  {entry.internal_note && <p className="ui-help" style={{ marginTop: '.2rem' }}>ملاحظة داخلية: {entry.internal_note}</p>}
                </li>)}
              </ol> : <p className="ui-help">لا توجد قرارات مراجعة مسجلة بعد.</p>}
            </Panel>
          </div>

          <div className="ui-grid">
            <Panel title="بيانات العقار">
              <dl className="ui-facts">
                <Fact label="السعر" value={property.price ? `${property.price}${property.price_period ? ` / ${property.price_period}` : ''}` : ''} />
                <Fact label="المساحة" value={property.area} />
                <Fact label="الغرف" value={property.rooms ? formatNumber(property.rooms) : ''} />
                <Fact label="الحمامات" value={property.bathrooms ? formatNumber(property.bathrooms) : ''} />
                <Fact label="الطابق" value={typeof property.floor === 'number' ? formatNumber(property.floor) : ''} />
                <Fact label="النوع" value={property.type} />
              </dl>
              <dl className="ui-kv" style={{ marginTop: '.75rem' }}>
                <div><dt>الموقع</dt><dd>{place || 'غير محدد'}</dd></div>
                <div><dt>التوثيق</dt><dd>{property.is_verified ? <Badge tone="success">موثّق</Badge> : <Badge tone="neutral">غير موثّق</Badge>}</dd></div>
                <div><dt>تاريخ الإضافة</dt><dd>{property.createdDate || 'غير مسجل'}</dd></div>
                <div><dt>آخر تحديث</dt><dd>{property.lastUpdated || 'غير مسجل'}</dd></div>
              </dl>
            </Panel>

            <Panel title="المالك" icon={UserRound}>
              <dl className="ui-kv">
                <div><dt>الاسم</dt><dd>{property.owner_id ? <Link href={`/users/${property.owner_id}`} className="ui-cell-title">{property.owner}</Link> : property.owner || 'غير معروف'}</dd></div>
                <div><dt>البريد</dt><dd dir="ltr">{property.owner_email || '—'}</dd></div>
                <div><dt>الهاتف</dt><dd dir="ltr">{property.owner_phone || '—'}</dd></div>
              </dl>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <PropertyDetailContent key={id} propId={id} />;
}

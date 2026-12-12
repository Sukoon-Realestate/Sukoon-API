'use client';

import { Header } from '@/components/layout/Header';

import React, { useState, useEffect, useRef } from 'react';
import { fetchPushCampaigns, fetchCampaignAudiences, previewCampaign, changeCampaign } from '../../lib/api/system';
import { isBackendEnabled } from '../../lib/api/config';
import { PushCampaign } from '../../lib/api/types';
import { ApiError } from '../../lib/api/client';
import { BellRing, History, Megaphone, RotateCcw, Send, Users, XCircle } from 'lucide-react';
import { Empty, Notice, Panel, StatusPill } from '../admin/ui';

type Audience = 'all' | 'tenants' | 'landlords' | 'verified' | 'students' | 'companies';
type PreviewIntent = {request_key: string; title: string; body: string; audience: Audience};
const labels: Record<string, string> = {preview: 'بانتظار المراجعة', queued: 'في طابور الإرسال', complete: 'انتهت المعالجة', cancelled: 'أُلغي المتبقي', sending: 'جارٍ الإرسال', accepted_by_provider: 'قبله مزود الإشعارات', delivery_unknown: 'نتيجة التسليم غير مؤكدة', failed: 'تعذّر الإرسال', skipped: 'لم يعد مؤهلًا'};
const audienceLabels: Record<Audience, string> = {all: 'كل الموافقين على العروض', tenants: 'المستأجرون', landlords: 'الملاك', verified: 'الحسابات الموثقة', students: 'الطلاب', companies: 'أعضاء الشركات النشطون'};

function CampaignEditor({owner, canOperate}: {owner?: string; canOperate: boolean}) {
  const [audience, setAudience] = useState<Audience>('all');
  const [allowedAudiences, setAllowedAudiences] = useState<Audience[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [campaigns, setCampaigns] = useState<PushCampaign[]>([]);
  const [selected, setSelected] = useState<PushCampaign | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unknown, setUnknown] = useState(false);
  const [journalError, setJournalError] = useState(false);
  const intent = useRef<string | null>(null);
  const originalPreview = useRef<PreviewIntent | null>(null);
  const generation = useRef(0);
  const replace = (value: PushCampaign) => {
    setSelected(value);
    setCampaigns(previous => [value, ...previous.filter(item => item.id !== value.id)]);
  };

  useEffect(() => {
    const lifecycle = generation;
    const epoch = ++lifecycle.current;
    if (!owner || !canOperate) return;
    const restoreJournal = () => {
    const key = `sokoun-campaign-intent:${owner}`;
    try {
      const stored = sessionStorage.getItem(key);
      if (stored) {
        if (/^[a-f0-9-]{36}$/i.test(stored)) {
          intent.current = stored; // Recover previews written by the older UI.
        } else {
          const value = JSON.parse(stored);
          if (!value || typeof value.request_key !== 'string' || !/^[a-f0-9-]{36}$/i.test(value.request_key) || typeof value.title !== 'string' || typeof value.body !== 'string' || !['all', 'tenants', 'landlords', 'verified', 'students', 'companies'].includes(value.audience)) throw new Error('invalid journal');
          originalPreview.current = value as PreviewIntent;
          intent.current = value.request_key;
          setTitle(value.title); setBody(value.body); setAudience(value.audience);
        }
        setUnknown(true);
      }
    } catch { setJournalError(true); setError('تعذّر قراءة سجل العملية المحلي. راجع الحملات المسجلة قبل بدء إرسال جديد.'); }
    };
    void Promise.all([fetchPushCampaigns(), fetchCampaignAudiences()]).then(([items, audiences]) => {
      if (epoch !== generation.current) return;
      setAllowedAudiences(audiences);
      restoreJournal(); setLoading(false);
      setCampaigns(items);
      const original = items.find(item => item.request_key === intent.current);
      if (original) { setSelected(original); setTitle(original.title); setBody(original.body); setAudience(original.audience ?? 'all'); setUnknown(false); }
    }).catch(() => { if (epoch === generation.current) { restoreJournal(); setLoading(false); setError('تعذّر تحميل الحملات. أعد التحديث.'); } });
    return () => { lifecycle.current++; };
  }, [owner, canOperate]);

  async function refresh() {
    if (loading || busy) return;
    const epoch = generation.current;
    setBusy(true);
    try {
      const [items, audiences] = await Promise.all([fetchPushCampaigns(), fetchCampaignAudiences()]);
      if (epoch !== generation.current) return;
      setAllowedAudiences(audiences);
      setCampaigns(items);
      const original = items.find(item => item.id === selected?.id || item.request_key === intent.current);
      if (original) { setSelected(original); setUnknown(false); setError(''); }
    } catch { if (epoch === generation.current) setError('تعذّر التحديث؛ احتفظ بالعملية الأصلية.'); }
    finally { if (epoch === generation.current) setBusy(false); }
  }

  async function preview() {
    if (!owner || loading || busy || journalError || !isBackendEnabled()) return;
    if (!allowedAudiences.includes(originalPreview.current?.audience ?? audience)) {
      setError('هذا الجمهور غير متاح في الإصدار الحالي. راجع العملية السابقة قبل بدء حملة جديدة.');
      return;
    }
    const epoch = generation.current;
    intent.current ??= crypto.randomUUID();
    const original = originalPreview.current ?? {title, body, audience, request_key: intent.current};
    try { sessionStorage.setItem(`sokoun-campaign-intent:${owner}`, JSON.stringify(original)); }
    catch { setJournalError(true); setError('تعذّر حفظ العملية قبل الإرسال. لم يتم إرسال الطلب.'); return; }
    originalPreview.current = original;
    setBusy(true); setError('');
    try {
      const value = await previewCampaign(original);
      if (epoch === generation.current) { replace(value); setUnknown(false); }
    } catch (failure) {
      if (epoch === generation.current) {
        if (failure instanceof ApiError && [400, 422].includes(failure.status)) {
          setUnknown(false); setError(failure.message);
          intent.current = null; originalPreview.current = null;
          try { sessionStorage.removeItem(`sokoun-campaign-intent:${owner}`); }
          catch { setJournalError(true); }
        } else { setUnknown(true); setError('النتيجة غير مؤكدة. حدّث القائمة لاستعادة المعاينة، أو أعد نفس الطلب.'); }
      }
    }
    finally { if (epoch === generation.current) setBusy(false); }
  }

  async function command(action: 'confirm' | 'cancel') {
    if (!selected || loading || busy || unknown || journalError || !isBackendEnabled()) return;
    const epoch = generation.current;
    setBusy(true); setError('');
    try {
      const result = await changeCampaign(selected, action);
      if (epoch === generation.current) { replace(result); setUnknown(false); }
    } catch { if (epoch === generation.current) { setUnknown(true); setError('تعذّر تأكيد نتيجة العملية. حدّث الحملة الأصلية قبل أي إجراء جديد.'); } }
    finally { if (epoch === generation.current) setBusy(false); }
  }

  function reset() {
    if (loading || busy || unknown || journalError) return;
    try { if (owner) sessionStorage.removeItem(`sokoun-campaign-intent:${owner}`); }
    catch { setJournalError(true); setError('تعذّر تحديث سجل العملية المحلي. لم تبدأ حملة جديدة.'); return; }
    intent.current = null; originalPreview.current = null; setSelected(null); setTitle(''); setBody(''); setError('');
  }

  function review(campaign: PushCampaign) {
    if (loading || busy || unknown || !owner) return;
    const original = {request_key: campaign.request_key!, title: campaign.title, body: campaign.body, audience: campaign.audience ?? 'all'} as PreviewIntent;
    try { sessionStorage.setItem(`sokoun-campaign-intent:${owner}`, JSON.stringify(original)); }
    catch { setJournalError(true); setError('تعذّر حفظ الحملة المحددة للاستعادة؛ المراجعة فقط متاحة.'); }
    intent.current = original.request_key; originalPreview.current = original;
    setSelected(campaign); setTitle(campaign.title); setBody(campaign.body); setAudience(original.audience);
  }

  if (!canOperate) return <div className="admin-page">
    <Header title="حملات الإشعارات" />
    <div className="admin-page-body"><Notice tone="warning" title="غير متاح لحسابك">إدارة الحملات متاحة لمالك النظام المخوّل.</Notice></div>
  </div>;

  const spaceLabels: Record<string, string> = {individual: 'الأفراد', owner: 'الملاك', student: 'الطلاب', company: 'الشركات', account: 'الحساب'};
  const stateTone = (state?: string | null) => state === 'complete' || state === 'accepted_by_provider' ? 'success' : state === 'failed' || state === 'cancelled' ? 'error' : state === 'preview' ? 'info' : 'warning';
  const locked = loading || busy || !!selected || unknown || journalError;
  return <div className="admin-page">
    <Header
      title="حملات الإشعارات"
      subtitle="اكتب الإشعار، عاين الجمهور المؤهل، ثم أكّد الإرسال وتابع نتيجة التسليم."
      onRefresh={() => void refresh()}
      refreshing={busy}
      actions={<button type="button" className="ui-btn" disabled={loading || busy || unknown || journalError} onClick={reset}><RotateCcw aria-hidden size={16} />حملة جديدة</button>}
    />
    <div className="admin-page-body">
      {loading && <Notice tone="info" role="status">جارٍ تحميل الحملات واستعادة العملية السابقة…</Notice>}
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      {!isBackendEnabled() && <Notice tone="warning" role="status">المعاينة التجريبية لا ترسل إشعارات.</Notice>}
      <div className="ui-grid-main">
        <Panel title={selected ? 'مراجعة الحملة' : 'إنشاء حملة'} icon={Megaphone} aria-label="إنشاء ومراجعة حملة"
          description={selected ? 'النص مقفل بعد المعاينة. ابدأ حملة جديدة لتعديله.' : 'لا يُرسل شيء قبل المعاينة ثم التأكيد.'}
          footer={!selected ? <div className="ui-actions">
            <button type="button" className="ui-btn ui-btn-primary" disabled={loading || busy || journalError || !allowedAudiences.includes(audience) || !title.trim() || !body.trim() || !isBackendEnabled()} onClick={preview}>
              {busy ? <span className="ui-spin" aria-hidden /> : <Users aria-hidden size={16} />}{busy ? 'جارٍ التحميل…' : unknown ? 'إعادة طلب المعاينة الأصلية' : 'معاينة الجمهور'}
            </button>
          </div> : undefined}>
          <div className="ui-compose">
            <fieldset disabled={locked} className="ui-grid" style={{ gap: '1rem', border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <label className="ui-field"><span className="ui-label">الجمهور</span><select className="ui-select" value={audience} onChange={event => setAudience(event.target.value as Audience)}>
                {!allowedAudiences.includes(audience) && <option value={audience} disabled>{audienceLabels[audience]} — غير متاح في الإصدار الحالي</option>}
                {allowedAudiences.map(value => <option key={value} value={value}>{audienceLabels[value]}</option>)}
              </select></label>
              <label className="ui-field"><span className="ui-label">عنوان الإشعار <small>{title.length}/180</small></span><input className="ui-input" maxLength={180} value={title} onChange={event => setTitle(event.target.value)} placeholder="مثال: شقق جديدة بالقرب منك" /></label>
              <label className="ui-field"><span className="ui-label">نص الإشعار <small>{body.length}/2000</small></span><textarea className="ui-textarea" maxLength={2000} rows={5} value={body} onChange={event => setBody(event.target.value)} placeholder="جملة أو جملتان واضحتان تخبران المستخدم بما يهمه." /></label>
            </fieldset>
            <div className="ui-grid" style={{ gap: '.5rem', alignContent: 'start' }} aria-label="معاينة الإشعار على الهاتف">
              <span className="ui-label">كما سيظهر على الهاتف</span>
              <div className="ui-push-preview">
                <span className="ui-push-app"><BellRing aria-hidden size={13} />سكون · الآن</span>
                <strong>{title.trim() || 'عنوان الإشعار'}</strong>
                <p>{body.trim() || 'سيظهر نص الإشعار هنا.'}</p>
              </div>
              <span className="ui-help">يقتطع الهاتف النص الطويل بعد سطرين تقريبًا.</span>
            </div>
          </div>

          {selected && <div className="ui-grid" style={{ gap: '1rem', marginTop: '1.25rem' }} aria-live="polite">
            <dl className="ui-facts">
              <div><dt>الحالة</dt><dd><StatusPill value={labels[selected.state ?? ''] ?? 'الحالة غير متاحة'} tone={stateTone(selected.state)} /></dd></div>
              <div><dt>المستلمون</dt><dd>{selected.recipientCount}</dd></div>
              <div><dt>إيصالات المساحات</dt><dd>{selected.receiptCount ?? 0}</dd></div>
              <div><dt>مؤهلون لتنبيه Push</dt><dd>{selected.pushAccountCount ?? 0}</dd></div>
            </dl>
            {Object.keys(selected.workspaceCounts ?? {}).length > 0 && <div className="ui-legend">{Object.entries(selected.workspaceCounts ?? {}).map(([space, count]) => <span key={space}>{spaceLabels[space] || space}: <strong>{count}</strong></span>)}</div>}
            <p className="ui-help">تُراجع الأهلية والتفضيلات مرة أخرى قبل الإرسال. تبقى إيصالات التطبيق مستقلة عن Push؛ قبول المزود لا يثبت القراءة.</p>
            {selected.state === 'preview' && !selected.can_confirm && <Notice tone="warning">الإرسال غير مفعّل في هذه البيئة.</Notice>}
            <div className="ui-actions">
              {selected.state === 'preview' && <button type="button" className="ui-btn ui-btn-primary" disabled={loading || busy || unknown || journalError || !selected.can_confirm} onClick={() => command('confirm')}><Send aria-hidden size={16} />تأكيد وإضافة للطابور</button>}
              {['preview', 'queued'].includes(selected.state ?? '') && <button type="button" className="ui-btn ui-btn-danger" disabled={loading || busy || unknown || journalError} onClick={() => command('cancel')}><XCircle aria-hidden size={16} />إلغاء ما لم يبدأ إرساله</button>}
            </div>
          </div>}
        </Panel>

        <Panel title="سجل الحملات" icon={History} aria-label="سجل الحملات" bodyClassName="none" clip>
          {!campaigns.length ? <Empty icon={Megaphone} title="لا توجد حملات مسجلة" description="ستظهر الحملات هنا بعد أول معاينة." />
            : <ul className="ui-list">{campaigns.map(campaign => <li key={campaign.id} style={{ alignItems: 'flex-start', ...(selected?.id === campaign.id ? { background: 'var(--hover)' } : {}) }}>
              <div className="ui-list-main">
                <span className="ui-list-title">{campaign.title}</span>
                <span className="ui-list-sub" style={{ whiteSpace: 'pre-wrap', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{campaign.body}</span>
                <span className="ui-list-sub" style={{ marginTop: '.35rem' }}>
                  <StatusPill value={labels[campaign.state ?? ''] ?? 'غير متاح'} tone={stateTone(campaign.state)} /> · {campaign.recipientCount} مستلم
                  {Object.entries(campaign.deliveryCounts ?? {}).map(([state, count]) => <span key={state}> · {labels[state] ?? state}: {count}</span>)}
                </span>
              </div>
              <button type="button" className="ui-btn ui-btn-sm" disabled={loading || busy || unknown} onClick={() => review(campaign)}>مراجعة</button>
            </li>)}</ul>}
        </Panel>
      </div>
    </div>
  </div>;
}

export default function PushCampaigns(props: {owner?: string; canOperate: boolean}) {
  return <CampaignEditor key={`${props.owner || ""}:${props.canOperate}`} {...props} />;
}

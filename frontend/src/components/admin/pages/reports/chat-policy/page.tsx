'use client';

import { useEffect, useState } from 'react';
import { PolicyStatus } from './PolicyStatus';
import { PolicyMedia } from './PolicyMedia';
import { Header } from '@/components/layout/Header';
import { ApiError } from '@/lib/api/client';
import { fetchPolicyCases, fetchPolicyCase, reviewPolicyCase, type PolicyCase, type PolicyAction, type PolicyCommand } from '@/lib/api/chatPolicy';
import { MessageSquareWarning, RefreshCw, Scale } from 'lucide-react';
import { Badge, Empty, Notice, Panel, SkeletonRows, StatusPill, formatDateTime } from '@/components/admin/ui';

const labels: Record<string, string> = { warning: 'تنبيه', review: 'مراجعة دون إيقاف', pending_review: 'إيقاف مؤقت للمراجعة', permanent: 'إيقاف بقرار الإدارة', released: 'تم رفع الإيقاف', dismissed: 'أُغلق دون مخالفة' };
const actions: Record<PolicyAction, string> = { dismiss: 'رفض البلاغ', release: 'رفع الإيقاف', keep_restricted: 'استمرار الإيقاف للمراجعة', ban: 'إيقاف دائم بقرار الإدارة' };

export default function ChatPolicyPage() {
  const [items, setItems] = useState<PolicyCase[]>([]);
  const [selected, setSelected] = useState<PolicyCase | null>(null);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [loadedKey, setLoadedKey] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState('');
  const [action, setAction] = useState<PolicyAction>('dismiss');
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<PolicyCommand | null>(null);
  const queryKey = `${page}:${refresh}`;
  const listLoading = loadedKey !== queryKey;
  useEffect(() => {
    let current = true;
    fetchPolicyCases(page).then(value => {
      if (current) { setItems(value.results); setMore(Boolean(value.next)); setError(''); }
    }).catch(() => { if (current) { setItems([]); setError('تعذر تحميل المراجعات. تحقق من الاتصال وصلاحية المراجع.'); } })
      .finally(() => { if (current) setLoadedKey(queryKey); });
    return () => { current = false; };
  }, [page, queryKey]);
  async function open(id: string) {
    if (busy || (pending && selected?.id !== id)) return;
    setBusy(true); setError('');
    try { setSelected(await fetchPolicyCase(id)); if (!pending) { setNotes(''); setConfirmed(false); } }
    catch { setError('تعذر تحميل تفاصيل الحالة.'); }
    finally { setBusy(false); }
  }
  async function decide() {
    if (!selected || busy || (!pending && (notes.trim().length < 10 || !confirmed))) return;
    const command = pending ?? { client_id: crypto.randomUUID(), expected_revision: selected.revision, action, notes: notes.trim() };
    setPending(command); setBusy(true); setError('');
    try {
      const result = await reviewPolicyCase(selected.id, command);
      setSelected(result); setItems(old => old.map(item => item.id === result.id ? result : item));
      setPending(null); setConfirmed(false); setNotes('');
    } catch (failure) {
      if (failure instanceof ApiError && [400, 403, 404, 409, 422].includes(failure.status)) {
        setPending(null); setSelected(null); setConfirmed(false);
        setError('تغيّرت الحالة. حدّثها وراجع القرار قبل إعادة الإرسال.');
      } else setError('النتيجة غير مؤكدة. حدّث الحالة أو أعد نفس العملية؛ لا تصدر قرارًا جديدًا قبل التحقق.');
    } finally { setBusy(false); }
  }
  const stateTone = (state: string) => state === 'permanent' ? 'error' : state === 'pending_review' ? 'warning' : state === 'released' || state === 'dismissed' ? 'neutral' : 'info';
  return <div className="admin-page">
    <Header title="مراجعة محادثات التأجير" subtitle="تحقق من السياق والفاعل والاعتراض قبل اتخاذ القرار."
      onRefresh={() => { if (!busy && !listLoading) setRefresh(value => value + 1); }} refreshing={listLoading} />
    <div className="admin-page-body">
      <PolicyStatus />
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      <div className="ui-grid-side">
        <Panel title="الحالات" icon={MessageSquareWarning} bodyClassName="none" clip aria-label="قائمة المراجعات"
          footer={page === 1 && !more ? undefined : <nav className="ui-pager" aria-label="صفحات الحالات"><span>الصفحة <strong>{page}</strong></span><div className="ui-actions">
            <button type="button" className="ui-btn ui-btn-sm" disabled={busy || listLoading || Boolean(pending) || page === 1} onClick={() => setPage(page - 1)}>السابق</button>
            <button type="button" className="ui-btn ui-btn-sm" disabled={busy || listLoading || Boolean(pending) || !more} onClick={() => setPage(page + 1)}>التالي</button>
          </div></nav>}>
          {listLoading ? <SkeletonRows rows={4} label="جارٍ تحميل المراجعات…" />
            : items.length === 0 ? (error ? <Empty tone="error" icon={MessageSquareWarning} title="القائمة غير متاحة" description="أعد التحميل بعد عودة الاتصال." />
              : <Empty icon={MessageSquareWarning} title="لا توجد حالات" description="لا توجد محادثات بانتظار المراجعة." />)
            : <div className="ui-list" role="list">{items.map(item => <div key={item.id} role="listitem" style={{ padding: 0 }}>
              <button type="button" className="ui-select-row" aria-pressed={selected?.id === item.id} disabled={busy || listLoading || (Boolean(pending) && selected?.id !== item.id)} onClick={() => void open(item.id)}>
                <span className="ui-list-title" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.35rem' }}>
                  <StatusPill value={labels[item.state] ?? item.state} tone={stateTone(item.state)} />
                  {item.appeal_submitted && <Badge tone="info">يوجد اعتراض</Badge>}
                  {item.review_overdue && <Badge tone="error">تجاوزت ٤٨ ساعة</Badge>}
                </span>
                <span className="ui-list-sub">{formatDateTime(item.created_at)}</span>
              </button>
            </div>)}</div>}
        </Panel>

        {selected ? <Panel title={labels[selected.state] ?? selected.state} icon={Scale} aria-label="الأدلة والقرار"
          description={<>الفاعل: <bdi dir="ltr">{selected.subject_id}</bdi></>}
          actions={<button type="button" className="ui-btn ui-btn-sm ui-btn-ghost" disabled={busy} onClick={() => void open(selected.id)}><RefreshCw aria-hidden size={14} />تحديث الأدلة</button>}>
          <div className="ui-grid" style={{ gap: '1.1rem' }}>
            <Notice tone="info">رقم الهاتف وحده أو تنسيق زيارة ليس مخالفة. رفض طلب الطرف الآخر لا يبرر إيقاف الرافض.</Notice>
            {!!selected.evidence?.messages?.length && <div className="ui-grid" style={{ gap: '.6rem' }}>
              <h3 className="ui-label">الرسائل محل المراجعة</h3>
              {selected.evidence.messages.map(message => <article className="ui-chat-evidence" key={message.message_id}>
                <p dir="auto">{message.text}</p>
                {message.media.map(media => <div key={media.source} className="ui-grid" style={{ gap: '.4rem' }}>
                  <p dir="auto" className="ui-help" style={{ whiteSpace: 'pre-wrap' }}>{media.uncertain ? 'استخراج غير مؤكد: ' : 'نص مستخرج: '}{media.text}</p>
                  <PolicyMedia caseId={selected.id} mediaId={media.source} kind={media.kind} />
                </div>)}
              </article>)}
            </div>}
            {!!selected.evidence?.verdict?.evidence.length && <div className="ui-grid" style={{ gap: '.5rem' }}>
              <h3 className="ui-label">مقتطفات استند إليها التحليل الآلي</h3>
              {selected.evidence.verdict.evidence.map((e, i) => <blockquote key={i} className="ui-quote" dir="auto">{e.quote}</blockquote>)}
            </div>}
            {selected.appeal && <div className="ui-grid" style={{ gap: '.4rem' }}><h3 className="ui-label">اعتراض المستخدم</h3><p dir="auto" className="ui-chat-evidence" style={{ whiteSpace: 'pre-wrap' }}>{selected.appeal.text}</p></div>}
            {!!selected.actions?.length && <div className="ui-grid" style={{ gap: '.4rem' }}><h3 className="ui-label">القرارات السابقة</h3><ol className="ui-timeline">{selected.actions.map(item => <li key={item.revision}><div className="ui-timeline-title">{actions[item.action as PolicyAction]}</div><div className="ui-timeline-meta">{item.notes}</div></li>)}</ol></div>}

            <div className="ui-grid" style={{ gap: '.9rem', paddingTop: '1rem', borderTop: '1px solid var(--line)' }}>
              <h3 className="ui-label">القرار</h3>
              <div className="ui-options" role="radiogroup" aria-label="القرار">
                {Object.entries(actions).map(([value, label]) => <label key={value} className="ui-option">
                  <input type="radio" name="policy-action" value={value} checked={action === value} disabled={busy || Boolean(pending)} onChange={() => { setAction(value as PolicyAction); setConfirmed(false); }} />
                  <span><strong>{label}</strong></span>
                </label>)}
              </div>
              <label className="ui-field"><span className="ui-label">سبب القرار <small>(10 أحرف على الأقل)</small></span><textarea className="ui-textarea" rows={4} minLength={10} maxLength={3000} value={notes} disabled={busy || Boolean(pending)} onChange={e => setNotes(e.target.value)} /></label>
              <label className="ui-check"><input type="checkbox" checked={confirmed} disabled={busy || Boolean(pending)} onChange={e => setConfirmed(e.target.checked)} />راجعت الأدلة والاعتراض وأؤكد هذا القرار</label>
              <div className="ui-actions">
                <button type="button" className={`ui-btn ${action === 'ban' ? 'ui-btn-danger-solid' : 'ui-btn-primary'}`} disabled={busy || (!pending && (!confirmed || notes.trim().length < 10))} onClick={() => void decide()}>{busy ? 'جارٍ الحفظ…' : pending ? 'إعادة نفس العملية' : 'تسجيل القرار'}</button>
              </div>
              <p className="ui-help">رفع الإيقاف يزيل أثر هذه الحالة فقط. تظل أي قيود أخرى فعالة، وتظل الالتزامات القائمة متاحة.</p>
            </div>
          </div>
        </Panel> : <div className="ui-panel"><Empty icon={Scale} title="اختر حالة للمراجعة" description="افتح حالة من القائمة لعرض الأدلة والاعتراض وتسجيل القرار." /></div>}
      </div>
    </div>
  </div>;
}

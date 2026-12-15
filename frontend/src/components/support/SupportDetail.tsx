'use client';

import SupportInformationPanel from './SupportInformationPanel';
import { Header } from '@/components/layout/Header';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, History, MessageSquareText, Paperclip, Send, ShieldAlert, StickyNote, UserCheck, UserCog } from 'lucide-react';
import { apiClient } from '../../lib/api/client';
import { Notice, Panel, SkeletonRows, StatusPill, formatDateTime } from '../admin/ui';
import { commandSupport, downloadSupportAttachment, fetchSupportDetail, fetchSupportTeam, recoverSupport, SupportAction, SupportCommand, SupportDetail as Ticket } from '../../lib/api/support';

type Pending = { key: string; action: SupportAction };
const names: Record<SupportAction, string> = { request_evidence: 'طلب دليل', mark_evidence_conflicting: 'تسجيل تعارض', request_information: 'طلب معلومات', accept_information: 'قبول الإجابة', return_information: 'طلب تصحيح', withdraw_information: 'سحب الطلب', reply: 'إرسال الرد', resolve: 'حل الاستفسار العام', claim: 'استلام التذكرة', assign: 'إعادة الإسناد', escalate: 'تصعيد للمشرفين', note: 'حفظ ملاحظة داخلية' };

export default function SupportDetail({ id }: { id: string }) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [team, setTeam] = useState<{id: string; name: string}[]>([]);
  const [reply, setReply] = useState('');
  const [reason, setReason] = useState('');
  const [assignee, setAssignee] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [storageKey, setStorageKey] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  const load = useCallback((signal?: AbortSignal) => Promise.all([
      fetchSupportDetail(id, signal), fetchSupportTeam(signal), apiClient<{id: string}>('/api/v1/admin/session/', { signal }),
    ]).then(([value, members, session]) => {
    if (!live.current || signal?.aborted) return;
    const key = `support-operation:${session.id}:${id}`;
    setTicket(value); setTeam(members.results); setStorageKey(key);
    const saved = sessionStorage.getItem(key);
    if (saved) {
      try {
        const item = JSON.parse(saved) as Pending;
        if (item.key && item.action in names) setPending(item);
      } catch { setError('تعذّرت قراءة هوية العملية السابقة. راجع التذكرة قبل متابعة الإجراءات.'); }
    } else setPending(null);
  }), [id]);
  useEffect(() => {
    live.current = true;
    const controller = new AbortController();
    void load(controller.signal).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => { live.current = false; controller.abort(); };
  }, [load]);
  const clearPending = () => { sessionStorage.removeItem(storageKey); setPending(null); };
  const send = async (action: SupportAction, fields: Partial<SupportCommand> = {}) => {
    if (!ticket || !storageKey || busy || pending || !ticket.actions[action]) return;
    const body: SupportCommand = { action, expected_revision: ticket.revision, reason: reason.trim() || names[action], ...fields };
    if (action === 'reply' || action === 'resolve') body.body = reply.trim();
    if (action === 'resolve') body.acknowledge_resolution = true;
    if (action === 'assign') body.assignee_id = assignee;
    if (['escalate', 'assign', 'note'].includes(action) && !reason.trim()) { setError('اكتب السبب أو الملاحظة قبل الحفظ.'); return; }
    if (['reply', 'resolve'].includes(action) && !reply.trim()) { setError('اكتب ردًا يوضح النتيجة للمستخدم.'); return; }
    if (action === 'assign' && !assignee) { setError('اختر المسؤول التالي.'); return; }
    const original = { key: crypto.randomUUID(), action };
    setBusy(true); setError(''); setNotice('');
    try {
      // Persist only the receipt identity. Private replies and notes stay in memory.
      sessionStorage.setItem(storageKey, JSON.stringify(original)); setPending(original);
      const receipt = await commandSupport(id, body, original.key);
      if (receipt.ticket_id !== id || receipt.revision <= ticket.revision) throw new Error('لم يُؤكد حفظ العملية. استعد نتيجتها الأصلية.');
      if (!live.current) return;
      clearPending(); setReply(''); setReason(''); await load(); setNotice('حُفظ التغيير.');
    } catch (e) { if (live.current) setError(e instanceof Error ? e.message : 'تعذّر تأكيد النتيجة.'); }
    finally { if (live.current) setBusy(false); }
  };
  const recover = async () => {
    if (!pending || busy) return;
    setBusy(true); setError('');
    try {
      let result = await recoverSupport(id, pending.key, pending.action);
      if (result.status === 'unknown') result = await recoverSupport(id, pending.key, pending.action, true);
      if (!live.current) return;
      if (result.status === 'confirmed' || result.status === 'absent_final') {
        clearPending(); await load();
        setNotice(result.status === 'confirmed' ? 'استُعيد إيصال العملية المحفوظة.' : 'أكد السيرفر عدم تنفيذ العملية وأغلق هويتها السابقة. يمكنك مراجعة البيانات والمتابعة.');
      } else setNotice('ما زالت النتيجة قيد الاستعلام.');
    } catch (e) { if (live.current) setError(e instanceof Error ? e.message : 'تعذّر استرجاع النتيجة.'); }
    finally { if (live.current) setBusy(false); }
  };
  const locked = busy || !!pending;
  const context = Object.entries(ticket?.rental_context ?? {}).filter(([, value]) => value);
  return <div className="admin-page">
    <Header title={ticket ? `تذكرة ${ticket.reference}` : 'تفاصيل تذكرة الدعم'} subtitle={ticket?.subject}
      badge={ticket ? <StatusPill value={ticket.status} /> : undefined}
      onRefresh={() => void load().catch(e => setError(e.message))} refreshing={busy}
      actions={ticket?.actions.claim ? <button type="button" className="ui-btn ui-btn-primary" disabled={locked} onClick={() => void send('claim')}><UserCheck aria-hidden size={16} />{names.claim}</button> : undefined} />
    <div className="admin-page-body">
    {error && <Notice tone="error" role="alert">{error}</Notice>}
    {notice && <Notice tone="success" role="status">{notice}</Notice>}
    {pending && <Notice tone="warning" title="نتيجة غير مؤكدة" action={<button type="button" className="ui-btn ui-btn-sm ui-btn-primary" disabled={busy} onClick={() => void recover()}>استعادة نتيجة العملية الأصلية</button>}>للعملية السابقة ({names[pending.action]}) نتيجة غير مؤكدة. استعلم عنها قبل إجراء جديد.</Notice>}
    {!ticket ? (!error && <div className="ui-panel"><SkeletonRows rows={4} label="جارٍ تحميل التذكرة…" /></div>) : <div className="ui-grid-main">
      <div className="ui-grid">
        <Panel title="المحادثة مع المستخدم" icon={MessageSquareText} description={`${ticket.messages.length} رسالة · الرد يصل إلى المستخدم مباشرة.`} divided
          footer={ticket.actions.reply || ticket.actions.resolve ? <div className="ui-grid" style={{ gap: '.75rem', width: '100%' }}>
            {ticket.actions.reply && <label className="ui-field"><span className="ui-label">الرد للمستخدم <small>{reply.length}/4000</small></span><textarea className="ui-textarea" rows={3} maxLength={4000} value={reply} disabled={locked} placeholder="اكتب ردًا واضحًا يشرح الخطوة التالية…" onChange={e => setReply(e.target.value)} /></label>}
            <div className="ui-toolbar">
              {ticket.actions.resolve ? <p className="ui-help" style={{ maxWidth: '36ch' }}>حل الاستفسار العام لا يغيّر عقدًا أو فاتورة أو حالة حيازة.</p> : <span />}
              <div className="ui-actions">
                {ticket.actions.resolve && <button type="button" className="ui-btn" disabled={locked || !reply.trim()} onClick={() => void send('resolve')}><CheckCircle2 aria-hidden size={16} />{names.resolve}</button>}
                {ticket.actions.reply && <button type="button" className="ui-btn ui-btn-primary" disabled={locked || !reply.trim()} onClick={() => void send('reply')}><Send aria-hidden size={16} />{names.reply}</button>}
              </div>
            </div>
          </div> : <p className="ui-help">الرد متاح للمسؤول المخوّل ما دامت التذكرة مفتوحة. راجع الإسناد والحالة الحالية.</p>}>
          {ticket.messages.length ? <ol className="ui-thread">{ticket.messages.map(message => <li key={message.id} className={`ui-thread-msg ${message.sender === 'user' ? '' : 'is-staff'}`}>
            <span className="ui-thread-meta"><strong>{message.sender === 'user' ? ticket.user || 'المستخدم' : 'الدعم'}</strong><time>{formatDateTime(message.created_at)}</time></span>
            <p>{message.body}</p>
            {message.attachments.length > 0 && <span className="ui-thread-files">{message.attachments.map(file => file.url
              ? <button key={file.id} type="button" className="ui-chip" onClick={() => void downloadSupportAttachment(file.url, file.name).catch(e => setError(e.message))}><Paperclip aria-hidden size={13} />{file.name}</button>
              : <span key={file.id} className="ui-chip" aria-disabled="true"><Paperclip aria-hidden size={13} />{file.name}</span>)}</span>}
          </li>)}</ol> : <p className="ui-help">لا توجد رسائل في هذه التذكرة بعد.</p>}
        </Panel>
        <SupportInformationPanel requests={ticket.information_requests ?? []} actions={ticket.actions} disabled={locked} onCommand={send} />
      </div>
      <div className="ui-grid">
        <Panel title="بيانات التذكرة" divided>
          <dl className="ui-kv">
            <div><dt>المستخدم</dt><dd>{ticket.user}{ticket.userType ? ` · ${ticket.userType}` : ''}</dd></div>
            <div><dt>مساحة العمل</dt><dd>{ticket.workspace || '—'}</dd></div>
            <div><dt>الحالة</dt><dd><StatusPill value={ticket.status} /></dd></div>
            {ticket.priority && <div><dt>الأولوية</dt><dd><StatusPill value={ticket.priority} tone={ticket.priority === 'عالي' ? 'error' : ticket.priority === 'متوسط' ? 'warning' : 'neutral'} /></dd></div>}
            <div><dt>المتابعة</dt><dd>{ticket.escalated ? 'في متابعة المشرفين' : 'متابعة الدعم'}</dd></div>
            <div><dt>المسؤول</dt><dd>{ticket.assignedTo || 'لم تُسند بعد'}</dd></div>
            {context.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
          </dl>
        </Panel>
        <Panel title="ملاحظات الفريق الداخلية" icon={StickyNote} description="منفصلة عن المحادثة ولا تُعرض للمستخدم." divided>
          <div className="ui-grid" style={{ gap: '.9rem' }}>
            {ticket.internal_notes.length > 0 && <ol className="ui-grid" style={{ gap: '.6rem' }}>{ticket.internal_notes.map(note => <li key={note.id} className="ui-note">
              <span className="ui-thread-meta"><strong>{note.actor}</strong><time>{formatDateTime(note.created_at)}</time></span><p>{note.body}</p>
            </li>)}</ol>}
            {(ticket.actions.note || ticket.actions.assign || ticket.actions.escalate) && <>
              <label className="ui-field"><span className="ui-label">الملاحظة أو سبب الإجراء</span><textarea className="ui-textarea" rows={3} maxLength={1000} value={reason} disabled={locked} onChange={e => setReason(e.target.value)} /></label>
              {ticket.actions.note && <button type="button" className="ui-btn" disabled={locked || !reason.trim()} onClick={() => void send('note')}><StickyNote aria-hidden size={16} />{names.note}</button>}
              {ticket.actions.assign && <div className="ui-grid" style={{ gap: '.5rem' }}>
                <select aria-label="المسؤول التالي" className="ui-select" value={assignee} disabled={locked} onChange={e => setAssignee(e.target.value)}><option value="">اختر المسؤول التالي</option>{team.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select>
                <button type="button" className="ui-btn" disabled={locked || !assignee || !reason.trim()} onClick={() => void send('assign')}><UserCog aria-hidden size={16} />{names.assign}</button>
              </div>}
              {ticket.actions.escalate && <button type="button" className="ui-btn ui-btn-warning" disabled={locked || !reason.trim()} onClick={() => void send('escalate')}><ShieldAlert aria-hidden size={16} />{names.escalate}</button>}
            </>}
          </div>
        </Panel>
        <Panel title="سجل المتابعة والإسناد" icon={History} divided>
          {ticket.transitions.length ? <ol className="ui-timeline">{ticket.transitions.map(row => <li key={row.id}>
            <div className="ui-timeline-title">{names[row.action as SupportAction] || row.action}{row.assignee ? ` ← ${row.assignee}` : ''}</div>
            {row.reason && <p style={{ fontSize: 13 }}>{row.reason}</p>}
            <span className="ui-timeline-meta">{row.actor} · {formatDateTime(row.created_at)}</span>
          </li>)}</ol> : <p className="ui-help">لا توجد إجراءات مسجلة بعد.</p>}
        </Panel>
      </div>
    </div>}
    </div>
  </div>;
}

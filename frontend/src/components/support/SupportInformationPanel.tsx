import { useState } from 'react';
import type { SupportAction, SupportCommand, SupportInformationRequest } from '../../lib/api/support';

const states = { requested: 'معلومات مطلوبة', answer_sent: 'أُرسلت الإجابة وتنتظر مراجعة الدعم', accepted: 'قبلها فريق الدعم', withdrawn: 'سُحب الطلب ولا تلزم إجابة' };
const control = 'ui-btn ui-btn-sm';
const stateTone: Record<string, string> = { requested: 'is-warning', answer_sent: 'is-info', accepted: 'is-success', withdrawn: 'is-neutral' };

export default function SupportInformationPanel({ requests, actions, disabled, onCommand }: {
  requests: SupportInformationRequest[]; actions: Record<SupportAction, boolean>; disabled: boolean;
  onCommand: (action: SupportAction, fields?: Partial<SupportCommand>) => Promise<void>;
}) {
  const [prompt, setPrompt] = useState('');
  const [reason, setReason] = useState('');
  return <section className="ui-panel">
    <div className="ui-panel-head is-divided"><div>
      <h2 className="ui-panel-title">المعلومات المطلوبة من صاحب التذكرة</h2>
      <p className="ui-panel-desc">إرسال إجابة أو مرفق لا يعني قبوله ولا يغلق التذكرة. راجع الإجابة ثم سجّل قرار المراجعة.</p>
    </div></div>
    <div className="ui-panel-body ui-grid" style={{ gap: '.9rem' }}>
    {requests.map(item => <article key={item.id} className="ui-grid" style={{ gap: '.6rem', padding: '.9rem', border: '1px solid var(--line)', borderRadius: 12 }}>
      <div className="ui-toolbar" style={{ alignItems: 'flex-start' }}><p className="ui-quote" style={{ flex: '1 1 16rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.prompt}</p><p role="status" className={`ui-badge is-dot ${stateTone[item.status] ?? 'is-neutral'}`}>{states[item.status]}</p></div>
      {item.answer_message_id && <p className="ui-help">مرجع الإجابة في المحادثة: {item.answer_message_id}</p>}
      {!!item.evidence_requirement?.min_attachments && <p className="ui-help">يلزم من صاحب التذكرة مرفق واحد على الأقل وفق سياسة الملفات الخاصة بالدعم.</p>}
      {(item.evidence_versions ?? []).map(version => <div key={version.id} className="ui-chat-evidence">
        <strong style={{ fontSize: 13 }}>نسخة الدليل {version.version} · {({submitted: 'أُرسلت وتنتظر المراجعة', accepted: 'مقبولة', correction: 'تحتاج تصحيحًا', conflicting: 'متعارضة'} as Record<string, string>)[version.review_status] ?? 'حالة غير معروفة'}</strong>
        {version.review_reason && <p>{version.review_reason}</p>}{version.files.some(file => !file.available) && <p role="status" className="ui-notice is-warning">تغيّرت صلاحية بعض الملفات. راجع توفرها قبل اعتماد الدليل.</p>}
      </div>)}
      <div className="ui-actions" style={{ flexWrap: 'wrap' }}>
        {item.status === 'answer_sent' && <>
          {!!item.evidence_requirement?.min_attachments && <button className={`${control} ui-btn-warning`} disabled={disabled || !actions.mark_evidence_conflicting || !reason.trim()} onClick={() => void onCommand('mark_evidence_conflicting', { information_request_id: item.id, information_revision: item.revision, reason: reason.trim() })}>تسجيل تعارض مع الاحتفاظ بالنسخ</button>}
          <button className={`${control} ui-btn-primary`} disabled={disabled || !actions.accept_information} onClick={() => void onCommand('accept_information', { information_request_id: item.id, information_revision: item.revision, reason: reason.trim() || 'قُبلت المعلومات المطلوبة.' })}>قبول الإجابة</button>
          <button className={control} disabled={disabled || !actions.return_information || !reason.trim()} onClick={() => void onCommand('return_information', { information_request_id: item.id, information_revision: item.revision, reason: reason.trim() })}>طلب تصحيح الإجابة</button>
        </>}
        {item.status !== 'withdrawn' && <button className={`${control} ui-btn-ghost`} disabled={disabled || !actions.withdraw_information || !reason.trim()} onClick={() => void onCommand('withdraw_information', { information_request_id: item.id, information_revision: item.revision, reason: reason.trim() })}>سحب الطلب</button>}
      </div>
      <details className="ui-details"><summary>سجل الطلب والمراجعة</summary><ol className="ui-timeline">{item.history.map(row => <li key={row.id}><p style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{row.reason}</p><time className="ui-timeline-meta">{new Date(row.created_at).toLocaleString('ar-EG-u-nu-latn')}</time></li>)}</ol></details>
    </article>)}
    {requests.length > 0 && <label className="ui-field"><span className="ui-label">سبب المراجعة أو التصحيح أو السحب</span><textarea className="ui-textarea" rows={2} maxLength={1000} value={reason} disabled={disabled} onChange={event => setReason(event.target.value)} /></label>}
    {actions.request_information && <div className="ui-grid" style={{ gap: '.6rem', paddingTop: requests.length ? '.9rem' : 0, borderTop: requests.length ? '1px solid var(--line)' : 0 }}>
      <label className="ui-field"><span className="ui-label">المعلومات المطلوبة</span><textarea className="ui-textarea" rows={2} maxLength={2000} value={prompt} disabled={disabled} placeholder="مثال: أرسل صورة إيصال التحويل أو رقم العقد." onChange={event => setPrompt(event.target.value)} /></label>
      <div className="ui-actions">
        <button className={control} disabled={disabled || !prompt.trim()} onClick={() => void onCommand('request_information', { prompt: prompt.trim(), reason: reason.trim() || 'طلب معلومات إضافية من صاحب التذكرة.' })}>إرسال طلب المعلومات</button>
        {actions.request_evidence && <button className={control} disabled={disabled || !prompt.trim()} onClick={() => void onCommand('request_evidence', { prompt: prompt.trim(), reason: reason.trim() || 'طلب دليل خاص بهذه التذكرة.' })}>طلب دليل من صاحب التذكرة</button>}
      </div>
    </div>}
    {!requests.length && !actions.request_information && <p className="ui-help">لا توجد طلبات معلومات لهذه التذكرة.</p>}
    </div>
  </section>;
}

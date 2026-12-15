'use client';

import { Check, RotateCcw } from 'lucide-react';
import { KycDocumentDecisions, KycDocumentField } from '@/lib/api/types';

const labels: Record<KycDocumentField, string> = {
  national_id: 'الرقم القومي', front_id_image: 'وجه الهوية',
  back_id_image: 'ظهر الهوية', selfie_image: 'الصورة الشخصية',
};

export function KycDocumentReview({ fields, value, disabled, onChange }: {
  fields: KycDocumentField[];
  value: KycDocumentDecisions;
  disabled: boolean;
  onChange: (value: KycDocumentDecisions) => void;
}) {
  const decide = (field: KycDocumentField, status: 'approved' | 'rejected') =>
    onChange({ ...value, [field]: { status, reason: status === 'rejected' ? value[field]?.reason ?? '' : '' } });
  return <fieldset disabled={disabled} className="ui-grid" style={{ gap: '.75rem', border: 0, padding: 0, margin: 0, minWidth: 0 }}>
    <legend className="ui-label" style={{ marginBottom: '.25rem' }}>قرار كل مستند</legend>
    <p className="ui-help">عند الرفض يعيد المستخدم رفع المستندات المرفوضة فقط، ويحتفظ النظام بالمقبولة وبنسخة المراجعة السابقة.</p>
    <div className="ui-list" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
      {fields.map(field => {
        const decision = value[field]?.status;
        return <div key={field} style={{ flexWrap: 'wrap' }}>
          <div className="ui-list-main">
            <span className="ui-list-title">{labels[field]}</span>
            <span className="ui-list-sub">{decision === 'approved' ? 'مقبول' : decision === 'rejected' ? 'يحتاج تصحيحًا' : 'لم يُحدد القرار بعد'}</span>
          </div>
          <div className="ui-segmented" role="group" aria-label={`قرار ${labels[field]}`}>
            <button type="button" aria-pressed={decision === 'approved'} onClick={() => decide(field, 'approved')}><Check aria-hidden size={14} />مقبول</button>
            <button type="button" aria-pressed={decision === 'rejected'} onClick={() => decide(field, 'rejected')}><RotateCcw aria-hidden size={14} />يحتاج تصحيحًا</button>
          </div>
          {decision === 'rejected' && <label className="ui-field" style={{ flexBasis: '100%' }}>
            <span className="ui-label">سبب تصحيح {labels[field]} <small>(يظهر للمستخدم)</small></span>
            <textarea className="ui-textarea" rows={2} maxLength={2000} value={value[field]?.reason ?? ''}
              placeholder={`مثال: ${field === 'selfie_image' ? 'الوجه غير واضح بسبب الإضاءة.' : 'الصورة مقصوصة ولا تظهر كل البيانات.'}`}
              onChange={event => onChange({ ...value, [field]: { status: 'rejected', reason: event.target.value } })} />
          </label>}
        </div>;
      })}
    </div>
  </fieldset>;
}

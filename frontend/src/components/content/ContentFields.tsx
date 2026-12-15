'use client';
import { ContentField, ContentValues, ContentValue } from '../../lib/api/content';

import CatalogRelation from './CatalogRelation';

const control = 'ui-input';
export default function ContentFields({ fields, values, labels, existing, disabled, change }: {
  fields: ContentField[]; values: ContentValues; existing: boolean; disabled: boolean;
  labels?: Record<string, string>;
  change: (name: string, value: ContentValue) => void;
}) {
  return <div className="ui-grid-2" style={{ gap: '1rem' }}>{fields.map(field => {
    const locked = disabled || existing && field.fixed;
    const value = values[field.name];
    const id = `content-field-${field.name}`;
    return <div key={field.name} className="ui-field" style={field.type === 'multiline' ? { gridColumn: '1 / -1' } : undefined}>
      <label htmlFor={id} className="ui-label">{field.label}{existing && field.fixed && <small> (ثابت)</small>}</label>
      {field.type === 'relation' ? <CatalogRelation key={`${field.name}:${existing}`} id={id} kind={field.relation!} label={labels?.[field.name]} value={String(value ?? '')} required={field.required} disabled={locked} onChange={value => change(field.name, value)} /> : field.type === 'boolean' ? <input id={id} type="checkbox" style={{ width: '1.25rem', height: '1.25rem', accentColor: 'var(--action)' }} checked={value === true} disabled={locked} onChange={e => change(field.name, e.target.checked)} />
        : field.type === 'choice' ? <select id={id} className="ui-select" value={String(value ?? '')} required={field.required} disabled={locked} onChange={e => change(field.name, e.target.value)}>
          <option value="">اختر</option>{field.choices.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
          : field.type === 'multiline' ? <textarea id={id} className="ui-textarea" dir={field.name.endsWith('_en') ? 'ltr' : 'rtl'} rows={6} value={String(value ?? '')} required={field.required} disabled={locked} maxLength={field.max_length ?? undefined} onChange={e => change(field.name, e.target.value)} />
            : <input id={id} className={control} dir={field.name.endsWith('_en') || ['email', 'datetime'].includes(field.type) ? 'ltr' : undefined}
              type={['integer', 'decimal'].includes(field.type) ? 'number' : field.type === 'datetime' ? 'datetime-local' : field.type === 'email' ? 'email' : field.type === 'date' ? 'date' : 'text'}
              step={field.type === 'decimal' ? 'any' : undefined} min={field.type === 'integer' ? 0 : undefined} value={String(value ?? '')} required={field.required} disabled={locked} maxLength={field.max_length ?? undefined}
              onChange={e => change(field.name, field.type === 'integer' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value || (field.type === 'datetime' ? null : ''))} />}
    </div>;
  })}</div>;
}

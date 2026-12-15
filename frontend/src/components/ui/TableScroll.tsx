'use client';

import { useId, type ReactNode } from 'react';
import { MoveHorizontal } from 'lucide-react';

export function TableScroll({ label = 'جدول البيانات', children }: { label?: string; children: ReactNode }) {
  const hint = useId();
  return <div className="min-w-0">
    <p id={hint} className="ui-table-hint">
      <MoveHorizontal size={16} className="shrink-0" aria-hidden />مرّر الجدول أفقيًا لعرض بقية التفاصيل والإجراءات.
    </p>
    <div className="ui-table-wrap" role="region" tabIndex={0} aria-label={label} aria-describedby={hint}>{children}</div>
  </div>;
}

'use client';

import React from 'react';
import { SearchX, RotateCcw } from 'lucide-react';

interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  onReset?: () => void;
  onAction?: () => void;
  resetText?: string;
  actionLabel?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title = 'لا توجد نتائج تطابق بحثك',
  description = 'جرّب كلمات بحث أخرى أو أعد ضبط عوامل التصفية لعرض كل البيانات المتاحة.',
  icon,
  onReset,
  onAction,
  resetText = 'إعادة ضبط التصفية',
  actionLabel,
}) => {
  const handleAction = onReset || onAction;
  return (
    <div className="ui-empty">
      <span className="ui-empty-symbol">{icon || <SearchX aria-hidden />}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {handleAction && (
        <div className="ui-actions">
          <button type="button" onClick={handleAction} className="ui-btn">
            <RotateCcw aria-hidden size={16} />
            <span>{actionLabel || resetText}</span>
          </button>
        </div>
      )}
    </div>
  );
};

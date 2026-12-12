'use client';

import React from 'react';

interface SkeletonLoaderProps {
  variant?: 'card' | 'table-row' | 'metric' | 'text';
  count?: number;
}

/** Placeholders the size of the content they stand for, so nothing jumps when data arrives. */
export const SkeletonLoader: React.FC<SkeletonLoaderProps> = ({ variant = 'card', count = 1 }) => {
  const items = Array.from({ length: count });

  if (variant === 'metric') {
    return (
      <div role="status" className="ui-stats" aria-label="جارٍ تحميل المؤشرات">
        {items.map((_, idx) => (
          <div key={idx} className="ui-stat">
            <span className="ui-skeleton" style={{ width: '45%' }} />
            <span className="ui-skeleton" style={{ width: '60%', height: '1.6rem', margin: '.4rem 0' }} />
            <span className="ui-skeleton" style={{ width: '35%', height: '.6rem' }} />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'table-row' || variant === 'text') {
    return (
      <div role="status" className="ui-list" aria-label="جارٍ التحميل">
        {items.map((_, idx) => (
          <div key={idx}>
            <span className="ui-skeleton" style={{ width: '2.25rem', height: '2.25rem', borderRadius: '50%' }} />
            <span style={{ flex: 1, display: 'grid', gap: '.45rem' }}>
              <span className="ui-skeleton" style={{ width: `${60 - (idx % 3) * 12}%` }} />
              <span className="ui-skeleton" style={{ width: '28%', height: '.6rem' }} />
            </span>
            <span className="ui-skeleton" style={{ width: '4.5rem', height: '1.4rem', borderRadius: 999 }} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div role="status" className="ui-grid-3" aria-label="جارٍ التحميل">
      {items.map((_, idx) => (
        <div key={idx} className="ui-panel ui-panel-body" style={{ display: 'grid', gap: '.75rem' }}>
          <span className="ui-skeleton" style={{ height: '8rem', borderRadius: 12 }} />
          <span className="ui-skeleton" style={{ width: '70%' }} />
          <span className="ui-skeleton" style={{ width: '45%' }} />
        </div>
      ))}
    </div>
  );
};

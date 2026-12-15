'use client';

import React from 'react';
import Link from '@/components/ui/AdminLink';
import { ArrowRight } from 'lucide-react';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items?: BreadcrumbItem[];
}

/**
 * The top bar already shows the full path. Inside a page this renders only a "back to
 * parent" link for record pages (three levels or more); list pages render nothing.
 */
export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ items }) => {
  const parent = items && items.length >= 3 ? [...items].slice(0, -1).reverse().find(item => item.href && item.href !== '/') : undefined;
  if (!parent?.href) return null;
  return (
    <nav aria-label="العودة">
      <Link href={parent.href} className="ui-btn ui-btn-ghost ui-btn-sm" style={{ paddingInline: '.5rem' }}>
        <ArrowRight aria-hidden size={15} />العودة إلى {parent.label}
      </Link>
    </nav>
  );
};

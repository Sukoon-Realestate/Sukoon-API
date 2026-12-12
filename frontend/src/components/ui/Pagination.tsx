'use client';

import React from 'react';
import { ChevronRight, ChevronLeft } from 'lucide-react';

interface PaginationProps {
  currentPage: number;
  totalPages?: number;
  totalItems: number;
  itemsPerPage?: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  onItemsPerPageChange?: (size: number) => void;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage = 1,
  totalPages,
  totalItems = 0,
  itemsPerPage,
  pageSize,
  onPageChange,
  onItemsPerPageChange,
}) => {
  const safeTotalItems = Number.isFinite(totalItems) ? Math.max(0, totalItems) : 0;
  if (safeTotalItems === 0) return null;

  const finalItemsPerPage = Math.max(1, Number.isFinite(itemsPerPage) && itemsPerPage ? itemsPerPage : (pageSize || 10));
  const calculatedTotalPages = Math.max(1, Math.ceil(safeTotalItems / finalItemsPerPage));
  const finalTotalPages = Number.isFinite(totalPages) && (totalPages as number) > 0
    ? (totalPages as number)
    : calculatedTotalPages;

  const validCurrentPage = Number.isFinite(currentPage) ? Math.max(1, Math.min(currentPage, finalTotalPages)) : 1;
  const startItem = (validCurrentPage - 1) * finalItemsPerPage + 1;
  const endItem = Math.min(validCurrentPage * finalItemsPerPage, safeTotalItems);

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (!Number.isFinite(finalTotalPages) || finalTotalPages <= 1) {
      return [1];
    }
    if (finalTotalPages <= 5) {
      for (let i = 1; i <= finalTotalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (validCurrentPage > 3) pages.push('...');
      const start = Math.max(2, validCurrentPage - 1);
      const end = Math.min(finalTotalPages - 1, validCurrentPage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (validCurrentPage < finalTotalPages - 2) pages.push('...');
      pages.push(finalTotalPages);
    }
    return pages.filter((p) => typeof p === 'string' || Number.isFinite(p));
  };

  return (
    <nav className="ui-pager" aria-label="صفحات النتائج">
      <div className="ui-actions">
        <span>
          عرض <strong>{startItem}–{endItem}</strong> من أصل <strong>{totalItems}</strong> سجل
        </span>
        {onItemsPerPageChange && (
          <label className="ui-actions">
            <span>صفوف:</span>
            <select aria-label="عدد الصفوف في الصفحة" value={finalItemsPerPage} onChange={(e) => onItemsPerPageChange(Number(e.target.value))}>
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>
        )}
      </div>

      <div className="ui-pager-pages">
        {/* In RTL the previous page sits on the right. */}
        <button type="button" className="is-step" onClick={() => onPageChange(validCurrentPage - 1)} disabled={validCurrentPage <= 1} title="الصفحة السابقة" aria-label="الصفحة السابقة">
          <ChevronRight className="w-4 h-4" />
        </button>
        {getPageNumbers().map((page, idx) => (
          <React.Fragment key={idx}>
            {typeof page === 'number' && Number.isFinite(page) ? (
              <button type="button" onClick={() => onPageChange(page)} aria-current={validCurrentPage === page ? 'page' : undefined} aria-label={`الصفحة ${page}`}>
                {page}
              </button>
            ) : (
              <span aria-hidden className="px-1">…</span>
            )}
          </React.Fragment>
        ))}
        <button type="button" className="is-step" onClick={() => onPageChange(validCurrentPage + 1)} disabled={validCurrentPage >= finalTotalPages} title="الصفحة التالية" aria-label="الصفحة التالية">
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
};

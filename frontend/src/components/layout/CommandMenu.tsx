'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, CornerDownLeft, Search, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { adminPath } from '@/lib/basePath';
import { searchAdminNavigation } from '../../lib/admin-navigation';
import { canOpenAdminPath } from '../../lib/admin-access';

const RECENT_KEY = 'sukoon_admin_recent';

function readRecent(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(value) ? value.filter((href): href is string => typeof href === 'string') : [];
  } catch { return []; }
}

export function CommandMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [recent] = useState(readRecent);
  const router = useRouter();
  const { user } = useAuth();
  const allowed = searchAdminNavigation(query).filter(item => canOpenAdminPath(user?.allowedPaths, item.href));
  // With no query, recently visited sections lead; the rest follow in navigation order.
  const recentItems = query.trim() ? [] : recent.map(href => allowed.find(item => item.href === href)).filter((item): item is typeof allowed[number] => !!item).slice(0, 4);
  const results = [
    ...recentItems.map(item => ({ ...item, heading: 'زرتها مؤخرًا' })),
    ...allowed.filter(item => !recentItems.includes(item)).map(item => ({ ...item, heading: item.group })),
  ];
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current?.close();
  }, [open]);
  useEffect(() => { document.getElementById(`command-${selected}`)?.scrollIntoView({ block: 'nearest' }); }, [selected]);
  function navigate(href: string) { onClose(); router.push(adminPath(href)); }
  return <dialog ref={dialog} dir="rtl" className="admin-command" onCancel={onClose} aria-labelledby="command-title"
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="admin-command-search">
      <Search aria-hidden size={19} />
      <label id="command-title" className="sr-only" htmlFor="admin-command-input">البحث في أقسام الإدارة</label>
      <input id="admin-command-input" autoFocus value={query} onChange={event => { setQuery(event.target.value); setSelected(0); }} placeholder="اكتب اسم القسم أو المهمة…"
        role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="admin-command-results" aria-activedescendant={results[selected] ? `command-${selected}` : undefined}
        onKeyDown={event => {
          if (event.key === 'ArrowDown') { event.preventDefault(); setSelected(value => Math.max(0, Math.min(value + 1, results.length - 1))); }
          if (event.key === 'ArrowUp') { event.preventDefault(); setSelected(value => Math.max(value - 1, 0)); }
          if (event.key === 'Enter' && results[selected]) { event.preventDefault(); navigate(results[selected].href); }
        }} />
      <button type="button" className="admin-icon-btn" onClick={onClose} aria-label="إغلاق البحث"><X aria-hidden size={18} /></button>
    </div>
    <div id="admin-command-results" role="listbox" aria-label="الأقسام" className="admin-command-results">
      {results.map((item, index) => {
        const Icon = item.icon;
        const showHeading = index === 0 || results[index - 1].heading !== item.heading;
        return <Fragment key={`${item.heading}:${item.href}`}>
          {showHeading && <p className="admin-command-group" role="presentation">{item.heading}</p>}
          <button id={`command-${index}`} type="button" role="option" aria-selected={index === selected} className="admin-command-item"
            onClick={() => navigate(item.href)} onMouseMove={() => { if (selected !== index) setSelected(index); }}>
            <Icon aria-hidden size={19} strokeWidth={1.75} />
            <span><strong>{item.title}</strong><small>{item.description}</small></span>
            {index === selected && <CornerDownLeft aria-hidden size={15} />}
          </button>
        </Fragment>;
      })}
      {!results.length && <div className="ui-empty"><span className="ui-empty-symbol"><Search aria-hidden /></span><h3>لا توجد أقسام مطابقة</h3><p>جرّب اسمًا آخر، مثل «التوثيق» أو «المعاملات». تظهر هنا الأقسام المتاحة لصلاحياتك فقط.</p></div>}
    </div>
    <div className="admin-command-foot">
      <span><ArrowUp aria-hidden size={13} /><ArrowDown aria-hidden size={13} />للتنقل</span>
      <span><CornerDownLeft aria-hidden size={13} />للفتح</span>
      <span><kbd className="admin-kbd">Esc</kbd>للإغلاق</span>
      <span style={{ marginInlineStart: "auto" }}>{results.length.toLocaleString("ar-EG")} نتيجة</span>
    </div>
  </dialog>;
}

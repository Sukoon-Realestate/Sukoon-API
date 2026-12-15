'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import PublicLink from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, ExternalLink, Search, X } from 'lucide-react';
import Link from '@/components/ui/AdminLink';
import logo from '@/assets/brand/logo.png';
import { useAuth } from '@/context/AuthContext';
import { adminRelativePath } from '@/lib/basePath';
import { activeAdminHref, adminNavigation } from '../../lib/admin-navigation';
import { canOpenAdminPath } from '../../lib/admin-access';
import { fetchAdminFollowups } from '../../lib/api/followups';
import { BrandSignature } from './BrandSignature';
import { roleLabel } from './ui';

const COLLAPSE_KEY = 'sukoon_admin_nav_collapsed';
const normalize = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[ً-ٰٟ]/g, '').replace(/[أإآ]/g, 'ا').trim();

export function SharedSidebar({ isMobileOpen = false, onCloseMobile, publicSiteHref }: {
  isMobileOpen?: boolean; onCloseMobile?: () => void; publicSiteHref?: string;
}) {
  const { user } = useAuth();
  const selected = activeAdminHref(adminRelativePath(usePathname()));
  const drawer = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [counts, setCounts] = useState<{ owner: string; values: Record<string, number> } | null>(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '{}');
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the persisted preference after hydration
      if (saved && typeof saved === 'object') setCollapsed(saved);
    } catch { /* A malformed preference falls back to the defaults. */ }
  }, []);
  useEffect(() => {
    if (!user || user.role === 'security_recovery_reviewer') return;
    const controller = new AbortController();
    void fetchAdminFollowups(controller.signal).then(result => {
      if (!controller.signal.aborted) setCounts({ owner: user.id, values: Object.fromEntries(result.results.filter(row => row.id !== 'escalations').map(row => [row.href, row.count])) });
    }).catch(() => { if (!controller.signal.aborted) setCounts(null); });
    return () => controller.abort();
  }, [user]);
  useEffect(() => {
    const dialog = drawer.current;
    if (isMobileOpen && dialog && !dialog.open) dialog.showModal();
    if (!isMobileOpen && dialog?.open) dialog.close();
    if (!isMobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [isMobileOpen]);
  // Opening a page reveals its group even if it was collapsed earlier.
  const selectedGroup = adminNavigation.find(group => group.items.some(item => item.href === selected))?.id;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reveal the active destination after navigation
    if (selectedGroup) setCollapsed(current => current[selectedGroup] ? { ...current, [selectedGroup]: false } : current);
  }, [selectedGroup]);
  const toggle = (id: string, open: boolean) => setCollapsed(current => {
    const next = { ...current, [id]: open };
    try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next)); } catch { /* Preference storage is optional. */ }
    return next;
  });
  const term = normalize(query);
  const groups = adminNavigation.map(group => ({ ...group, items: group.items.filter(item =>
    canOpenAdminPath(user?.allowedPaths, item.href) && normalize(`${item.title} ${item.description} ${group.title}`).includes(term)) })).filter(group => group.items.length);
  const countFor = (href: string) => counts?.owner === user?.id ? counts?.values[`/admin${href}`] : undefined;
  const home = user?.allowedPaths.includes('/') ? '/' : '/security';
  const content = (mobile: boolean) => <div className="admin-rail">
    <BrandSignature className="admin-rail-signature" />
    <div className="admin-brand">
      <Link href={home} onClick={onCloseMobile}>
        <span className="admin-brand-mark"><Image src={logo} alt="" width={32} height={32} /></span>
        <span><strong>سكون</strong><small>مساحة الإدارة</small></span>
      </Link>
      {mobile && <button type="button" className="admin-rail-close" aria-label="إغلاق القائمة" onClick={onCloseMobile}><X aria-hidden size={20} /></button>}
    </div>
    <label className="admin-rail-filter">
      <span className="sr-only">تصفية أقسام الإدارة</span>
      <Search aria-hidden size={15} />
      <input type="search" placeholder="ابحث عن قسم…" value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => { if (event.key === 'Escape' && query) { event.stopPropagation(); setQuery(''); } }} />
    </label>
    <nav aria-label="أقسام الإدارة" className="admin-nav">
      {groups.map(group => {
        const containsSelected = group.items.some(item => item.href === selected);
        const open = !!term || !(collapsed[group.id] ?? !(group.id === 'overview' || containsSelected));
        const panel = `nav-${mobile ? 'mobile' : 'desktop'}-${group.id}`;
        const waiting = group.items.reduce((total, item) => total + (countFor(item.href) ?? 0), 0);
        return <section key={group.id} className="admin-nav-group">
          <button type="button" className="admin-nav-heading" aria-expanded={open} aria-controls={panel}
            onClick={() => toggle(group.id, open)}>
            <span>{group.title}</span>
            {!open && waiting > 0 && <span className="admin-nav-count admin-nav-heading-count" aria-label={`${waiting} بانتظار المتابعة`}>{waiting.toLocaleString('ar-EG-u-nu-latn')}</span>}
            <ChevronDown aria-hidden size={14} />
          </button>
          <div id={panel} hidden={!open}>{group.items.map(item => {
            const Icon = item.icon;
            const count = countFor(item.href);
            return <Link key={item.href} href={item.href} onClick={onCloseMobile} aria-current={selected === item.href ? 'page' : undefined} className="admin-nav-item">
              <Icon aria-hidden size={18} strokeWidth={1.75} />
              <span>{item.title}</span>
              {count !== undefined && <span className={`admin-nav-count ${count === 0 ? 'is-zero' : ''}`} aria-label={`${count} بانتظار المتابعة`}>{count.toLocaleString('ar-EG-u-nu-latn')}</span>}
            </Link>;
          })}</div>
        </section>;
      })}
      {!groups.length && <p className="admin-nav-empty">لا توجد أقسام متاحة بهذا الاسم.</p>}
    </nav>
    <div className="admin-rail-footer">
      {publicSiteHref && <PublicLink href={publicSiteHref} className="admin-rail-link">زيارة موقع سكون<ExternalLink aria-hidden size={14} /></PublicLink>}
      {user && <div className="admin-rail-user">
        <span className="ui-avatar is-hero">{(Array.from(user.name.trim())[0] || 'س').toUpperCase()}</span>
        <span><strong>{user.name}</strong><small>{roleLabel(user.role)}</small></span>
      </div>}
    </div>
  </div>;
  return <>
    <aside className="admin-sidebar" aria-label="القائمة الجانبية">{content(false)}</aside>
    <dialog ref={drawer} aria-label="قائمة الإدارة" className="admin-drawer"
      onCancel={onCloseMobile} onClick={event => { if (event.target === event.currentTarget) onCloseMobile?.(); }}>{isMobileOpen && content(true)}</dialog>
  </>;
}


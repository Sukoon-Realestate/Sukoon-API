'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Bell, ChevronDown, ChevronLeft, Clock3, KeyRound, LogOut, Menu, RefreshCw, Search, Settings2, UserCog } from 'lucide-react';
import Link from '@/components/ui/AdminLink';
import { useSidebar } from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';
import { ThemeToggle } from '../ui/ThemeToggle';
import { NotificationsModal } from '../ui/NotificationsModal';
import { CommandMenu } from './CommandMenu';
import { adminRelativePath } from '@/lib/basePath';
import { findAdminItem } from '../../lib/admin-navigation';
import { canOpenAdminPath } from '../../lib/admin-access';
import { fetchAdminFollowups } from '../../lib/api/followups';
import { initial, roleLabel } from '../admin/ui';
import { isBackendEnabled } from '../../lib/api/config';

interface HeaderProps {
  title: string;
  subtitle?: string;
  /** Time of the reading shown on the page (already formatted). */
  lastUpdated?: string;
  /** Page-level commands, shown opposite the title. */
  actions?: ReactNode;
  /** Adds a refresh command beside the reading time. */
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Short label beside the title, e.g. a record status. */
  badge?: ReactNode;
}

const RECENT_KEY = 'sukoon_admin_recent';

export function Header({ title, subtitle, lastUpdated, actions, onRefresh, refreshing = false, badge }: HeaderProps) {
  const { toggleMobileMenu, isMobileOpen } = useSidebar();
  const { logout, user } = useAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const profile = useRef<HTMLDivElement>(null);
  const pathname = adminRelativePath(usePathname());
  const location = findAdminItem(pathname);
  const canFollow = !!user && user.role !== 'security_recovery_reviewer';
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setShowSearch(value => !value); }
      if (event.key === 'Escape') { setShowProfileMenu(false); }
    };
    const onPointerDown = (event: PointerEvent) => { if (!profile.current?.contains(event.target as Node)) setShowProfileMenu(false); };
    window.addEventListener('keydown', onKeyDown); window.addEventListener('pointerdown', onPointerDown);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('pointerdown', onPointerDown); };
  }, []);
  // Remember visited sections for the command menu's "recent" list.
  const sectionHref = location?.item.href;
  useEffect(() => {
    if (!sectionHref) return;
    try {
      const recent = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      const next = [sectionHref, ...(Array.isArray(recent) ? recent : []).filter((href: unknown) => typeof href === 'string' && href !== sectionHref)].slice(0, 6);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch { /* Recent pages are a convenience only. */ }
  }, [sectionHref]);
  // A quiet indicator when any follow-up list has work; counts are not summed because lists overlap.
  useEffect(() => {
    if (!canFollow) return;
    const controller = new AbortController();
    void fetchAdminFollowups(controller.signal)
      .then(result => { if (!controller.signal.aborted) setWaiting(result.results.some(row => row.count > 0)); })
      .catch(() => { if (!controller.signal.aborted) setWaiting(false); });
    return () => controller.abort();
  }, [canFollow]);
  const home = user?.allowedPaths.includes('/') ? '/' : '/security';
  const pageIsSection = location && (location.item.title === title || pathname.replace(/\/$/, '') === location.item.href.replace(/\/$/, ''));
  return <>
    <header className="admin-topbar" dir="rtl">
      <div className="admin-topbar-start">
        <button type="button" onClick={toggleMobileMenu} className="admin-icon-btn admin-menu-toggle" aria-label="فتح قائمة الأقسام" aria-expanded={isMobileOpen}><Menu aria-hidden size={21} /></button>
        <nav aria-label="مسار الصفحة" className="admin-crumbs">
          <Link href={home}>الإدارة</Link>
          {location && <><ChevronLeft aria-hidden size={14} /><span>{location.group.title}</span></>}
          {location && <><ChevronLeft aria-hidden size={14} />{pageIsSection ? <span aria-current="page">{location.item.title}</span> : <Link href={location.item.href}>{location.item.title}</Link>}</>}
          {location && !pageIsSection && <><ChevronLeft aria-hidden size={14} /><span aria-current="page">{title}</span></>}
        </nav>
      </div>
      <div className="admin-topbar-end">
        {!isBackendEnabled() && <span className="admin-demo-chip" title="بيانات محاكاة، ولا تُنفَّذ أوامر حقيقية"><span className="admin-demo-chip-lead">عرض </span>تجريبي</span>}
        <button type="button" className="admin-search-trigger" onClick={() => setShowSearch(true)} aria-label="البحث في أقسام الإدارة" aria-keyshortcuts="Control+K Meta+K">
          <Search aria-hidden size={16} /><span>ابحث أو انتقل إلى قسم…</span><kbd className="admin-kbd">⌘K</kbd>
        </button>
        <ThemeToggle />
        {canFollow && <button type="button" className="admin-icon-btn" aria-label={waiting ? 'متابعات الإدارة — توجد مهام بانتظارك' : 'متابعات الإدارة'} aria-expanded={showNotifications}
          onClick={() => { setShowNotifications(true); setShowProfileMenu(false); }}>
          <Bell aria-hidden size={20} />{waiting && <span className="admin-dot" aria-hidden />}
        </button>}
        <span className="admin-topbar-divider" aria-hidden />
        <div ref={profile} className="admin-profile">
          <button type="button" className="admin-profile-trigger" aria-label="قائمة الحساب" aria-expanded={showProfileMenu} aria-controls="admin-profile-menu"
            onClick={() => { setShowProfileMenu(value => !value); setShowNotifications(false); }}>
            <span className="ui-avatar is-sm" aria-hidden>{initial(user?.name)}</span>
            <span><strong>{user?.name || 'حساب الإدارة'}</strong><small>{roleLabel(user?.role)}</small></span>
            <ChevronDown aria-hidden size={14} />
          </button>
          {showProfileMenu && <div id="admin-profile-menu" className="admin-menu">
            <div className="admin-menu-head"><span className="ui-avatar" aria-hidden>{initial(user?.name)}</span><div><strong>{user?.name}</strong><small dir="ltr">{user?.email}</small><small>{roleLabel(user?.role)}</small></div></div>
            {([
              ['/security', 'أمان الحساب وعامل التحقق', KeyRound], ['/settings', 'إعدادات الحساب والنظام', Settings2], ['/roles', 'الفريق والصلاحيات', UserCog],
            ] as const).filter(([path]) => canOpenAdminPath(user?.allowedPaths, path)).map(([path, label, Icon]) => <Link key={path} href={path} onClick={() => setShowProfileMenu(false)}><Icon aria-hidden size={17} />{label}</Link>)}
            <hr />
            <button type="button" className="is-danger" onClick={() => void logout()}><LogOut aria-hidden size={17} />تسجيل الخروج</button>
          </div>}
        </div>
      </div>
    </header>
    <div className="admin-page-head" dir="rtl">
      <div>
        <div className="ui-actions"><h1>{title}</h1>{badge}</div>
        {subtitle && <p>{subtitle}</p>}
        {(lastUpdated || onRefresh) && <div className="admin-page-meta">
          {lastUpdated && <span><Clock3 aria-hidden size={13} />آخر قراءة: {lastUpdated}</span>}
          {onRefresh && <button type="button" className="ui-btn ui-btn-text ui-btn-sm" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw aria-hidden size={14} className={refreshing ? 'ui-spin' : ''} />{refreshing ? 'جارٍ التحديث…' : 'تحديث'}
          </button>}
        </div>}
      </div>
      {actions && <div className="admin-page-actions">{actions}</div>}
    </div>
    <NotificationsModal isOpen={showNotifications} onClose={() => setShowNotifications(false)} />
    {showSearch && <CommandMenu open onClose={() => setShowSearch(false)} />}
  </>;
}

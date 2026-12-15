'use client';

import React, { useState, useEffect } from 'react';
import Link from '@/components/ui/AdminLink';
import { TableScroll } from '@/components/ui/TableScroll';
import { Header } from '@/components/layout/Header';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/Toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { Eye, UserX, UserCheck, Users } from 'lucide-react';
import { fetchUsers, suspendUser, unsuspendUser } from '@/lib/api/users';
import { UserItem } from '@/lib/api/types';
import { Avatar, Notice, SearchField, useDebouncedValue } from '@/components/admin/ui';

const TABS = [
  { id: 'all', label: 'كل الحسابات' },
  { id: 'verified', label: 'موثقون' },
  { id: 'pending', label: 'توثيق قيد المراجعة' },
  { id: 'suspended', label: 'موقوفون' },
] as const;
const ROLES = [{ id: 'all', label: 'كل الأنواع' }, { id: 'مالك', label: 'ملاك' }, { id: 'مستأجر', label: 'مستأجرون' }] as const;

export default function UserManagementPage() {
  const [activeTab, setActiveTab] = useState<'all' | 'verified' | 'pending' | 'suspended'>('all');
  const [searchInput, setSearchInput] = useState('');
  const searchQuery = useDebouncedValue(searchInput.trim(), 350);
  const [usersList, setUsersList] = useState<UserItem[]>([]);
  const [selectedUserToSuspend, setSelectedUserToSuspend] = useState<UserItem | null>(null);
  const [roleFilter, setRoleFilter] = useState<'all' | 'مستأجر' | 'مالك'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState('');
  const queryKey = JSON.stringify([currentPage, itemsPerPage, searchQuery, roleFilter, activeTab, refresh]);
  const isLoading = loadedKey !== queryKey;
  const { showToast } = useToast();

  // A new search term starts from the first page (adjusted during render, not in an effect).
  const [pageQuery, setPageQuery] = useState(searchQuery);
  if (pageQuery !== searchQuery) { setPageQuery(searchQuery); setCurrentPage(1); }

  useEffect(() => {
    const controller = new AbortController();
    const params: import('@/lib/api/users').FetchUsersParams = { page: currentPage, page_size: itemsPerPage };
    if (searchQuery) params.search = searchQuery;
    if (roleFilter !== 'all') params.role = roleFilter;
    if (activeTab === 'verified') params.kyc_status = 'verified';
    if (activeTab === 'pending') params.kyc_status = 'pending';
    if (activeTab === 'suspended') params.status = 'suspended';
    void fetchUsers(params, controller.signal).then(response => {
      if (controller.signal.aborted) return;
      setUsersList(response.results); setTotalCount(response.count); setLoadError('');
    }).catch(() => {
      if (!controller.signal.aborted) { setUsersList([]); setTotalCount(0); setLoadError('تعذر تحميل قائمة المستخدمين. أعد المحاولة.'); }
    }).finally(() => { if (!controller.signal.aborted) setLoadedKey(queryKey); });
    return () => controller.abort();
  }, [queryKey, currentPage, itemsPerPage, searchQuery, roleFilter, activeTab]);

  const handleConfirmSuspend = async () => {
    if (!selectedUserToSuspend) return;
    try {
      const isSuspended = selectedUserToSuspend.status === 'موقوف';
      if (isSuspended) {
        await unsuspendUser(selectedUserToSuspend.id);
        showToast(`تم رفع الإيقاف عن حساب ${selectedUserToSuspend.name}`, 'success');
      } else {
        await suspendUser(selectedUserToSuspend.id);
        showToast(`تم إيقاف حساب ${selectedUserToSuspend.name}`, 'success');
      }
      setRefresh(value => value + 1);
    } catch {
      showToast('حدث خطأ أثناء تحديث حالة المستخدم', 'error');
    } finally {
      setSelectedUserToSuspend(null);
    }
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setRoleFilter('all');
    setActiveTab('all');
    setCurrentPage(1);
  };
  const filtered = !!searchQuery || roleFilter !== 'all' || activeTab !== 'all';

  return (
    <div className="admin-page">
      <Header
        title="جميع المستخدمين"
        subtitle="حسابات الملاك والمستأجرين، حالة التوثيق، والإجراءات الإدارية على الحساب."
        onRefresh={() => setRefresh(value => value + 1)}
        refreshing={isLoading}
      />

      <div className="admin-page-body">
        {loadError && !isLoading && <Notice tone="error" action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(value => value + 1)}>إعادة المحاولة</button>}>{loadError}</Notice>}

        <section className="ui-panel is-clip" aria-label="قائمة المستخدمين">
          <div className="ui-toolbar">
            <div className="ui-segmented" role="group" aria-label="حالة الحساب">
              {TABS.map(tab => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id}
                onClick={() => { setActiveTab(tab.id); setCurrentPage(1); }}>{tab.label}</button>)}
            </div>
            <div className="ui-actions">
              <SearchField value={searchInput} onChange={setSearchInput} placeholder="ابحث بالاسم أو البريد أو الهاتف…" label="بحث في المستخدمين" />
              <div className="ui-chips" role="group" aria-label="نوع الحساب">
                {ROLES.map(role => <button key={role.id} type="button" className="ui-chip" aria-pressed={roleFilter === role.id}
                  onClick={() => { setRoleFilter(role.id); setCurrentPage(1); }}>{role.label}</button>)}
              </div>
            </div>
          </div>

          {isLoading ? <SkeletonLoader variant="table-row" count={6} />
            : usersList.length === 0 ? (
              <EmptyState
                icon={<Users aria-hidden />}
                title={filtered ? 'لا يوجد مستخدمون يطابقون التصفية' : 'لا توجد حسابات بعد'}
                description={filtered ? 'جرّب كلمة بحث أخرى أو أعد ضبط التصفية.' : 'ستظهر الحسابات هنا فور تسجيلها.'}
                actionLabel="إعادة ضبط التصفية"
                onAction={filtered ? handleResetFilters : undefined}
              />
            ) : (
              <TableScroll label="جدول المستخدمين">
                <table className="ui-table">
                  <thead>
                    <tr>
                      <th>المستخدم</th>
                      <th>النوع</th>
                      <th>حالة الحساب</th>
                      <th>التوثيق</th>
                      <th>التسجيل</th>
                      <th>الهاتف</th>
                      <th className="is-actions"><span className="sr-only">الإجراءات</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersList.map((user) => {
                      const suspended = user.status === 'موقوف';
                      return <tr key={user.id}>
                        <td>
                          <div className="ui-cell-main">
                            <Avatar name={user.name} src={user.avatar} />
                            <div>
                              <Link href={`/users/${user.id}`} className="ui-cell-title">{user.name}</Link>
                              <span className="ui-cell-sub" dir="ltr" style={{ textAlign: 'right' }}>{user.email}</span>
                            </div>
                          </div>
                        </td>
                        <td><StatusBadge type="userType" value={user.type} /></td>
                        <td><StatusBadge status={user.status} /></td>
                        <td><StatusBadge type="kycStatus" status={user.kycStatus} /></td>
                        <td className="is-muted is-nowrap">{user.regDate}</td>
                        <td className="is-muted is-nowrap" dir="ltr" style={{ textAlign: 'right' }}>{user.phone || '—'}</td>
                        <td className="is-actions">
                          <div>
                            <Link href={`/users/${user.id}`} className="ui-btn ui-btn-sm"><Eye aria-hidden size={15} />عرض</Link>
                            {user.status !== 'محظور' && <button type="button" onClick={() => setSelectedUserToSuspend(user)}
                              className={`ui-btn ui-btn-sm ui-btn-icon ${suspended ? 'ui-btn-soft' : 'ui-btn-ghost'}`}
                              title={suspended ? 'رفع الإيقاف' : 'إيقاف الحساب'} aria-label={`${suspended ? 'رفع الإيقاف عن' : 'إيقاف'} ${user.name}`}>
                              {suspended ? <UserCheck aria-hidden size={16} /> : <UserX aria-hidden size={16} />}
                            </button>}
                            {user.status === 'محظور' && <span className="ui-btn ui-btn-sm ui-btn-icon ui-btn-ghost" style={{ visibility: 'hidden' }} aria-hidden />}
                          </div>
                        </td>
                      </tr>;
                    })}
                  </tbody>
                </table>
              </TableScroll>
            )}

          {!isLoading && (
            <Pagination
              currentPage={currentPage}
              totalItems={totalCount}
              itemsPerPage={itemsPerPage}
              onPageChange={(p) => setCurrentPage(p)}
              onItemsPerPageChange={(size) => { setItemsPerPage(size); setCurrentPage(1); }}
            />
          )}
        </section>
      </div>

      {selectedUserToSuspend && (
        <ConfirmModal
          isOpen={Boolean(selectedUserToSuspend)}
          title={selectedUserToSuspend.status === 'موقوف' ? `رفع الإيقاف عن ${selectedUserToSuspend.name}` : `إيقاف حساب ${selectedUserToSuspend.name}`}
          description={selectedUserToSuspend.status === 'موقوف'
            ? 'سيستعيد المستخدم الدخول إلى حسابه واستخدام المنصة فور التأكيد.'
            : 'لن يتمكن المستخدم من الدخول أو استخدام المنصة حتى يُرفع الإيقاف. يُسجَّل الإجراء في سجل التدقيق.'}
          confirmLabel={selectedUserToSuspend.status === 'موقوف' ? 'رفع الإيقاف' : 'إيقاف الحساب'}
          confirmVariant={selectedUserToSuspend.status === 'موقوف' ? 'success' : 'danger'}
          onConfirm={handleConfirmSuspend}
          onCancel={() => setSelectedUserToSuspend(null)}
        />
      )}
    </div>
  );
}

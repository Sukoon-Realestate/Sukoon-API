'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from '@/components/ui/AdminLink';
import { Header } from '@/components/layout/Header';
import { useToast } from '@/components/ui/Toast';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { Eye, UserCheck, UserX, Ban, Users } from 'lucide-react';
import { fetchUsers, unsuspendUser } from '@/lib/api/users';
import { UserItem } from '@/lib/api/types';
import { Avatar, Empty, Notice, SearchField, SkeletonRows, Stat, Stats, StatusPill, formatNumber } from '@/components/admin/ui';

type Filter = 'all' | 'temp' | 'banned';

export default function SuspendedUsersPage() {
  const [activeTab, setActiveTab] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [target, setTarget] = useState<UserItem | null>(null);
  const isLoading = loadedKey !== refresh;
  const { showToast } = useToast();

  useEffect(() => {
    const controller = new AbortController();
    void fetchUsers({ status: 'suspended', page_size: 100 }, controller.signal).then(result => {
      if (!controller.signal.aborted) { setUsers(result.results); setLoadError(''); }
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError('تعذر قراءة الحسابات الموقوفة. أعد المحاولة.');
    }).finally(() => { if (!controller.signal.aborted) setLoadedKey(refresh); });
    return () => controller.abort();
  }, [refresh]);

  const tempCount = users.filter((u) => u.status === 'موقوف').length;
  const bannedCount = users.filter((u) => u.status === 'محظور').length;

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) => {
      if (activeTab === 'temp' && user.status !== 'موقوف') return false;
      if (activeTab === 'banned' && user.status !== 'محظور') return false;
      if (!query) return true;
      return [user.name, user.email, user.phone].some(value => value?.toLowerCase().includes(query));
    });
  }, [users, activeTab, search]);

  const handleUnsuspend = async () => {
    if (!target) return;
    const targetUser = target;
    try {
      await unsuspendUser(targetUser.id);
      setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
      showToast(`تم رفع الإيقاف عن حساب ${targetUser.name}`, 'success');
    } catch {
      showToast(`تعذر رفع الإيقاف عن ${targetUser.name}. لم يتغير شيء.`, 'error');
    } finally {
      setTarget(null);
    }
  };

  const tabs: Array<{ id: Filter; label: string; count: number }> = [
    { id: 'all', label: 'الكل', count: users.length },
    { id: 'temp', label: 'موقوف مؤقتًا', count: tempCount },
    { id: 'banned', label: 'محظور', count: bannedCount },
  ];

  return (
    <div className="admin-page">
      <Header
        title="الحسابات الموقوفة والمحظورة"
        subtitle="راجع الحسابات المقيّدة وارفع الإيقاف المؤقت بعد التحقق من سببه."
        onRefresh={() => setRefresh(value => value + 1)}
        refreshing={isLoading}
      />

      <div className="admin-page-body">
        {loadError && !isLoading && <Notice tone="error" action={<button type="button" className="ui-btn ui-btn-sm" onClick={() => setRefresh(value => value + 1)}>إعادة المحاولة</button>}>{loadError}</Notice>}

        <Stats label="ملخص الحسابات المقيّدة">
          <Stat icon={UserX} label="موقوف مؤقتًا" value={isLoading ? '…' : formatNumber(tempCount)} hint="يمكن رفع الإيقاف من هنا" tone={tempCount ? 'warning' : undefined} />
          <Stat icon={Ban} label="محظور نهائيًا" value={isLoading ? '…' : formatNumber(bannedCount)} hint="لا يُرفع الحظر من هذه الشاشة" tone={bannedCount ? 'error' : undefined} />
          <Stat icon={Users} label="إجمالي الحسابات المقيّدة" value={isLoading ? '…' : formatNumber(users.length)} />
        </Stats>

        <section className="ui-panel is-clip" aria-label="قائمة الحسابات المقيّدة">
          <div className="ui-toolbar">
            <div className="ui-segmented" role="group" aria-label="نوع التقييد">
              {tabs.map(tab => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id} onClick={() => setActiveTab(tab.id)}>
                {tab.label}<span className="ui-count">{formatNumber(tab.count)}</span>
              </button>)}
            </div>
            <SearchField value={search} onChange={setSearch} placeholder="ابحث بالاسم أو البريد…" label="بحث في الحسابات المقيّدة" />
          </div>

          {isLoading ? <SkeletonRows rows={4} />
            : filteredUsers.length === 0 ? (
              <Empty
                icon={search || activeTab !== 'all' ? undefined : UserCheck}
                title={search || activeTab !== 'all' ? 'لا توجد حسابات تطابق التصفية' : 'لا توجد حسابات مقيّدة'}
                description={search || activeTab !== 'all' ? 'غيّر كلمة البحث أو اختر «الكل».' : 'كل الحسابات تعمل حاليًا بلا إيقاف أو حظر.'}
                action={search || activeTab !== 'all' ? <button type="button" className="ui-btn ui-btn-sm" onClick={() => { setSearch(''); setActiveTab('all'); }}>إعادة ضبط التصفية</button> : undefined}
              />
            ) : (
              <ul className="ui-list" aria-label="الحسابات">
                {filteredUsers.map((user) => (
                  <li key={user.id}>
                    <Avatar name={user.name} src={user.avatar} />
                    <div className="ui-list-main">
                      <Link href={`/users/${user.id}`} className="ui-list-title">{user.name}</Link>
                      <span className="ui-list-sub"><span dir="ltr">{user.email}</span> · {user.type} · سُجّل {user.regDate}</span>
                    </div>
                    <StatusPill value={user.status} />
                    <div className="ui-actions">
                      {user.status === 'موقوف' && <button type="button" className="ui-btn ui-btn-sm ui-btn-soft" onClick={() => setTarget(user)}>
                        <UserCheck aria-hidden size={15} />رفع الإيقاف
                      </button>}
                      <Link href={`/users/${user.id}`} className="ui-btn ui-btn-sm ui-btn-ghost"><Eye aria-hidden size={15} />الملف</Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>

      {target && (
        <ConfirmModal
          isOpen
          title={`رفع الإيقاف عن ${target.name}`}
          description="سيستعيد المستخدم الدخول إلى حسابه فورًا. تأكد من معالجة سبب الإيقاف قبل المتابعة؛ يُسجَّل الإجراء في سجل التدقيق."
          confirmLabel="رفع الإيقاف"
          confirmVariant="success"
          onConfirm={handleUnsuspend}
          onCancel={() => setTarget(null)}
        />
      )}
    </div>
  );
}

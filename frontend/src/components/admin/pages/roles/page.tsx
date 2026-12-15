'use client';

import React, { useState, useEffect } from 'react';
import { TableScroll } from '@/components/ui/TableScroll';
import { useAuth } from '@/context/AuthContext';
import { Header } from '@/components/layout/Header';
import { useToast } from '@/components/ui/Toast';
import { Check, KeyRound, ShieldCheck, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { Avatar, Empty, FormDialog, Panel, countLabel } from '@/components/admin/ui';
import {
  fetchStaffList,
  fetchRolesSummary,
  inviteStaff,
  deleteStaff,
  fetchPermissionsMatrix,
} from '@/lib/api/roles';
import { AdminUserItem, AdminRoleItem, PermissionsMatrixRow } from '@/lib/api/types';

export default function AdminRolesPage() {
  const { user } = useAuth();
  const [isWriting, setIsWriting] = useState(false);
  const [adminsList, setAdminsList] = useState<AdminUserItem[]>([]);
  const [rolesList, setRolesList] = useState<AdminRoleItem[]>([]);
  const [matrix, setMatrix] = useState<PermissionsMatrixRow[]>([]);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState('kyc_reviewer');
  const [adminToDelete, setAdminToDelete] = useState<AdminUserItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reason, setReason] = useState('');
  const { showToast } = useToast();

  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        const [staffRes, rolesRes, matrixRes] = await Promise.allSettled([
          fetchStaffList(),
          fetchRolesSummary(),
          fetchPermissionsMatrix(),
        ]);
        if (staffRes.status === 'fulfilled' && staffRes.value?.results) {
          setAdminsList(staffRes.value.results);
        }
        if (rolesRes.status === 'fulfilled' && rolesRes.value) {
          setRolesList(rolesRes.value);
        }
        if (matrixRes.status === 'fulfilled' && matrixRes.value) {
          setMatrix(matrixRes.value);
        }
      } catch (err) {
        console.warn('Roles fetch failed:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  const handleInviteAdmin = async () => {
    if (!user?.canManageStaff || isWriting) return;
    if (!newAdminName.trim() || !newAdminEmail.trim()) { showToast('أدخل الاسم الحقيقي والبريد الإلكتروني.', 'error'); return; }
    if (!reason.trim()) { showToast('اكتب سبب منح الصلاحية؛ يُحفظ في سجل التدقيق.', 'error'); return; }
    setIsWriting(true);
    try {
      await inviteStaff({ name: newAdminName.trim(), email: newAdminEmail.trim(), role_name: newAdminRole, reason: reason.trim() });
      const staff = await fetchStaffList(); setAdminsList(staff.results);
      setRolesList(await fetchRolesSummary());
      showToast('تم حفظ صلاحية الموظف. يتابع الموظف تجهيز الدخول من شاشة الدخول، ثم توثيق الهوية وربط العامل من أمان الحساب. لم يُرسل بريد دعوة.', 'success');
      setNewAdminName(''); setNewAdminEmail(''); setReason(''); setShowInviteModal(false);
    } catch { showToast('لم تتأكد النتيجة. حدّث قائمة الموظفين قبل إعادة المحاولة.', 'error'); }
    finally { setIsWriting(false); }
  };
  const handleDeleteAdmin = async () => {
    if (!adminToDelete || !user?.canManageStaff || isWriting) return;
    if (!reason.trim()) { showToast('اكتب سبب سحب الصلاحية؛ يُحفظ في سجل التدقيق.', 'error'); return; }
    setIsWriting(true);
    try {
      await deleteStaff(adminToDelete.id, reason.trim());
      setAdminsList((previous) => previous.filter((item) => item.id !== adminToDelete.id));
      setRolesList(await fetchRolesSummary());
      setAdminToDelete(null); setReason('');
      showToast('تم سحب الصلاحيات الإدارية.', 'success');
    } catch { showToast('لم تتأكد النتيجة. حدّث قائمة الموظفين قبل إعادة المحاولة.', 'error'); }
    finally { setIsWriting(false); }
  };

  const ROLE_COLUMNS: Array<[keyof PermissionsMatrixRow, string]> = [['systemOwner', 'مالك النظام'], ['mainAdmin', 'مدير رئيسي'], ['kycReviewer', 'مراجع التوثيق'], ['propertyReviewer', 'مراجع العقارات'], ['support', 'الدعم']];
  const reasonField = (label: string) => <label className="ui-field">
    <span className="ui-label">{label} <small>(يُحفظ في سجل التدقيق)</small></span>
    <textarea className="ui-textarea" rows={2} required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
  </label>;

  return (
    <div className="admin-page">
      <Header
        title="الأدوار والصلاحيات"
        subtitle="أدوار فريق الإدارة، من يحملها، وما يسمح به كل دور كما يطبّقه الخادم."
        actions={user?.canManageStaff ? <button type="button" className="ui-btn ui-btn-primary" disabled={isWriting} onClick={() => { setReason(''); setShowInviteModal(true); }}><UserPlus aria-hidden size={17} />إضافة مشرف</button> : undefined}
      />

      <div className="admin-page-body">
        <div className="ui-grid-2">
          <Panel title="الأدوار" icon={ShieldCheck} description="عدد الموظفين في كل دور معتمد." bodyClassName="none" clip aria-busy={isLoading}>
            {isLoading && !rolesList.length ? <div className="ui-loading" role="status"><span className="ui-spin" aria-hidden />جارٍ تحميل البيانات…</div>
              : !rolesList.length ? <Empty icon={ShieldCheck} title="لا توجد أدوار" description="تعذر قراءة الأدوار المعتمدة." />
              : <ul className="ui-list">{rolesList.map((role) => <li key={role.id}>
                <span className="ui-list-icon" aria-hidden><KeyRound size={17} /></span>
                <div className="ui-list-main">
                  <span className="ui-list-title">{role.name}</span>
                  {role.subtext && <span className="ui-list-sub">{role.subtext}</span>}
                  {role.badges && role.badges.length > 0 && <span className="ui-chips" style={{ marginTop: '.35rem', gap: '.3rem' }}>{role.badges.map((badge, idx) => <span key={idx} className="ui-badge is-neutral">{badge}</span>)}</span>}
                </div>
                <span className="ui-badge is-neutral" title="عدد الموظفين في هذا الدور">{role.userCount === 0 ? 'لا يوجد موظفون' : countLabel(role.userCount, { one: 'موظف واحد', two: 'موظفان', few: 'موظفين', many: 'موظفًا' })}</span>
              </li>)}</ul>}
          </Panel>

          <Panel title="فريق الإدارة" icon={Users} description="الموظفون الذين يملكون صلاحية إدارية حاليًا." bodyClassName="none" clip aria-busy={isLoading}>
            {isLoading && !adminsList.length ? <div className="ui-loading" role="status"><span className="ui-spin" aria-hidden />جارٍ تحميل البيانات…</div>
              : !adminsList.length ? <Empty icon={Users} title="لا يوجد مشرفون" description="أضف أول مشرف لبدء توزيع المهام." />
              : <ul className="ui-list">{adminsList.map((admin) => <li key={admin.id}>
                <Avatar name={admin.name} />
                <div className="ui-list-main">
                  <span className="ui-list-title">{admin.name}</span>
                  <span className="ui-list-sub">{admin.roleName}{admin.timeAgo ? ` · ${admin.timeAgo}` : ''}</span>
                </div>
                {user?.canManageStaff && <button type="button" className="ui-btn ui-btn-sm ui-btn-ghost" disabled={isWriting} onClick={() => { setReason(''); setAdminToDelete(admin); }} aria-label={`سحب صلاحية ${admin.name}`}>
                  <UserMinus aria-hidden size={15} />سحب الصلاحية
                </button>}
              </li>)}</ul>}
          </Panel>
        </div>

        <section className="ui-panel is-clip" aria-label="مصفوفة الصلاحيات">
          <div className="ui-panel-head is-divided">
            <div><h2 className="ui-panel-title"><KeyRound aria-hidden size={18} />مصفوفة الصلاحيات</h2>
              <p className="ui-panel-desc">تعكس قواعد الصلاحيات المعتمدة في الخادم. لتغيير ما يستطيعه موظف، غيّر الدور المسند إليه.</p></div>
            <span className="ui-badge is-neutral">للعرض فقط</span>
          </div>
          <TableScroll label="مصفوفة الصلاحيات">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>الإجراء</th>
                  {ROLE_COLUMNS.map(([key, label]) => <th key={key} style={{ textAlign: 'center' }}>{label}</th>)}
                </tr>
              </thead>
              <tbody>
                {matrix.map((row, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 600 }}>{row.action}</td>
                    {ROLE_COLUMNS.map(([key]) => <td key={key} aria-label="Read-only server role rule" className="ui-matrix-cell">
                      {row[key] ? <Check aria-hidden size={17} className="ui-tone-success" /> : <X aria-hidden size={15} style={{ color: 'var(--field-line)' }} />}
                      <span className="sr-only">{row[key] ? 'مسموح' : 'غير مسموح'}</span>
                    </td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </section>
      </div>

      <FormDialog
        open={showInviteModal}
        title="إضافة مشرف"
        icon={UserPlus}
        description="يُحفظ الدور فورًا. يكمل الموظف تجهيز الدخول من شاشة الدخول، ثم توثيق الهوية وربط عامل التحقق. لا يُرسل بريد دعوة."
        busy={isWriting}
        submitLabel="حفظ حساب الموظف وصلاحيته"
        submitDisabled={!newAdminName.trim() || !newAdminEmail.trim() || !reason.trim()}
        onSubmit={() => void handleInviteAdmin()}
        onClose={() => setShowInviteModal(false)}
      >
        <div className="ui-grid" style={{ gap: '.9rem' }}>
          <label className="ui-field"><span className="ui-label">الاسم</span><input type="text" className="ui-input" required value={newAdminName} onChange={(e) => setNewAdminName(e.target.value)} placeholder="مثال: خالد عبدالرحمن" /></label>
          <label className="ui-field"><span className="ui-label">البريد الإلكتروني</span><input type="email" className="ui-input" dir="ltr" required value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} placeholder="name@example.com" /></label>
          <label className="ui-field"><span className="ui-label">الدور</span><select className="ui-select" value={newAdminRole} onChange={(e) => setNewAdminRole(e.target.value)}>
            {rolesList.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select></label>
          {reasonField('سبب منح الصلاحية')}
        </div>
      </FormDialog>

      <FormDialog
        open={!!adminToDelete}
        danger
        title={`سحب صلاحية ${adminToDelete?.name ?? ''}`}
        icon={UserMinus}
        description="سيفقد الموظف الوصول إلى لوحة الإدارة فورًا، وتبقى عملياته السابقة في سجل التدقيق."
        busy={isWriting}
        submitLabel="سحب الصلاحية"
        submitDisabled={!reason.trim()}
        onSubmit={() => void handleDeleteAdmin()}
        onClose={() => setAdminToDelete(null)}
      >
        {reasonField('سبب سحب الصلاحية')}
      </FormDialog>
    </div>
  );
}

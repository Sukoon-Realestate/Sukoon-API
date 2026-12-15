import React from 'react';
import { Building2, Clock, ShieldAlert, ShieldCheck, User, type LucideIcon } from 'lucide-react';
import { toneOf, type Tone } from '../admin/ui';

interface StatusBadgeProps {
  type?: 'userType' | 'userStatus' | 'kycStatus' | 'automation' | 'role';
  value?: string;
  status?: string;
}

const DISPLAY: Record<string, string> = { approved: 'مقبول', rejected: 'مرفوض', pending: 'انتظار المراجعة' };

/** Status label on the design-map tones. The word always carries the meaning; colour only reinforces it. */
export const StatusBadge: React.FC<StatusBadgeProps> = ({ type, value, status }) => {
  const val = value || status || '';
  const label = DISPLAY[val] || val || 'غير محدد';

  if (type === 'role') return <span className="ui-badge is-neutral">{label}</span>;

  // Account type is a category, not a status: neutral tone with an identifying icon.
  if (type === 'userType' || val === 'مستأجر' || val === 'مالك') {
    const Icon = val === 'مالك' ? Building2 : User;
    return <span className="ui-badge is-neutral"><Icon aria-hidden />{label}</span>;
  }

  let tone: Tone = toneOf(val);
  if (type === 'automation') tone = val === 'عالي' ? 'error' : val === 'تلقائي' ? 'warning' : 'success';
  let Icon: LucideIcon | null = null;
  if (type === 'kycStatus' || ['موثق', 'موثّق', 'approved', 'pending', 'rejected', 'انتظار المراجعة'].includes(val)) {
    Icon = tone === 'success' ? ShieldCheck : tone === 'warning' ? Clock : tone === 'error' ? ShieldAlert : null;
  }
  return <span className={`ui-badge is-${tone === 'accent' ? 'success' : tone} ${Icon ? '' : 'is-dot'}`}>{Icon && <Icon aria-hidden />}{label}</span>;
};

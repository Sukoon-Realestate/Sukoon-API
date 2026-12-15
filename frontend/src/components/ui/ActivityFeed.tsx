import React from 'react';
import Link from '@/components/ui/AdminLink';
import { CheckCircle2, AlertTriangle, Building2, User, ShieldCheck, ArrowLeft, History } from 'lucide-react';
import { ActivityItem } from '@/lib/api/types';

interface ActivityFeedProps {
  activities: ActivityItem[];
  showViewAll?: boolean;
  title?: string;
}

const ICONS = { check: CheckCircle2, alert: AlertTriangle, building: Building2, user: User, shield: ShieldCheck };
const TONES: Record<ActivityItem['iconType'], string> = { check: '', alert: 'is-error', building: 'is-warning', user: 'is-info', shield: '' };

export const ActivityFeed: React.FC<ActivityFeedProps> = ({ activities, showViewAll = true, title = 'آخر الأنشطة المسجلة' }) => (
  <section className="ui-panel" aria-label={title}>
    <div className="ui-panel-head is-divided is-inline">
      <div><h2 className="ui-panel-title"><History aria-hidden size={18} />{title}</h2></div>
      {showViewAll && <Link href="/system/logs" className="ui-btn ui-btn-text ui-btn-sm">سجل التدقيق<ArrowLeft aria-hidden size={14} /></Link>}
    </div>
    {activities.length === 0 ? <div className="ui-empty"><span className="ui-empty-symbol"><History aria-hidden /></span><h3>لا توجد أنشطة مسجلة</h3></div> :
      <ul className="ui-list">
        {activities.map(item => {
          const Icon = ICONS[item.iconType] ?? CheckCircle2;
          return <li key={item.id}>
            <span className={`ui-list-icon ${TONES[item.iconType] ?? ''}`}><Icon aria-hidden size={17} /></span>
            <span className="ui-list-main"><span className="ui-list-title">{item.title}</span><span className="ui-list-sub">{item.time}</span></span>
            {item.role && <span className="ui-badge is-neutral">{item.role}</span>}
          </li>;
        })}
      </ul>}
  </section>
);

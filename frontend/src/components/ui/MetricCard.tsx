import React from 'react';
import { Users, Building2, Clock, TrendingUp, Calendar, AlertTriangle } from 'lucide-react';
import { DashboardMetric } from '@/lib/api/types';
import { Stat } from '../admin/ui';

interface MetricCardProps {
  metric: DashboardMetric;
  delay?: number;
  href?: string;
}

const ICONS = { users: Users, building: Building2, clock: Clock, revenue: TrendingUp, calendar: Calendar, alert: AlertTriangle };
export const METRIC_DESTINATIONS: Record<DashboardMetric['icon'], string> = {
  users: '/users', building: '/properties', clock: '/kyc', revenue: '/financials', calendar: '/analytics', alert: '/users/reports',
};

/** One cell of a .ui-stats strip. Render several inside <Stats>. */
export const MetricCard: React.FC<MetricCardProps> = ({ metric, href }) => {
  const direction = metric.isPositive === null ? 'flat' : metric.isPositive ? 'up' : 'down';
  return <Stat
    label={metric.title}
    value={metric.value}
    icon={ICONS[metric.icon] ?? Users}
    href={href ?? METRIC_DESTINATIONS[metric.icon]}
    delta={metric.change ? { text: metric.change, direction } : undefined}
  />;
};

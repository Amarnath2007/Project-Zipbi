import React from 'react';
import { Card } from '@/components/shared/Card';
import { cn } from '@/lib/utils/cn';

interface KpiCardProps {
  title: string;
  value: number | string;
  trend?: string;
  trendDirection?: 'up' | 'down';
  subtitle: string;
  icon: React.ReactNode;
  iconBgColor?: string;
  iconColor?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  trend,
  trendDirection = 'up',
  subtitle,
  icon,
  iconBgColor = 'bg-teal-50',
  iconColor = 'text-teal-600',
}) => {
  return (
    <Card className="p-5 flex flex-col justify-between">
      {/* Top row: Icon and Trend */}
      <div className="flex items-center justify-between">
        <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', iconBgColor, iconColor)}>
          {icon}
        </div>

        {trend && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
            <span>{trendDirection === 'up' ? '↑' : '↓'}</span>
            <span>{trend}</span>
          </span>
        )}
      </div>

      {/* Middle: Value */}
      <div className="mt-3">
        <div className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          {value}
        </div>
      </div>

      {/* Bottom: Title & Subtitle */}
      <div className="mt-1">
        <div className="text-xs font-semibold text-slate-700">
          {title}
        </div>
        <div className="text-[11px] text-slate-400 mt-0.5">
          {subtitle}
        </div>
      </div>
    </Card>
  );
};

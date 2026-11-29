import React from 'react';

interface StatusDonutChartProps {
  published: number;
  submitted: number;
  draft: number;
  archived: number;
  total?: number;
}

export const StatusDonutChart: React.FC<StatusDonutChartProps> = ({
  published,
  submitted,
  draft,
  archived,
  total: propTotal,
}) => {
  const total = propTotal ?? (published + submitted + draft + archived);

  const data = [
    { label: 'Published', value: published, color: '#0D9488', dotColor: 'bg-teal-600' },
    { label: 'Submitted', value: submitted, color: '#F59E0B', dotColor: 'bg-amber-500' },
    { label: 'Draft', value: draft, color: '#94A3B8', dotColor: 'bg-slate-400' },
    { label: 'Archived', value: archived, color: '#F43F5E', dotColor: 'bg-rose-500' },
  ];

  // SVG parameters
  const size = 170;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  let accumulatedPercent = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-6 py-2">
      {/* SVG Donut Chart */}
      <div className="relative shrink-0 flex items-center justify-center">
        <svg width={size} height={size} className="transform -rotate-90">
          {total === 0 ? (
            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="transparent"
              stroke="#E2E8F0"
              strokeWidth={strokeWidth}
            />
          ) : (
            data.map((item, idx) => {
              if (item.value === 0) return null;
              const percent = item.value / total;
              const strokeDasharray = `${percent * circumference} ${circumference}`;
              const strokeDashoffset = -(accumulatedPercent * circumference);
              accumulatedPercent += percent;

              return (
                <circle
                  key={idx}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="transparent"
                  stroke={item.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={strokeDasharray}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-500 ease-out"
                />
              );
            })
          )}
        </svg>

        {/* Center Text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-2xl font-bold text-slate-900 tracking-tight">{total}</span>
          <span className="text-[11px] font-medium text-slate-500">Total</span>
        </div>
      </div>

      {/* Legend */}
      <div className="flex-1 w-full space-y-2.5">
        {data.map((item) => {
          const percentage = total > 0 ? Math.round((item.value / total) * 100) : 0;
          return (
            <div key={item.label} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${item.dotColor}`} />
                <span className="text-slate-600 font-medium">{item.label}</span>
              </div>
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <span>{item.value}</span>
                <span className="text-slate-400 font-normal text-[11px]">({percentage}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

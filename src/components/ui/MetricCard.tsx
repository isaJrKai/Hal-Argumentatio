import React from 'react';
import { AreaChart, Area, ResponsiveContainer } from 'recharts';

interface MetricCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  trend?: { value: number | string; isPositive: boolean };
  sparkData?: { v: number }[];
  className?: string;
  onClick?: () => void;
  pulse?: boolean;
}

export function MetricCard({ label, value, subtext, trend, sparkData, className = '', onClick, pulse = false }: MetricCardProps) {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onClick || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    onClick();
  };
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `${label}: ${value}` : undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={`min-w-0 p-3 md:p-4 bg-transparent border-0 rounded-none transition-colors duration-150 ${onClick ? 'cursor-pointer hover:bg-bg-subtle/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent' : ''} ${pulse ? 'border-l-2 border-l-negative bg-negative-dim/10' : ''} ${className}`}
    >
      <div className="flex justify-between items-start gap-3 mb-2">
        <span className="metric-label font-sans text-xs font-medium text-text-secondary">{label}</span>
        {trend && <span className={`text-xs font-sans font-medium tabular-nums ${trend.isPositive ? 'text-positive' : 'text-negative'}`}>{trend.isPositive ? '↑' : '↓'} {trend.value}</span>}
      </div>
      <div className="flex items-baseline justify-between gap-3 mt-1">
        <span className="metric-value font-display text-3xl font-semibold tracking-tight text-text-primary">{value}</span>
        {sparkData && sparkData.length > 0 && (
          <div className="w-[80px] h-[32px] overflow-hidden opacity-80" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparkData} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
                <Area type="monotone" dataKey="v" stroke="var(--color-accent)" strokeWidth={1.5} fill="var(--color-accent-dim)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      {subtext && <div className="text-xs font-sans text-text-secondary mt-2 flex items-center gap-1.5">{pulse && <span className="w-1.5 h-1.5 rounded-full bg-negative" aria-hidden="true" />}<span>{subtext}</span></div>}
    </div>
  );
}

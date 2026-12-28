import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { formatSignedPercent } from '@shared/utils/format';
import { cn } from '@shared/utils/cn';

interface SparklineProps {
  data: number[];
  strokeColor: string;
}

function MiniSparkline({ data, strokeColor }: SparklineProps) {
  if (data.length < 2) return null;
  const width = 76;
  const height = 28;
  const pad = 2;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;

  const points = data
    .map((v, i) => {
      const x = pad + (i / (data.length - 1)) * (width - pad * 2);
      const y = height - pad - ((v - min) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="shrink-0 overflow-visible" aria-hidden>
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export interface KPICardProps {
  title: string;
  value: ReactNode;
  icon: ReactNode;
  iconBgClassName?: string;
  /** Percentage change vs previous period */
  change?: number;
  /** Whether an upward change is favourable (default true) */
  positiveIsGood?: boolean;
  caption?: string;
  trend?: number[];
  badge?: ReactNode;
  className?: string;
}

export default function KPICard({
  title,
  value,
  icon,
  iconBgClassName = 'bg-brand-50 text-brand-600',
  change,
  positiveIsGood = true,
  caption,
  trend,
  badge,
  className,
}: KPICardProps) {
  const isNeutral = change === undefined || Math.abs(change) < 0.05;
  const isUp = (change ?? 0) > 0;
  const isFavourable = isNeutral ? true : isUp === positiveIsGood;

  const deltaClass = isNeutral
    ? 'bg-slate-100 text-slate-600'
    : isFavourable
      ? 'bg-emerald-50 text-emerald-700'
      : 'bg-red-50 text-red-700';

  const sparkStroke = isNeutral ? '#64748b' : isFavourable ? '#16a34a' : '#dc2626';
  const DeltaIcon = isNeutral ? Minus : isUp ? ArrowUpRight : ArrowDownRight;

  return (
    <div className={cn('card flex flex-col justify-between p-5 transition-shadow hover:shadow-md', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</p>
          <p className="num mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
        </div>
        <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', iconBgClassName)}>
          {icon}
        </div>
      </div>

      <div className="mt-4 flex items-end justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {change !== undefined && (
            <span className={cn('num inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium', deltaClass)}>
              <DeltaIcon className="h-3.5 w-3.5" aria-hidden />
              {formatSignedPercent(change)}
            </span>
          )}
          {badge}
          {caption && <span className="text-xs text-slate-500">{caption}</span>}
        </div>
        {trend && trend.length > 1 && <MiniSparkline data={trend} strokeColor={sparkStroke} />}
      </div>
    </div>
  );
}

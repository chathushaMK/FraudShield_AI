import type { AnomalySeverity, RiskLevel } from '@shared/types';
import { RISK_LABEL } from '@shared/utils/risk';
import { cn } from '@shared/utils/cn';

const LEVEL_STYLES: Record<RiskLevel, { badge: string; dot: string; bar: string }> = {
  low: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500', bar: 'bg-emerald-500' },
  medium: { badge: 'bg-amber-50 text-amber-700 ring-amber-600/25', dot: 'bg-amber-500', bar: 'bg-amber-500' },
  high: { badge: 'bg-orange-50 text-orange-700 ring-orange-600/25', dot: 'bg-orange-500', bar: 'bg-orange-500' },
  critical: { badge: 'bg-red-50 text-red-700 ring-red-600/20', dot: 'bg-red-500', bar: 'bg-red-600' },
};

interface RiskBadgeProps {
  level: RiskLevel | AnomalySeverity;
  score?: number;
  label?: string;
  className?: string;
}

/** Pill showing a risk level (or anomaly severity) with an optional score. */
export default function RiskBadge({ level, score, label, className }: RiskBadgeProps) {
  const styles = LEVEL_STYLES[level];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        styles.badge,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', styles.dot)} aria-hidden />
      {label ?? RISK_LABEL[level]}
      {score !== undefined && <span className="num font-semibold">Â· {score}</span>}
    </span>
  );
}

interface RiskScoreBarProps {
  score: number;
  level: RiskLevel;
  className?: string;
}

/** Compact numeric score + horizontal bar, used in tables. */
export function RiskScoreBar({ score, level, className }: RiskScoreBarProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <span className="num w-7 text-right text-sm font-semibold text-slate-800">{score}</span>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
        <div className={cn('h-full rounded-full', LEVEL_STYLES[level].bar)} style={{ width: `${Math.max(3, score)}%` }} />
      </div>
    </div>
  );
}

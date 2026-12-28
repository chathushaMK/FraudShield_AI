import { AlertOctagon, AlertTriangle, CheckCircle2, Clock3 } from 'lucide-react';
import type { TransactionStatus } from '@shared/types';
import { STATUS_LABEL } from '@shared/utils/risk';
import { cn } from '@shared/utils/cn';

const STYLES: Record<TransactionStatus, { className: string; icon: typeof CheckCircle2 }> = {
  legitimate: { className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', icon: CheckCircle2 },
  suspicious: { className: 'bg-amber-50 text-amber-700 ring-amber-600/25', icon: AlertTriangle },
  fraudulent: { className: 'bg-red-50 text-red-700 ring-red-600/20', icon: AlertOctagon },
  under_review: { className: 'bg-orange-50 text-orange-700 ring-orange-600/20', icon: Clock3 },
};

interface StatusBadgeProps {
  status: TransactionStatus;
  className?: string;
  size?: 'sm' | 'md';
}

export default function StatusBadge({ status, className, size = 'sm' }: StatusBadgeProps) {
  const { className: style, icon: Icon } = STYLES[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full font-medium ring-1 ring-inset',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm',
        style,
        className,
      )}
    >
      <Icon className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

import type { ReactNode } from 'react';
import { AlertTriangle, FlaskConical, Info, RefreshCw } from 'lucide-react';
import { cn } from '@shared/utils/cn';
import Button from './Button';

interface DemoNoticeProps {
  children: ReactNode;
  title?: string;
  className?: string;
}

/** Prominent notice used wherever data is simulated / illustrative. */
export function DemoNotice({ children, title = 'Demo data', className }: DemoNoticeProps) {
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm', className)}>
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
      <div className="text-amber-900">
        <span className="font-semibold">{title}. </span>
        <span className="text-amber-800">{children}</span>
      </div>
    </div>
  );
}

export function DemoPill({ label = 'Demo data', className }: { label?: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-inset ring-amber-600/20',
        className,
      )}
    >
      <FlaskConical className="h-3 w-3" aria-hidden />
      {label}
    </span>
  );
}

export function InfoNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-600', className)}>
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export function ErrorState({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 px-6 py-12 text-center', className)}>
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-800">Something went wrong</p>
        <p className="mt-1 text-sm text-slate-500">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

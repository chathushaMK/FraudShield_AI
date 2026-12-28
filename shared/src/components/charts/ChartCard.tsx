import type { ReactNode } from 'react';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import { Skeleton } from '@shared/components/common/LoadingState';
import { cn } from '@shared/utils/cn';

interface ChartCardProps {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  loading?: boolean;
  heightClassName?: string;
  className?: string;
  children: ReactNode;
}

export default function ChartCard({
  title,
  subtitle,
  actions,
  footer,
  loading = false,
  heightClassName = 'h-72',
  className,
  children,
}: ChartCardProps) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader title={title} subtitle={subtitle} actions={actions} />
      <CardBody className="flex flex-1 flex-col">
        {loading ? (
          <div className={cn('flex flex-col justify-end gap-2', heightClassName)}>
            <Skeleton className="h-full w-full" />
          </div>
        ) : (
          <div className={cn('w-full', heightClassName)}>{children}</div>
        )}
        {footer && <div className="mt-4 border-t border-slate-100 pt-3">{footer}</div>}
      </CardBody>
    </Card>
  );
}

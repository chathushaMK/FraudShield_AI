import { AlertOctagon, BellOff, BrainCircuit, CheckCheck, ClipboardList, FileText, Radar, Trash2 } from 'lucide-react';
import type { AppNotification, NotificationType } from '@shared/types';
import { formatRelative } from '@shared/utils/format';
import { cn } from '@shared/utils/cn';
import EmptyState from './EmptyState';
import LoadingState from './LoadingState';

const TYPE_STYLES: Record<NotificationType, { icon: typeof AlertOctagon; className: string }> = {
  fraud: { icon: AlertOctagon, className: 'bg-red-50 text-red-600' },
  anomaly: { icon: Radar, className: 'bg-orange-50 text-orange-600' },
  review: { icon: ClipboardList, className: 'bg-amber-50 text-amber-600' },
  model: { icon: BrainCircuit, className: 'bg-brand-50 text-brand-600' },
  system: { icon: FileText, className: 'bg-slate-100 text-slate-600' },
};

interface NotificationPanelProps {
  notifications: AppNotification[];
  loading?: boolean;
  onSelect: (notification: AppNotification) => void;
  onMarkAllRead: () => void;
  onClear: () => void;
  className?: string;
}

export default function NotificationPanel({ notifications, loading, onSelect, onMarkAllRead, onClear, className }: NotificationPanelProps) {
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div
      className={cn(
        'w-[calc(100vw-2rem)] max-w-sm animate-pop-in overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96',
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">Notifications</p>
          <p className="text-xs text-slate-500">{unread > 0 ? `${unread} unread alert${unread > 1 ? 's' : ''}` : 'You are all caught up'}</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onMarkAllRead}
            disabled={unread === 0}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-40"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Mark all read
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={notifications.length === 0}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
            aria-label="Clear notifications"
            title="Clear all"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="scrollbar-thin max-h-[420px] overflow-y-auto">
        {loading && notifications.length === 0 && <LoadingState label="Loading alertsâ€¦" className="py-8" />}
        {!loading && notifications.length === 0 && (
          <EmptyState icon={<BellOff className="h-5 w-5" />} title="No notifications" description="New fraud alerts will appear here." className="py-8" />
        )}
        <ul className="divide-y divide-slate-100">
          {notifications.map((n) => {
            const { icon: Icon, className: iconClass } = TYPE_STYLES[n.type];
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => onSelect(n)}
                  className={cn('flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50', !n.read && 'bg-brand-50/30')}
                >
                  <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', iconClass)}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900">{n.title}</span>
                      {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-label="Unread" />}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{n.message}</span>
                    <span className="mt-1 block text-[11px] text-slate-400">{formatRelative(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

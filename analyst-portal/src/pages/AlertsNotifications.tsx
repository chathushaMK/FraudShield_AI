import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  Bell,
  BellOff,
  BrainCircuit,
  Briefcase,
  CheckCheck,
  ClipboardList,
  Eye,
  FileText,
  Filter,
  Radar,
  RefreshCw,
} from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card } from '@shared/components/common/Card';
import SearchInput from '@shared/components/common/SearchInput';
import FilterDropdown from '@shared/components/common/FilterDropdown';
import EmptyState from '@shared/components/common/EmptyState';
import KPICard from '@shared/components/dashboard/KPICard';
import { ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import TransactionDetailsDrawer from '@shared/components/transactions/TransactionDetailsDrawer';
import { useAsync } from '@shared/hooks/useAsync';
import { useToast } from '@shared/context/ToastContext';
import { api, getErrorMessage } from '@shared/services';
import type { AppNotification, NotificationType, Transaction } from '@shared/types';
import { formatDateTime, formatNumber, formatRelative } from '@shared/utils/format';
import { cn } from '@shared/utils/cn';

const TYPE_STYLE: Record<NotificationType, { label: string; icon: typeof AlertOctagon; className: string }> = {
  fraud: { label: 'Fraud Alert', icon: AlertOctagon, className: 'bg-red-50 text-red-600' },
  anomaly: { label: 'Anomaly', icon: Radar, className: 'bg-orange-50 text-orange-600' },
  review: { label: 'Review Queue', icon: ClipboardList, className: 'bg-amber-50 text-amber-600' },
  model: { label: 'Model Update', icon: BrainCircuit, className: 'bg-brand-50 text-brand-600' },
  system: { label: 'System', icon: FileText, className: 'bg-slate-100 text-slate-600' },
};

const TYPE_OPTIONS: { value: NotificationType | 'all'; label: string }[] = [
  { value: 'all', label: 'All alert types' },
  { value: 'fraud', label: 'Fraud Alerts' },
  { value: 'anomaly', label: 'Anomalies' },
  { value: 'review', label: 'Review Queue' },
  { value: 'model', label: 'Model Updates' },
  { value: 'system', label: 'System' },
];

const READ_OPTIONS: { value: 'all' | 'unread' | 'read'; label: string }[] = [
  { value: 'all', label: 'All alerts' },
  { value: 'unread', label: 'Unread only' },
  { value: 'read', label: 'Acknowledged' },
];

export default function AlertsNotifications() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const state = useAsync(() => api.getNotifications(), []);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<NotificationType | 'all'>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [inspectedTxn, setInspectedTxn] = useState<Transaction | null>(null);

  const filtered = useMemo(() => {
    const items = state.data ?? [];
    const term = search.trim().toLowerCase();
    return items.filter((n) => {
      if (typeFilter !== 'all' && n.type !== typeFilter) return false;
      if (readFilter === 'unread' && n.read) return false;
      if (readFilter === 'read' && !n.read) return false;
      if (term && !n.title.toLowerCase().includes(term) && !n.message.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [state.data, search, typeFilter, readFilter]);

  const toggleRead = (id: string) => {
    state.setData((prev) => (prev ? prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n)) : prev));
  };

  const markAllRead = () => {
    state.setData((prev) => (prev ? prev.map((n) => ({ ...n, read: true })) : prev));
    toast({ title: 'All alerts acknowledged', description: 'Marked all notifications as read.', variant: 'success' });
  };

  const inspectTransaction = async (n: AppNotification) => {
    if (!n.read) toggleRead(n.id);
    if (!n.transactionId) return;
    try {
      const txn = await api.getTransaction(n.transactionId);
      setInspectedTxn(txn);
    } catch (err) {
      toast({ title: 'Transaction unavailable', description: getErrorMessage(err), variant: 'warning' });
    }
  };

  if (state.loading && !state.data) {
    return (
      <div>
        <PageHeader title="Alerts & Notifications" description="Centralized triage center for real-time fraud and anomaly alerts." />
        <PageSkeleton />
      </div>
    );
  }

  if (state.error || !state.data) {
    return (
      <div>
        <PageHeader title="Alerts & Notifications" />
        <Card>
          <ErrorState message={state.error ?? 'Failed to load alerts.'} onRetry={state.reload} />
        </Card>
      </div>
    );
  }

  const all = state.data;
  const unreadCount = all.filter((n) => !n.read).length;
  const fraudAlerts = all.filter((n) => n.type === 'fraud').length;
  const anomalyAlerts = all.filter((n) => n.type === 'anomaly').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alerts & Notifications"
        description="Triage real-time fraud alerts, Isolation Forest anomaly warnings, and analyst queue escalations."
        actions={
          <>
            <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={state.reload}>
              Refresh
            </Button>
            <Button size="sm" disabled={unreadCount === 0} leftIcon={<CheckCheck className="h-4 w-4" />} onClick={markAllRead}>
              Mark All Read
            </Button>
          </>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard title="Total Alerts" value={formatNumber(all.length)} icon={<Bell className="h-5 w-5" />} iconBgClassName="bg-slate-100 text-slate-700" />
        <KPICard title="Unread Alerts" value={formatNumber(unreadCount)} icon={<AlertOctagon className="h-5 w-5" />} iconBgClassName="bg-brand-50 text-brand-600" />
        <KPICard title="High-Risk Fraud Alerts" value={formatNumber(fraudAlerts)} icon={<AlertOctagon className="h-5 w-5" />} iconBgClassName="bg-red-50 text-red-600" />
        <KPICard title="Anomaly Warnings" value={formatNumber(anomalyAlerts)} icon={<Radar className="h-5 w-5" />} iconBgClassName="bg-orange-50 text-orange-600" />
      </section>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
          <SearchInput value={search} onChange={setSearch} placeholder="Search alerts or transaction IDâ€¦" className="w-full md:max-w-xs" />
          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Type"
              value={typeFilter}
              defaultValue="all"
              options={TYPE_OPTIONS}
              icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
              onChange={setTypeFilter}
            />
            <FilterDropdown label="Status" value={readFilter} defaultValue="all" options={READ_OPTIONS} onChange={setReadFilter} />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={<BellOff className="h-5 w-5" />} title="No alerts match your filters" description="You are all caught up on this alert view." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {filtered.map((n) => {
              const { label, icon: Icon, className } = TYPE_STYLE[n.type];
              return (
                <li
                  key={n.id}
                  className={cn(
                    'flex flex-col gap-3 px-5 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between',
                    !n.read && 'bg-brand-50/25',
                  )}
                >
                  <div className="flex items-start gap-3.5">
                    <span className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', className)}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{label}</span>
                        {!n.read && (
                          <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">New</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.message}</p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {formatDateTime(n.createdAt)} ({formatRelative(n.createdAt)})
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    {n.transactionId && (
                      <>
                        <Button variant="secondary" size="sm" leftIcon={<Eye className="h-3.5 w-3.5" />} onClick={() => inspectTransaction(n)}>
                          Inspect
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon={<Briefcase className="h-3.5 w-3.5" />}
                          onClick={() => navigate(`/analyst/cases?txn=${encodeURIComponent(n.transactionId as string)}`)}
                        >
                          Open Case
                        </Button>
                      </>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => toggleRead(n.id)}>
                      {n.read ? 'Mark Unread' : 'Acknowledge'}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <TransactionDetailsDrawer
        transaction={inspectedTxn}
        onClose={() => setInspectedTxn(null)}
        onStatusUpdated={setInspectedTxn}
        explainBasePath="/analyst/explainability"
        onCreateCase={(txn) => navigate(`/analyst/cases?txn=${encodeURIComponent(txn.id)}`)}
      />
    </div>
  );
}

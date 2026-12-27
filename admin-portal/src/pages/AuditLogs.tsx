import { useMemo, useState } from 'react';
import { Download, Eye, Filter, RotateCcw, ScrollText } from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card } from '@shared/components/common/Card';
import DataTable, { type Column } from '@shared/components/common/DataTable';
import SearchInput from '@shared/components/common/SearchInput';
import FilterDropdown from '@shared/components/common/FilterDropdown';
import Pagination from '@shared/components/common/Pagination';
import Drawer from '@shared/components/common/Drawer';
import EmptyState from '@shared/components/common/EmptyState';
import { ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import { useAsync } from '@shared/hooks/useAsync';
import { paginate } from '@shared/hooks/useTableState';
import { useToast } from '@shared/context/ToastContext';
import { api } from '@shared/services';
import type { AuditCategory, AuditLogEntry, AuditSeverity, UserRole } from '@shared/types/rbac';
import { exportCsv } from '@shared/utils/csv';
import { formatDateTime, formatNumber } from '@shared/utils/format';
import { cn } from '@shared/utils/cn';

const CATEGORY_OPTIONS: { value: AuditCategory | 'all'; label: string }[] = [
  { value: 'all', label: 'All categories' },
  { value: 'auth', label: 'Authentication' },
  { value: 'user_management', label: 'User Management' },
  { value: 'model_ops', label: 'Model Operations' },
  { value: 'configuration', label: 'Configuration' },
  { value: 'investigation', label: 'Investigation' },
  { value: 'report', label: 'Reports' },
];

const SEVERITY_OPTIONS: { value: AuditSeverity | 'all'; label: string }[] = [
  { value: 'all', label: 'All severities' },
  { value: 'critical', label: 'Critical' },
  { value: 'warning', label: 'Warning' },
  { value: 'info', label: 'Info' },
];

const ACTOR_OPTIONS: { value: UserRole | 'system' | 'all'; label: string }[] = [
  { value: 'all', label: 'All actors' },
  { value: 'admin', label: 'Admin' },
  { value: 'analyst', label: 'Fraud Analyst' },
  { value: 'system', label: 'System' },
];

const SEVERITY_BADGE: Record<AuditSeverity, string> = {
  info: 'bg-brand-50 text-brand-700 ring-brand-600/20',
  warning: 'bg-amber-50 text-amber-700 ring-amber-600/25',
  critical: 'bg-red-50 text-red-700 ring-red-600/20',
};

export default function AuditLogs() {
  const { toast } = useToast();
  const state = useAsync(() => api.getAuditLogs(), []);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<AuditCategory | 'all'>('all');
  const [severity, setSeverity] = useState<AuditSeverity | 'all'>('all');
  const [actorRole, setActorRole] = useState<UserRole | 'system' | 'all'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);

  const filtered = useMemo(() => {
    const list = state.data ?? [];
    const term = search.trim().toLowerCase();
    return list.filter((e) => {
      if (category !== 'all' && e.category !== category) return false;
      if (severity !== 'all' && e.severity !== severity) return false;
      if (actorRole !== 'all' && e.actorRole !== actorRole) return false;
      if (
        term &&
        !e.id.toLowerCase().includes(term) &&
        !e.action.toLowerCase().includes(term) &&
        !e.actorName.toLowerCase().includes(term) &&
        !e.actorEmail.toLowerCase().includes(term) &&
        !e.resource.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [state.data, search, category, severity, actorRole]);

  const rows = useMemo(() => paginate(filtered, page, pageSize), [filtered, page, pageSize]);

  const handleExport = () => {
    exportCsv(`fraudshield-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`, filtered, [
      { header: 'Audit ID', value: (r) => r.id },
      { header: 'Timestamp', value: (r) => r.timestamp },
      { header: 'Actor', value: (r) => r.actorName },
      { header: 'Email', value: (r) => r.actorEmail },
      { header: 'Role', value: (r) => r.actorRole },
      { header: 'Category', value: (r) => r.category },
      { header: 'Severity', value: (r) => r.severity },
      { header: 'Action', value: (r) => r.action },
      { header: 'Resource', value: (r) => r.resource },
      { header: 'IP Address', value: (r) => r.ipAddress },
      { header: 'Details', value: (r) => r.details },
    ]);
    toast({ title: 'Audit logs exported', description: `Exported ${formatNumber(filtered.length)} events to CSV.`, variant: 'success' });
  };

  const columns: Column<AuditLogEntry>[] = useMemo(
    () => [
      {
        key: 'timestamp',
        header: 'Timestamp',
        render: (r) => (
          <div>
            <span className="font-mono text-xs font-semibold text-slate-800">{r.id}</span>
            <p className="whitespace-nowrap text-[11px] text-slate-500">{formatDateTime(r.timestamp)}</p>
          </div>
        ),
      },
      {
        key: 'actor',
        header: 'Actor',
        render: (r) => (
          <div>
            <p className="text-sm font-medium text-slate-900">{r.actorName}</p>
            <p className="text-xs text-slate-500">
              {r.actorEmail} Â· <span className="uppercase">{r.actorRole}</span>
            </p>
          </div>
        ),
      },
      {
        key: 'action',
        header: 'Action & Resource',
        render: (r) => (
          <div>
            <p className="font-medium text-slate-900">{r.action}</p>
            <p className="font-mono text-xs text-slate-500">{r.resource}</p>
          </div>
        ),
      },
      {
        key: 'category',
        header: 'Category',
        hideBelow: 'lg',
        render: (r) => (
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-700">
            {r.category.replace('_', ' ')}
          </span>
        ),
      },
      {
        key: 'severity',
        header: 'Severity',
        render: (r) => (
          <span
            className={cn(
              'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset',
              SEVERITY_BADGE[r.severity],
            )}
          >
            {r.severity}
          </span>
        ),
      },
      {
        key: 'inspect',
        header: 'Inspect',
        align: 'right',
        render: (r) => (
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              setSelected(r);
            }}
          >
            Details
          </Button>
        ),
      },
    ],
    [],
  );

  if (state.loading && !state.data) {
    return (
      <div>
        <PageHeader title="Audit Logs" description="Chronological record of authentication, RBAC, model ops, and analyst actions." />
        <PageSkeleton />
      </div>
    );
  }

  if (state.error || !state.data) {
    return (
      <div>
        <PageHeader title="Audit Logs" />
        <Card>
          <ErrorState message={state.error ?? 'Failed to load audit logs.'} onRetry={state.reload} />
        </Card>
      </div>
    );
  }

  const hasFilters = Boolean(search) || category !== 'all' || severity !== 'all' || actorRole !== 'all';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Complete security and governance trail capturing Admin actions, model deployments, and Analyst dispositions."
        actions={
          <Button variant="secondary" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport}>
            Export CSV
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search audit ID, action, user or resourceâ€¦"
            className="w-full lg:max-w-xs"
          />
          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Category"
              value={category}
              defaultValue="all"
              options={CATEGORY_OPTIONS}
              icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
              onChange={(v) => {
                setCategory(v);
                setPage(1);
              }}
            />
            <FilterDropdown
              label="Role"
              value={actorRole}
              defaultValue="all"
              options={ACTOR_OPTIONS}
              onChange={(v) => {
                setActorRole(v);
                setPage(1);
              }}
            />
            <FilterDropdown
              label="Severity"
              value={severity}
              defaultValue="all"
              options={SEVERITY_OPTIONS}
              onChange={(v) => {
                setSeverity(v);
                setPage(1);
              }}
            />
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => {
                  setSearch('');
                  setCategory('all');
                  setSeverity('all');
                  setActorRole('all');
                  setPage(1);
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={rows}
          rowKey={(r) => r.id}
          onRowClick={setSelected}
          selectedKey={selected?.id}
          caption="Security audit trail"
          emptyState={<EmptyState icon={<ScrollText className="h-5 w-5" />} title="No matching audit events" description="Broaden your filters to inspect historical events." />}
        />

        {filtered.length > 0 && (
          <Pagination
            page={page}
            pageSize={pageSize}
            total={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        )}
      </Card>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? <span className="font-mono">{selected.id}</span> : null}
        subtitle={selected ? formatDateTime(selected.timestamp) : undefined}
        widthClassName="max-w-lg"
      >
        {selected && (
          <div className="space-y-5 p-5 text-sm">
            <div className="flex items-center justify-between">
              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-700">
                {selected.category.replace('_', ' ')}
              </span>
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset',
                  SEVERITY_BADGE[selected.severity],
                )}
              >
                {selected.severity}
              </span>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Action</p>
              <p className="mt-1 text-base font-semibold text-slate-900">{selected.action}</p>
            </div>

            <dl className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Actor</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">{selected.actorName}</dd>
                <dd className="text-slate-500">{selected.actorEmail}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Role / Origin IP</dt>
                <dd className="mt-0.5 font-semibold uppercase text-slate-900">{selected.actorRole}</dd>
                <dd className="font-mono text-slate-500">{selected.ipAddress}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Target Resource</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900">{selected.resource}</dd>
              </div>
            </dl>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Event Details</p>
              <p className="mt-1.5 rounded-lg border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-700">
                {selected.details}
              </p>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}

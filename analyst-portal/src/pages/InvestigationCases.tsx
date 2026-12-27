import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertOctagon,
  BrainCircuit,
  Briefcase,
  CheckCircle2,
  Clock3,
  Eye,
  Filter,
  MessageSquarePlus,
  Plus,
  Send,
  ShieldAlert,
} from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card } from '@shared/components/common/Card';
import DataTable, { type Column } from '@shared/components/common/DataTable';
import SearchInput from '@shared/components/common/SearchInput';
import FilterDropdown from '@shared/components/common/FilterDropdown';
import Drawer from '@shared/components/common/Drawer';
import RiskBadge from '@shared/components/common/RiskBadge';
import EmptyState from '@shared/components/common/EmptyState';
import KPICard from '@shared/components/dashboard/KPICard';
import { ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import TransactionDetailsDrawer from '@shared/components/transactions/TransactionDetailsDrawer';
import { useAsync } from '@shared/hooks/useAsync';
import { useAuth } from '@shared/context/AuthContext';
import { useToast } from '@shared/context/ToastContext';
import { api, getErrorMessage } from '@shared/services';
import type { Transaction } from '@shared/types';
import type { CasePriority, CaseStatus, InvestigationCase } from '@shared/types/rbac';
import { formatCurrency, formatDateTime, formatNumber, formatRelative } from '@shared/utils/format';
import { cn } from '@shared/utils/cn';

const createCaseSchema = z.object({
  title: z.string().trim().min(4, 'Case title must be at least 4 characters'),
  transactionId: z.string().trim().min(4, 'Enter a valid transaction ID (e.g., TXN-4817...)'),
  priority: z.enum(['critical', 'high', 'medium', 'low']),
  assignee: z.string().trim().min(2, 'Assignee is required'),
  summary: z.string().trim().min(8, 'Provide a concise investigation summary'),
});

type CreateCaseForm = z.infer<typeof createCaseSchema>;

const STATUS_OPTIONS: { value: CaseStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'escalated', label: 'Escalated' },
  { value: 'resolved_fraud', label: 'Resolved â€“ Fraud' },
  { value: 'resolved_legitimate', label: 'Resolved â€“ False Positive' },
];

const PRIORITY_OPTIONS: { value: CasePriority | 'all'; label: string }[] = [
  { value: 'all', label: 'All priorities' },
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const STATUS_STYLE: Record<CaseStatus, { label: string; className: string }> = {
  open: { label: 'Open', className: 'bg-brand-50 text-brand-700 ring-brand-600/20' },
  in_progress: { label: 'In Progress', className: 'bg-amber-50 text-amber-700 ring-amber-600/25' },
  escalated: { label: 'Escalated', className: 'bg-red-50 text-red-700 ring-red-600/20' },
  resolved_fraud: { label: 'Confirmed Fraud', className: 'bg-rose-50 text-rose-700 ring-rose-600/20' },
  resolved_legitimate: { label: 'False Positive', className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
};

const PRIORITY_STYLE: Record<CasePriority, string> = {
  critical: 'bg-red-50 text-red-700 ring-red-600/20',
  high: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  medium: 'bg-amber-50 text-amber-700 ring-amber-600/25',
  low: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

export default function InvestigationCases() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { toast } = useToast();

  const casesState = useAsync(() => api.getCases(), []);
  const txnsState = useAsync(() => api.getTransactions({ sortBy: 'riskScore', sortDir: 'desc', page: 1, pageSize: 40 }), []);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CaseStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<CasePriority | 'all'>('all');
  const [selectedCase, setSelectedCase] = useState<InvestigationCase | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<CaseStatus | null>(null);
  const [noteText, setNoteText] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [inspectedTxn, setInspectedTxn] = useState<Transaction | null>(null);

  const form = useForm<CreateCaseForm>({
    resolver: zodResolver(createCaseSchema),
    defaultValues: {
      title: '',
      transactionId: '',
      priority: 'high',
      assignee: user?.name ?? 'Marcus Chen',
      summary: '',
    },
  });

  // Handle ?txn=TXN-... (open Create Case prefilled) or ?case=CASE-... (open Case Drawer)
  const urlTxn = searchParams.get('txn');
  const urlCase = searchParams.get('case');

  useEffect(() => {
    if (urlTxn) {
      form.setValue('transactionId', urlTxn);
      form.setValue('title', `Suspicious activity review for ${urlTxn}`);
      setCreateOpen(true);
    }
  }, [urlTxn, form]);

  useEffect(() => {
    if (urlCase && casesState.data) {
      const match = casesState.data.find((c) => c.id === urlCase);
      if (match) setSelectedCase(match);
    }
  }, [urlCase, casesState.data]);

  const clearUrlParam = (key: string) => {
    if (!searchParams.has(key)) return;
    const next = new URLSearchParams(searchParams);
    next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const handleCreate = async (values: CreateCaseForm) => {
    setCreating(true);
    try {
      const created = await api.createCase(values);
      casesState.setData((prev) => (prev ? [created, ...prev] : [created]));
      toast({ title: `Opened ${created.id}`, description: `Linked to ${created.transactionId}.`, variant: 'success' });
      form.reset({ title: '', transactionId: '', priority: 'high', assignee: user?.name ?? 'Marcus Chen', summary: '' });
      setCreateOpen(false);
      clearUrlParam('txn');
      setSelectedCase(created);
    } catch (err) {
      toast({ title: 'Could not create case', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (status: CaseStatus) => {
    if (!selectedCase || selectedCase.status === status) return;
    setUpdatingStatus(status);
    try {
      const updated = await api.updateCaseStatus(selectedCase.id, status);
      setSelectedCase(updated);
      casesState.setData((prev) => (prev ? prev.map((c) => (c.id === updated.id ? updated : c)) : prev));
      toast({ title: 'Case status updated', description: `${updated.id} â†’ ${STATUS_STYLE[status].label}`, variant: 'success' });
    } catch (err) {
      toast({ title: 'Update failed', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleAddNote = async () => {
    if (!selectedCase || !noteText.trim()) return;
    setAddingNote(true);
    try {
      const updated = await api.addCaseNote(selectedCase.id, user?.name ?? 'Marcus Chen', noteText);
      setSelectedCase(updated);
      casesState.setData((prev) => (prev ? prev.map((c) => (c.id === updated.id ? updated : c)) : prev));
      setNoteText('');
      toast({ title: 'Note logged', description: `Added investigation note to ${updated.id}.`, variant: 'info' });
    } catch (err) {
      toast({ title: 'Could not save note', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setAddingNote(false);
    }
  };

  const handleInspectLinkedTxn = async (txnId: string) => {
    try {
      const txn = await api.getTransaction(txnId);
      setInspectedTxn(txn);
    } catch (err) {
      toast({ title: 'Transaction unavailable', description: getErrorMessage(err), variant: 'warning' });
    }
  };

  const filteredCases = useMemo(() => {
    const list = casesState.data ?? [];
    const term = search.trim().toLowerCase();
    return list.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && c.priority !== priorityFilter) return false;
      if (
        term &&
        !c.id.toLowerCase().includes(term) &&
        !c.title.toLowerCase().includes(term) &&
        !c.transactionId.toLowerCase().includes(term) &&
        !c.merchant.toLowerCase().includes(term) &&
        !c.assignee.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [casesState.data, search, statusFilter, priorityFilter]);

  const columns: Column<InvestigationCase>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'Case',
        render: (c) => (
          <div>
            <span className="font-mono text-xs font-semibold text-brand-700">{c.id}</span>
            <p className="font-medium text-slate-900">{c.title}</p>
          </div>
        ),
      },
      {
        key: 'transaction',
        header: 'Linked Transaction',
        render: (c) => (
          <div className="text-xs">
            <span className="font-mono font-semibold text-slate-800">{c.transactionId}</span>
            <p className="text-slate-500">
              {c.merchant} Â· <span className="num font-medium">{formatCurrency(c.amount)}</span>
            </p>
          </div>
        ),
      },
      {
        key: 'priority',
        header: 'Priority',
        render: (c) => (
          <span
            className={cn(
              'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset',
              PRIORITY_STYLE[c.priority],
            )}
          >
            {c.priority}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (c) => (
          <span
            className={cn(
              'inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
              STATUS_STYLE[c.status].className,
            )}
          >
            {STATUS_STYLE[c.status].label}
          </span>
        ),
      },
      {
        key: 'assignee',
        header: 'Assignee',
        hideBelow: 'lg',
        render: (c) => <span className="text-xs font-medium text-slate-700">{c.assignee}</span>,
      },
      {
        key: 'updatedAt',
        header: 'Updated',
        hideBelow: 'xl',
        render: (c) => <span className="text-xs text-slate-500">{formatRelative(c.updatedAt)}</span>,
      },
      {
        key: 'open',
        header: 'Action',
        align: 'right',
        render: (c) => (
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedCase(c);
            }}
          >
            Open
          </Button>
        ),
      },
    ],
    [],
  );

  if (casesState.loading && !casesState.data) {
    return (
      <div>
        <PageHeader title="Investigation Cases" description="Manage active fraud investigations, analyst notes, and resolution outcomes." />
        <PageSkeleton />
      </div>
    );
  }

  if (casesState.error || !casesState.data) {
    return (
      <div>
        <PageHeader title="Investigation Cases" />
        <Card>
          <ErrorState message={casesState.error ?? 'Failed to load cases.'} onRetry={casesState.reload} />
        </Card>
      </div>
    );
  }

  const all = casesState.data;
  const openCount = all.filter((c) => c.status === 'open').length;
  const inProgressCount = all.filter((c) => c.status === 'in_progress').length;
  const escalatedCount = all.filter((c) => c.status === 'escalated').length;
  const resolvedCount = all.filter((c) => c.status === 'resolved_fraud' || c.status === 'resolved_legitimate').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Investigation Cases"
        description="Track end-to-end fraud investigations, document analyst findings, and resolve flagged transactions."
        actions={
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            New Case
          </Button>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard title="Open Cases" value={formatNumber(openCount)} icon={<Briefcase className="h-5 w-5" />} iconBgClassName="bg-brand-50 text-brand-600" />
        <KPICard title="In Progress" value={formatNumber(inProgressCount)} icon={<Clock3 className="h-5 w-5" />} iconBgClassName="bg-amber-50 text-amber-600" />
        <KPICard title="Escalated" value={formatNumber(escalatedCount)} icon={<ShieldAlert className="h-5 w-5" />} iconBgClassName="bg-red-50 text-red-600" />
        <KPICard title="Resolved" value={formatNumber(resolvedCount)} icon={<CheckCircle2 className="h-5 w-5" />} iconBgClassName="bg-emerald-50 text-emerald-600" />
      </section>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search case ID, title, transaction ID or analystâ€¦"
            className="w-full md:max-w-sm"
          />
          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Status"
              value={statusFilter}
              defaultValue="all"
              options={STATUS_OPTIONS}
              icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
              onChange={setStatusFilter}
            />
            <FilterDropdown
              label="Priority"
              value={priorityFilter}
              defaultValue="all"
              options={PRIORITY_OPTIONS}
              onChange={setPriorityFilter}
            />
            {(search || statusFilter !== 'all' || priorityFilter !== 'all') && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                  setPriorityFilter('all');
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredCases}
          rowKey={(c) => c.id}
          onRowClick={setSelectedCase}
          selectedKey={selectedCase?.id}
          caption="Fraud investigation cases"
          emptyState={<EmptyState title="No matching cases" description="Create a new case or clear your filters." />}
        />
      </Card>

      {/* Case Investigation Drawer */}
      <Drawer
        open={Boolean(selectedCase)}
        onClose={() => {
          setSelectedCase(null);
          clearUrlParam('case');
        }}
        title={
          selectedCase ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-base font-semibold text-brand-700">{selectedCase.id}</span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
                  STATUS_STYLE[selectedCase.status].className,
                )}
              >
                {STATUS_STYLE[selectedCase.status].label}
              </span>
            </div>
          ) : null
        }
        subtitle={selectedCase?.title}
        footer={
          selectedCase && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                  onClick={() => handleInspectLinkedTxn(selectedCase.transactionId)}
                >
                  Inspect Transaction
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<BrainCircuit className="h-3.5 w-3.5 text-brand-600" />}
                  onClick={() => navigate(`/analyst/explainability?id=${encodeURIComponent(selectedCase.transactionId)}`)}
                >
                  Explain SHAP
                </Button>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedCase(null)}>
                Close
              </Button>
            </div>
          )
        }
      >
        {selectedCase && (
          <div className="divide-y divide-slate-100">
            <section className="grid grid-cols-2 gap-3 bg-slate-50/70 p-5 text-xs">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-slate-500">Linked Transaction</p>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-900">{selectedCase.transactionId}</p>
                <p className="mt-0.5 text-slate-600">
                  {selectedCase.merchant} Â· <span className="num font-semibold">{formatCurrency(selectedCase.amount)}</span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-slate-500">Risk & Assignee</p>
                  <RiskBadge level={selectedCase.riskScore >= 85 ? 'critical' : selectedCase.riskScore >= 60 ? 'high' : 'medium'} score={selectedCase.riskScore} />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">{selectedCase.assignee}</p>
                <p className="text-slate-500">Opened {formatDateTime(selectedCase.createdAt)}</p>
              </div>
            </section>

            <section className="p-5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Case Summary</h4>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{selectedCase.summary}</p>
            </section>

            {/* Workflow transitions */}
            <section className="p-5">
              <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Update Case Resolution</h4>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { status: 'in_progress', label: 'In Progress', variant: 'secondary' },
                    { status: 'escalated', label: 'Escalate Case', variant: 'warning' },
                    { status: 'resolved_fraud', label: 'Confirm Fraud', variant: 'danger' },
                    { status: 'resolved_legitimate', label: 'False Positive', variant: 'success' },
                  ] as const
                ).map((btn) => (
                  <Button
                    key={btn.status}
                    size="sm"
                    variant={selectedCase.status === btn.status ? 'primary' : btn.variant}
                    disabled={updatingStatus !== null || selectedCase.status === btn.status}
                    loading={updatingStatus === btn.status}
                    onClick={() => handleStatusChange(btn.status)}
                  >
                    {btn.label}
                  </Button>
                ))}
              </div>
            </section>

            {/* Analyst Notes */}
            <section className="p-5">
              <h4 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <MessageSquarePlus className="h-3.5 w-3.5" /> Investigation Notes ({selectedCase.notes.length})
              </h4>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddNote();
                  }}
                  placeholder="Add an analyst finding or verification noteâ€¦"
                  className="input flex-1 text-xs"
                />
                <Button size="sm" loading={addingNote} disabled={!noteText.trim()} leftIcon={<Send className="h-3.5 w-3.5" />} onClick={handleAddNote}>
                  Log Note
                </Button>
              </div>

              <ul className="mt-4 space-y-2.5">
                {selectedCase.notes.map((note) => (
                  <li key={note.id} className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">{note.author}</span>
                      <span className="text-[11px] text-slate-400">{formatDateTime(note.createdAt)}</span>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-700">{note.content}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </Drawer>

      {/* Create Case Drawer */}
      <Drawer
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          clearUrlParam('txn');
        }}
        title="Open Investigation Case"
        subtitle="Attach a flagged transaction to a tracked fraud investigation"
      >
        <form onSubmit={form.handleSubmit(handleCreate)} noValidate className="space-y-4 p-5">
          <div>
            <label htmlFor="case-txn-id" className="label">Linked Transaction ID</label>
            <input
              id="case-txn-id"
              list="flagged-txn-options"
              placeholder="Select or type TXN-..."
              {...form.register('transactionId')}
              className={cn('input font-mono text-xs', form.formState.errors.transactionId && 'input-error')}
            />
            <datalist id="flagged-txn-options">
              {(txnsState.data?.items ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} Â· ${t.amount.toFixed(2)} Â· {t.merchant} (Risk {t.riskScore})
                </option>
              ))}
            </datalist>
            {form.formState.errors.transactionId && <p className="field-error">{form.formState.errors.transactionId.message}</p>}
          </div>

          <div>
            <label htmlFor="case-title" className="label">Case Title</label>
            <input id="case-title" type="text" {...form.register('title')} className={cn('input', form.formState.errors.title && 'input-error')} />
            {form.formState.errors.title && <p className="field-error">{form.formState.errors.title.message}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="case-priority" className="label">Priority</label>
              <select id="case-priority" {...form.register('priority')} className="input">
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label htmlFor="case-assignee" className="label">Assigned Analyst</label>
              <input id="case-assignee" type="text" {...form.register('assignee')} className={cn('input', form.formState.errors.assignee && 'input-error')} />
              {form.formState.errors.assignee && <p className="field-error">{form.formState.errors.assignee.message}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="case-summary" className="label">Initial Investigation Summary</label>
            <textarea
              id="case-summary"
              rows={4}
              {...form.register('summary')}
              className={cn('input h-auto py-2', form.formState.errors.summary && 'input-error')}
              placeholder="Document triggering signals, merchant anomalies, or SHAP findingsâ€¦"
            />
            {form.formState.errors.summary && <p className="field-error">{form.formState.errors.summary.message}</p>}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={creating} leftIcon={<AlertOctagon className="h-4 w-4" />}>
              Create Case
            </Button>
          </div>
        </form>
      </Drawer>

      <TransactionDetailsDrawer
        transaction={inspectedTxn}
        onClose={() => setInspectedTxn(null)}
        onStatusUpdated={setInspectedTxn}
        explainBasePath="/analyst/explainability"
      />
    </div>
  );
}

import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BrainCircuit,
  Briefcase,
  Clock3,
  Eye,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import DataTable, { type Column } from '@shared/components/common/DataTable';
import StatusBadge from '@shared/components/common/StatusBadge';
import RiskBadge, { RiskScoreBar } from '@shared/components/common/RiskBadge';
import KPICard from '@shared/components/dashboard/KPICard';
import { FraudTrendsLineChart, RiskDistributionBarChart } from '@shared/components/charts/OverviewCharts';
import { DemoPill, ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import TransactionDetailsDrawer from '@shared/components/transactions/TransactionDetailsDrawer';
import { useAsync } from '@shared/hooks/useAsync';
import { useAuth } from '@shared/context/AuthContext';
import { useSettings } from '@shared/context/SettingsContext';
import { api } from '@shared/services';
import type { Transaction } from '@shared/types';
import { formatCurrency, formatDateTime, formatNumber, formatPercent, formatRelative } from '@shared/utils/format';
import { cn } from '@shared/utils/cn';

const PRIORITY_BADGE = {
  critical: 'bg-red-50 text-red-700 ring-red-600/20',
  high: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  medium: 'bg-amber-50 text-amber-700 ring-amber-600/25',
  low: 'bg-slate-100 text-slate-600 ring-slate-500/20',
} as const;

export default function AnalystDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { settings } = useSettings();
  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null);

  const state = useAsync(async () => {
    const [summary, flaggedTxns, cases] = await Promise.all([
      api.getDashboardSummary(),
      api.getTransactions({ sortBy: 'riskScore', sortDir: 'desc', page: 1, pageSize: 8 }),
      api.getCases(),
    ]);
    return { summary, flaggedTxns, cases };
  }, []);

  const handleStatusUpdated = useCallback(
    (updated: Transaction) => {
      setSelectedTxn(updated);
      state.setData((prev) =>
        prev
          ? {
              ...prev,
              flaggedTxns: {
                ...prev.flaggedTxns,
                items: prev.flaggedTxns.items.map((item) => (item.id === updated.id ? updated : item)),
              },
            }
          : prev,
      );
    },
    [state.setData],
  );

  const columns: Column<Transaction>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'Transaction',
        render: (r) => (
          <div>
            <span className="font-mono text-xs font-semibold text-slate-900">{r.id}</span>
            <p className="text-xs text-slate-500">{r.merchant}</p>
          </div>
        ),
      },
      {
        key: 'amount',
        header: 'Amount',
        align: 'right',
        render: (r) => <span className="num font-semibold text-slate-900">{formatCurrency(r.amount)}</span>,
      },
      {
        key: 'timestamp',
        header: 'Detected',
        hideBelow: 'md',
        render: (r) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(r.timestamp)}</span>,
      },
      {
        key: 'riskScore',
        header: 'Risk Score',
        render: (r) => <RiskScoreBar score={r.riskScore} level={r.riskLevel} />,
      },
      {
        key: 'status',
        header: 'Decision',
        render: (r) => <StatusBadge status={r.status} />,
      },
      {
        key: 'actions',
        header: 'Triage',
        align: 'right',
        render: (r) => (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<BrainCircuit className="h-3.5 w-3.5 text-brand-600" />}
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/analyst/explainability?id=${encodeURIComponent(r.id)}`);
              }}
            >
              SHAP
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Eye className="h-3.5 w-3.5" />}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedTxn(r);
              }}
            >
              Review
            </Button>
          </div>
        ),
      },
    ],
    [navigate],
  );

  if (state.loading && !state.data) {
    return (
      <div>
        <PageHeader title="Fraud Analyst Dashboard" description="Active triage queue, investigation cases, and real-time risk alerts." />
        <PageSkeleton />
      </div>
    );
  }

  if (state.error || !state.data) {
    return (
      <div>
        <PageHeader title="Fraud Analyst Dashboard" />
        <Card>
          <ErrorState message={state.error ?? 'Failed to load analyst workspace.'} onRetry={state.reload} />
        </Card>
      </div>
    );
  }

  const { summary, flaggedTxns, cases } = state.data;
  const openCases = cases.filter((c) => c.status === 'open' || c.status === 'in_progress' || c.status === 'escalated');
  const escalatedCount = cases.filter((c) => c.status === 'escalated').length;
  const fraudKpi = summary.kpis.find((k) => k.id === 'fraud');
  const rateKpi = summary.kpis.find((k) => k.id === 'rate');
  const pendingKpi = summary.kpis.find((k) => k.id === 'pending');

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user?.name.split(' ')[0] ?? 'Analyst'}`}
        description="Operational fraud investigation workspace: triage high-risk transactions, review SHAP drivers, and manage active cases."
        badge={<DemoPill label="SOC Triage Feed" />}
        actions={
          <>
            <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={state.reload}>
              Refresh Queue
            </Button>
            <Button size="sm" leftIcon={<ScanSearch className="h-3.5 w-3.5" />} onClick={() => navigate('/analyst/fraud-detection')}>
              Analyze Transaction
            </Button>
          </>
        }
      />

      {/* Analyst Operations KPIs */}
      <section aria-label="Analyst KPIs" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard
          title="Active Investigation Cases"
          value={formatNumber(openCases.length)}
          icon={<Briefcase className="h-5 w-5" />}
          iconBgClassName="bg-brand-50 text-brand-600"
          caption={`${escalatedCount} escalated to critical`}
        />
        <KPICard
          title="Pending Reviews"
          value={formatNumber(pendingKpi?.value ?? 0)}
          icon={<Clock3 className="h-5 w-5" />}
          iconBgClassName="bg-orange-50 text-orange-600"
          change={pendingKpi?.change}
          positiveIsGood={false}
          trend={pendingKpi?.trend}
          caption="review queue backlog"
        />
        <KPICard
          title="Fraud Detected (30D)"
          value={formatNumber(fraudKpi?.value ?? 0)}
          icon={<ShieldAlert className="h-5 w-5" />}
          iconBgClassName="bg-red-50 text-red-600"
          change={fraudKpi?.change}
          positiveIsGood={false}
          trend={fraudKpi?.trend}
          caption="confirmed high-risk alerts"
        />
        <KPICard
          title="Fraud Detection Rate"
          value={formatPercent(rateKpi?.value ?? 0, 2)}
          icon={<ShieldCheck className="h-5 w-5" />}
          iconBgClassName="bg-emerald-50 text-emerald-600"
          change={rateKpi?.change}
          positiveIsGood
          trend={rateKpi?.trend}
          caption="capture efficiency"
        />
      </section>

      {/* Priority Triage Queue + Active Cases Side-by-Side */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader
            title="Priority Triage Queue"
            subtitle="Highest-risk transactions awaiting review â€” click any row to inspect or change disposition"
            actions={
              <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />} onClick={() => navigate('/analyst/transactions')}>
                All Transactions
              </Button>
            }
          />
          <DataTable
            columns={columns}
            data={flaggedTxns.items}
            rowKey={(r) => r.id}
            onRowClick={setSelectedTxn}
            selectedKey={selectedTxn?.id}
            density={settings.preferences.density}
            caption="Priority analyst review queue"
          />
        </Card>

        <Card className="flex flex-col xl:col-span-5">
          <CardHeader
            title="Active Investigation Cases"
            subtitle="Open and escalated cases assigned across Fraud Operations"
            icon={<Briefcase className="h-4 w-4 text-brand-600" />}
            actions={
              <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />} onClick={() => navigate('/analyst/cases')}>
                Manage Cases
              </Button>
            }
          />
          <CardBody className="flex-1 divide-y divide-slate-100 p-0">
            {openCases.slice(0, 5).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => navigate(`/analyst/cases?case=${encodeURIComponent(c.id)}`)}
                className="flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-brand-700">{c.id}</span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ring-1 ring-inset',
                        PRIORITY_BADGE[c.priority],
                      )}
                    >
                      {c.priority}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-slate-900">{c.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {c.transactionId} Â· {formatCurrency(c.amount)} Â· {c.assignee} Â· {formatRelative(c.updatedAt)}
                  </p>
                </div>
                <RiskBadge level={c.riskScore >= 85 ? 'critical' : c.riskScore >= 60 ? 'high' : 'medium'} score={c.riskScore} />
              </button>
            ))}
          </CardBody>
        </Card>
      </section>

      {/* Analyst Trend Charts */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <FraudTrendsLineChart data={summary.fraudTrends} />
        <RiskDistributionBarChart data={summary.riskDistribution} />
      </section>

      <TransactionDetailsDrawer
        transaction={selectedTxn}
        onClose={() => setSelectedTxn(null)}
        onStatusUpdated={handleStatusUpdated}
        explainBasePath="/analyst/explainability"
        onCreateCase={(txn) => navigate(`/analyst/cases?txn=${encodeURIComponent(txn.id)}`)}
      />
    </div>
  );
}

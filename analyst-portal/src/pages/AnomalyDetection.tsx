import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertTriangle, Eye, Filter, Gauge, Radar, ShieldAlert, Trees } from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import DataTable, { type Column } from '@shared/components/common/DataTable';
import StatusBadge from '@shared/components/common/StatusBadge';
import RiskBadge from '@shared/components/common/RiskBadge';
import SearchInput from '@shared/components/common/SearchInput';
import FilterDropdown from '@shared/components/common/FilterDropdown';
import Pagination from '@shared/components/common/Pagination';
import EmptyState from '@shared/components/common/EmptyState';
import { DemoPill, ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import KPICard from '@shared/components/dashboard/KPICard';
import ChartCard from '@shared/components/charts/ChartCard';
import ChartTooltip from '@shared/components/charts/ChartTooltip';
import TransactionDetailsDrawer from '@shared/components/transactions/TransactionDetailsDrawer';
import { useAsync } from '@shared/hooks/useAsync';
import { paginate, useTableState } from '@shared/hooks/useTableState';
import { useSettings } from '@shared/context/SettingsContext';
import { api } from '@shared/services';
import type { AnomalyRecord, AnomalySeverity, Transaction } from '@shared/types';
import { formatCompact, formatCurrency, formatDateTime, formatNumber, formatPercent } from '@shared/utils/format';
import { COLORS } from '@shared/utils/risk';

type AnomalySortKey = 'anomalyScore' | 'amount' | 'timestamp' | 'riskScore';

const SEVERITY_OPTIONS: { value: AnomalySeverity | 'all'; label: string }[] = [
  { value: 'all', label: 'All severities' },
  { value: 'critical', label: 'Critical (â‰¥ 0.80)' },
  { value: 'high', label: 'High (0.70â€“0.79)' },
  { value: 'medium', label: 'Medium (0.62â€“0.69)' },
  { value: 'low', label: 'Low (0.55â€“0.61)' },
];

export default function AnomalyDetection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings } = useSettings();
  const state = useAsync(() => api.getAnomalies(), []);

  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState<AnomalySeverity | 'all'>('all');
  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null);
  const table = useTableState<AnomalySortKey>({ sortBy: 'anomalyScore', sortDir: 'desc', pageSize: 10 });

  // Open inspection drawer if linked via ?id=TXN-...
  const urlId = searchParams.get('id');
  useEffect(() => {
    if (!urlId || !state.data) return;
    const match = state.data.anomalies.find((a) => a.transaction.id === urlId);
    if (match) setSelectedTxn(match.transaction);
  }, [urlId, state.data]);

  const handleCloseDrawer = () => {
    setSelectedTxn(null);
    if (searchParams.has('id')) {
      const next = new URLSearchParams(searchParams);
      next.delete('id');
      setSearchParams(next, { replace: true });
    }
  };

  const handleStatusUpdated = useCallback(
    (updated: Transaction) => {
      setSelectedTxn(updated);
      state.setData((prev) =>
        prev
          ? {
              ...prev,
              anomalies: prev.anomalies.map((a) =>
                a.transaction.id === updated.id ? { ...a, transaction: updated } : a,
              ),
            }
          : prev,
      );
    },
    [state],
  );

  const filteredAnomalies = useMemo(() => {
    const rows = state.data?.anomalies ?? [];
    const term = search.trim().toLowerCase();
    const filtered = rows.filter((a) => {
      if (severity !== 'all' && a.severity !== severity) return false;
      if (
        term &&
        !a.transaction.id.toLowerCase().includes(term) &&
        !a.transaction.merchant.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
    const dir = table.sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (table.sortBy) {
        case 'amount':
          return (a.transaction.amount - b.transaction.amount) * dir;
        case 'timestamp':
          return a.transaction.timestamp.localeCompare(b.transaction.timestamp) * dir;
        case 'riskScore':
          return (a.transaction.riskScore - b.transaction.riskScore) * dir;
        default:
          return (a.anomalyScore - b.anomalyScore) * dir;
      }
    });
  }, [state.data, search, severity, table.sortBy, table.sortDir]);

  const pageRows = useMemo(
    () => paginate(filteredAnomalies, table.page, table.pageSize),
    [filteredAnomalies, table.page, table.pageSize],
  );

  const columns: Column<AnomalyRecord>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'Transaction',
        render: (row) => (
          <div>
            <span className="font-mono text-xs font-semibold text-slate-900">{row.transaction.id}</span>
            <p className="text-xs text-slate-500">{row.transaction.merchant}</p>
          </div>
        ),
      },
      {
        key: 'amount',
        header: 'Amount',
        sortKey: 'amount',
        align: 'right',
        render: (row) => <span className="num font-semibold text-slate-900">{formatCurrency(row.transaction.amount)}</span>,
      },
      {
        key: 'anomalyScore',
        header: 'Anomaly Score',
        sortKey: 'anomalyScore',
        render: (row) => (
          <div className="flex items-center gap-2">
            <span className="num font-mono text-xs font-semibold text-slate-900">{row.anomalyScore.toFixed(3)}</span>
            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-orange-500"
                style={{ width: `${Math.min(100, row.anomalyScore * 100)}%` }}
              />
            </div>
          </div>
        ),
      },
      {
        key: 'severity',
        header: 'Severity',
        render: (row) => <RiskBadge level={row.severity} />,
      },
      {
        key: 'deviations',
        header: 'Top Deviating Features',
        hideBelow: 'lg',
        render: (row) => (
          <div className="flex flex-wrap gap-1">
            {row.topDeviations.map((d) => (
              <span
                key={d.feature}
                className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-700"
              >
                {d.feature}: {d.value >= 0 ? `+${d.value.toFixed(1)}` : d.value.toFixed(1)}
              </span>
            ))}
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        hideBelow: 'md',
        render: (row) => <StatusBadge status={row.transaction.status} />,
      },
      {
        key: 'timestamp',
        header: 'Detected',
        sortKey: 'timestamp',
        hideBelow: 'xl',
        render: (row) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(row.detectedAt)}</span>,
      },
      {
        key: 'action',
        header: 'Action',
        align: 'right',
        render: (row) => (
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedTxn(row.transaction);
            }}
          >
            Inspect
          </Button>
        ),
      },
    ],
    [],
  );

  if (state.loading && !state.data) {
    return (
      <div>
        <PageHeader title="Anomaly Detection" description="Unsupervised outlier monitoring powered by Isolation Forest." />
        <PageSkeleton />
      </div>
    );
  }

  if (state.error || !state.data) {
    return (
      <div>
        <PageHeader title="Anomaly Detection" />
        <Card>
          <ErrorState message={state.error ?? 'Failed to load anomaly metrics.'} onRetry={state.reload} />
        </Card>
      </div>
    );
  }

  const { summary, model, distribution } = state.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Anomaly Detection"
        description="Unsupervised Isolation Forest monitoring for novel fraud patterns and high-dimensional outliers."
        badge={<DemoPill label="Demo Telemetry" />}
      />

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard
          title="Total Transactions Analysed"
          value={formatNumber(summary.totalAnalyzed)}
          icon={<Activity className="h-5 w-5" />}
          iconBgClassName="bg-brand-50 text-brand-600"
          caption="last 30 days"
        />
        <KPICard
          title="Detected Anomalies"
          value={formatNumber(summary.detectedAnomalies)}
          icon={<ShieldAlert className="h-5 w-5" />}
          iconBgClassName="bg-red-50 text-red-600"
          change={summary.changeVsPrevious}
          positiveIsGood={false}
          caption="vs previous 30 days"
        />
        <KPICard
          title="Anomaly Rate"
          value={formatPercent(summary.anomalyRate, 2)}
          icon={<AlertTriangle className="h-5 w-5" />}
          iconBgClassName="bg-orange-50 text-orange-600"
          caption={`target contamination ${formatPercent(model.contamination * 100, 2)}`}
        />
        <KPICard
          title="Average Anomaly Score"
          value={summary.averageScore.toFixed(3)}
          icon={<Gauge className="h-5 w-5" />}
          iconBgClassName="bg-slate-100 text-slate-700"
          caption={`cutoff threshold ${model.threshold.toFixed(2)}`}
        />
      </section>

      {/* Distribution Chart + Isolation Forest Info */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <ChartCard
          title="Anomaly Score Distribution"
          subtitle="Histogram of Isolation Forest anomaly scores (0â€“1); scores â‰¥ 0.55 are flagged as anomalous"
          heightClassName="h-72"
          className="xl:col-span-8"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={distribution} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
              <XAxis dataKey="range" tick={{ fontSize: 11, fill: COLORS.axis }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v: number) => formatCompact(v)} tick={{ fontSize: 11, fill: COLORS.axis }} axisLine={false} tickLine={false} />
              <Tooltip
                content={
                  <ChartTooltip
                    labelFormatter={(l) => `Score band ${l}â€“${(Number(l) + 0.05).toFixed(2)}`}
                    valueFormatter={(v) => `${formatNumber(v)} txns`}
                  />
                }
              />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              <ReferenceLine
                x={model.threshold.toFixed(2)}
                stroke={COLORS.fraud}
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{ value: `Cutoff ${model.threshold}`, position: 'top', fill: COLORS.fraud, fontSize: 11 }}
              />
              <Bar dataKey="normal" name="Normal Baseline" stackId="a" fill={COLORS.brand} radius={[3, 3, 0, 0]} />
              <Bar dataKey="anomalous" name="Flagged Anomalies" stackId="a" fill={COLORS.fraud} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Isolation Forest Info Card */}
        <Card className="xl:col-span-4">
          <CardHeader
            title="Isolation Forest Model"
            subtitle="Unsupervised tree-isolation configuration"
            icon={<Trees className="h-4 w-4 text-brand-600" />}
            actions={
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                <Radar className="h-3 w-3" /> Active
              </span>
            }
          />
          <CardBody className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="text-slate-500">Model Version</dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-900">{model.version}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="text-slate-500">Estimators (Trees)</dt>
                <dd className="num mt-0.5 font-semibold text-slate-900">{formatNumber(model.nEstimators)}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="text-slate-500">Max Samples</dt>
                <dd className="num mt-0.5 font-semibold text-slate-900">{model.maxSamples}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="text-slate-500">Contamination</dt>
                <dd className="num mt-0.5 font-semibold text-slate-900">{formatPercent(model.contamination * 100, 2)}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="text-slate-500">Decision Threshold</dt>
                <dd className="num mt-0.5 font-semibold text-slate-900">{model.threshold.toFixed(2)}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="text-slate-500">Features Used</dt>
                <dd className="num mt-0.5 font-semibold text-slate-900">{model.maxFeatures} (V1â€“V28, Amt, Time)</dd>
              </div>
            </dl>
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-500">
              <p>
                Trained on <span className="num font-medium text-slate-700">{formatNumber(model.trainingSamples)}</span> unlabeled records.
              </p>
              <p className="mt-0.5">Last fitted: {formatDateTime(model.lastTrained)}</p>
            </div>
          </CardBody>
        </Card>
      </section>

      {/* Anomaly Transactions Table */}
      <Card>
        <CardHeader
          title="Flagged Anomalous Transactions"
          subtitle="Transactions whose Isolation Forest score crossed the 0.55 anomaly threshold"
        />

        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              table.setPage(1);
            }}
            placeholder="Search anomalous transaction ID or merchantâ€¦"
            className="w-full sm:max-w-xs"
          />
          <div className="flex items-center gap-2">
            <FilterDropdown
              label="Severity"
              value={severity}
              defaultValue="all"
              options={SEVERITY_OPTIONS}
              icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
              onChange={(v) => {
                setSeverity(v);
                table.setPage(1);
              }}
            />
            {(search || severity !== 'all') && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setSeverity('all');
                  table.setPage(1);
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={pageRows}
          rowKey={(r) => r.transaction.id}
          sortBy={table.sortBy}
          sortDir={table.sortDir}
          onSort={(k) => table.toggleSort(k as AnomalySortKey)}
          onRowClick={(r) => setSelectedTxn(r.transaction)}
          selectedKey={selectedTxn?.id}
          density={settings.preferences.density}
          caption="Detected anomaly transactions"
          emptyState={
            <EmptyState
              title="No matching anomalies"
              description="No flagged anomalies matched the selected severity or search term."
            />
          }
        />

        {filteredAnomalies.length > 0 && (
          <Pagination
            page={table.page}
            pageSize={table.pageSize}
            total={filteredAnomalies.length}
            onPageChange={table.setPage}
            onPageSizeChange={table.setPageSize}
          />
        )}
      </Card>

      <TransactionDetailsDrawer
        transaction={selectedTxn}
        onClose={handleCloseDrawer}
        onStatusUpdated={handleStatusUpdated}
      />
    </div>
  );
}

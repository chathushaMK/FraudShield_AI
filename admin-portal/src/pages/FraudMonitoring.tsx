import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Eye, Filter, RotateCcw } from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardHeader } from '@shared/components/common/Card';
import DataTable, { type Column } from '@shared/components/common/DataTable';
import StatusBadge from '@shared/components/common/StatusBadge';
import RiskBadge, { RiskScoreBar } from '@shared/components/common/RiskBadge';
import SearchInput from '@shared/components/common/SearchInput';
import FilterDropdown from '@shared/components/common/FilterDropdown';
import Pagination from '@shared/components/common/Pagination';
import EmptyState from '@shared/components/common/EmptyState';
import { DemoPill, ErrorState } from '@shared/components/common/Feedback';
import { FraudTrendsLineChart, RiskDistributionBarChart } from '@shared/components/charts/OverviewCharts';
import TransactionDetailsDrawer from '@shared/components/transactions/TransactionDetailsDrawer';
import { useAsync } from '@shared/hooks/useAsync';
import { useDebounce } from '@shared/hooks/useDebounce';
import { useTableState } from '@shared/hooks/useTableState';
import { useSettings } from '@shared/context/SettingsContext';
import { useToast } from '@shared/context/ToastContext';
import { api } from '@shared/services';
import type { RiskLevel, Transaction, TransactionSortKey, TransactionStatus } from '@shared/types';
import { exportCsv } from '@shared/utils/csv';
import { formatCurrency, formatDateTime, formatNumber } from '@shared/utils/format';
import { RISK_OPTIONS, STATUS_LABEL, STATUS_OPTIONS } from '@shared/utils/risk';

export default function FraudMonitoring() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings } = useSettings();
  const { toast } = useToast();

  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const debouncedSearch = useDebounce(search, 250);
  const [status, setStatus] = useState<TransactionStatus | 'all'>('all');
  const [riskLevel, setRiskLevel] = useState<RiskLevel | 'all'>('all');
  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null);
  const table = useTableState<TransactionSortKey>({ sortBy: 'riskScore', sortDir: 'desc', pageSize: 10 });

  const summary = useAsync(() => api.getDashboardSummary(), []);
  const txns = useAsync(
    () =>
      api.getTransactions({
        search: debouncedSearch,
        status,
        riskLevel,
        sortBy: table.sortBy,
        sortDir: table.sortDir,
        page: table.page,
        pageSize: table.pageSize,
      }),
    [debouncedSearch, status, riskLevel, table.sortBy, table.sortDir, table.page, table.pageSize],
  );

  const urlQuery = searchParams.get('q');
  const urlId = searchParams.get('id');

  useEffect(() => {
    if (urlQuery !== null && urlQuery !== search) {
      setSearch(urlQuery);
      table.setPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQuery]);

  useEffect(() => {
    if (!urlId) return;
    let active = true;
    api
      .getTransaction(urlId)
      .then((txn) => active && setSelectedTxn(txn))
      .catch(() => active && toast({ title: 'Transaction not found', description: `Could not locate ${urlId}.`, variant: 'warning' }));
    return () => {
      active = false;
    };
  }, [urlId, toast]);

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
      txns.setData((prev) => (prev ? { ...prev, items: prev.items.map((item) => (item.id === updated.id ? updated : item)) } : prev));
    },
    [txns.setData],
  );

  const handleExport = async () => {
    const all = await api.getTransactions({ search: debouncedSearch, status, riskLevel, sortBy: table.sortBy, sortDir: table.sortDir, page: 1, pageSize: 1000 });
    exportCsv(`fraudshield-admin-monitoring-${new Date().toISOString().slice(0, 10)}.csv`, all.items, [
      { header: 'Transaction ID', value: (r) => r.id },
      { header: 'Timestamp', value: (r) => r.timestamp },
      { header: 'Amount (USD)', value: (r) => r.amount.toFixed(2) },
      { header: 'Merchant', value: (r) => r.merchant },
      { header: 'Risk Score', value: (r) => r.riskScore },
      { header: 'Status', value: (r) => STATUS_LABEL[r.status] },
    ]);
    toast({ title: 'Monitoring export complete', description: `Exported ${formatNumber(all.items.length)} monitored transactions.`, variant: 'success' });
  };

  const columns: Column<Transaction>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'Transaction ID',
        sortKey: 'id',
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
        sortKey: 'amount',
        align: 'right',
        render: (r) => <span className="num font-semibold text-slate-900">{formatCurrency(r.amount)}</span>,
      },
      {
        key: 'timestamp',
        header: 'Timestamp',
        sortKey: 'timestamp',
        render: (r) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(r.timestamp)}</span>,
      },
      {
        key: 'riskScore',
        header: 'Risk Score',
        sortKey: 'riskScore',
        render: (r) => (
          <div className="flex items-center gap-2">
            <RiskScoreBar score={r.riskScore} level={r.riskLevel} />
            <span className="hidden xl:inline-flex">
              <RiskBadge level={r.riskLevel} />
            </span>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        sortKey: 'status',
        render: (r) => <StatusBadge status={r.status} />,
      },
      {
        key: 'action',
        header: 'Oversight',
        align: 'right',
        render: (r) => (
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedTxn(r);
            }}
          >
            Inspect
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Fraud Monitoring"
        description="High-level oversight of fraud detection trends, risk score distributions, and flagged transaction activity."
        badge={<DemoPill label="Admin Oversight" />}
        actions={
          <Button variant="secondary" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport}>
            Export CSV
          </Button>
        }
      />

      {summary.data && (
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <FraudTrendsLineChart data={summary.data.fraudTrends} />
          <RiskDistributionBarChart data={summary.data.riskDistribution} />
        </section>
      )}

      <Card>
        <CardHeader
          title="Monitored Transaction Stream"
          subtitle="Sorted by highest risk score by default; click any record for full oversight details"
        />

        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3.5 md:flex-row md:items-center md:justify-between">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              table.setPage(1);
            }}
            placeholder="Search transaction ID or merchantâ€¦"
            className="w-full md:max-w-xs"
          />
          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Status"
              value={status}
              defaultValue="all"
              options={STATUS_OPTIONS}
              icon={<Filter className="h-3.5 w-3.5 text-slate-400" />}
              onChange={(v) => {
                setStatus(v);
                table.setPage(1);
              }}
            />
            <FilterDropdown
              label="Risk"
              value={riskLevel}
              defaultValue="all"
              options={RISK_OPTIONS}
              onChange={(v) => {
                setRiskLevel(v);
                table.setPage(1);
              }}
            />
            {(search || status !== 'all' || riskLevel !== 'all') && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => {
                  setSearch('');
                  setStatus('all');
                  setRiskLevel('all');
                  table.setPage(1);
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        {txns.error ? (
          <ErrorState message={txns.error} onRetry={txns.reload} />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={txns.data?.items ?? []}
              rowKey={(r) => r.id}
              loading={txns.loading}
              sortBy={table.sortBy}
              sortDir={table.sortDir}
              onSort={(k) => table.toggleSort(k as TransactionSortKey)}
              onRowClick={setSelectedTxn}
              selectedKey={selectedTxn?.id}
              density={settings.preferences.density}
              emptyState={<EmptyState title="No monitored transactions found" description="Adjust filters to inspect other transactions." />}
            />
            {txns.data && txns.data.total > 0 && (
              <Pagination
                page={txns.data.page}
                pageSize={txns.data.pageSize}
                total={txns.data.total}
                onPageChange={table.setPage}
                onPageSizeChange={table.setPageSize}
              />
            )}
          </>
        )}
      </Card>

      <TransactionDetailsDrawer
        transaction={selectedTxn}
        onClose={handleCloseDrawer}
        onStatusUpdated={handleStatusUpdated}
        explainBasePath={null}
      />
    </div>
  );
}

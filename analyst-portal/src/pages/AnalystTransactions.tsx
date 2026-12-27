import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Download, Eye, Filter, RotateCcw, SlidersHorizontal } from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card } from '@shared/components/common/Card';
import DataTable, { type Column } from '@shared/components/common/DataTable';
import StatusBadge from '@shared/components/common/StatusBadge';
import RiskBadge, { RiskScoreBar } from '@shared/components/common/RiskBadge';
import SearchInput from '@shared/components/common/SearchInput';
import FilterDropdown from '@shared/components/common/FilterDropdown';
import Pagination from '@shared/components/common/Pagination';
import EmptyState from '@shared/components/common/EmptyState';
import { ErrorState } from '@shared/components/common/Feedback';
import TransactionDetailsDrawer from '@shared/components/transactions/TransactionDetailsDrawer';
import { useAsync } from '@shared/hooks/useAsync';
import { useDebounce } from '@shared/hooks/useDebounce';
import { useTableState } from '@shared/hooks/useTableState';
import { useSettings } from '@shared/context/SettingsContext';
import { useToast } from '@shared/context/ToastContext';
import { api } from '@shared/services';
import type { RiskLevel, Transaction, TransactionSortKey, TransactionStatus } from '@shared/types';
import { exportCsv } from '@shared/utils/csv';
import { formatCurrency, formatDateTime, formatNumber, formatRatio } from '@shared/utils/format';
import { RISK_OPTIONS, STATUS_LABEL, STATUS_OPTIONS } from '@shared/utils/risk';

export default function AnalystTransactions() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings } = useSettings();
  const { toast } = useToast();

  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const debouncedSearch = useDebounce(search, 250);
  const [status, setStatus] = useState<TransactionStatus | 'all'>('all');
  const [riskLevel, setRiskLevel] = useState<RiskLevel | 'all'>('all');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null);
  const [exporting, setExporting] = useState(false);

  const table = useTableState<TransactionSortKey>({
    sortBy: 'timestamp',
    sortDir: 'desc',
    pageSize: settings.preferences.pageSize,
  });

  const urlQuery = searchParams.get('q');
  const urlTxnId = searchParams.get('id');

  useEffect(() => {
    if (urlQuery !== null && urlQuery !== search) {
      setSearch(urlQuery);
      table.setPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQuery]);

  useEffect(() => {
    if (!urlTxnId) return;
    let active = true;
    api
      .getTransaction(urlTxnId)
      .then((txn) => active && setSelectedTxn(txn))
      .catch(() => active && toast({ title: 'Transaction not found', description: `Could not locate ${urlTxnId}.`, variant: 'warning' }));
    return () => {
      active = false;
    };
  }, [urlTxnId, toast]);

  const parsedMin = minAmount.trim() !== '' && !Number.isNaN(Number(minAmount)) ? Number(minAmount) : undefined;
  const parsedMax = maxAmount.trim() !== '' && !Number.isNaN(Number(maxAmount)) ? Number(maxAmount) : undefined;

  const query = useAsync(
    () =>
      api.getTransactions({
        search: debouncedSearch,
        status,
        riskLevel,
        minAmount: parsedMin,
        maxAmount: parsedMax,
        sortBy: table.sortBy,
        sortDir: table.sortDir,
        page: table.page,
        pageSize: table.pageSize,
      }),
    [debouncedSearch, status, riskLevel, parsedMin, parsedMax, table.sortBy, table.sortDir, table.page, table.pageSize],
  );

  const hasFilters =
    Boolean(search.trim()) || status !== 'all' || riskLevel !== 'all' || minAmount.trim() !== '' || maxAmount.trim() !== '';

  const resetFilters = () => {
    setSearch('');
    setStatus('all');
    setRiskLevel('all');
    setMinAmount('');
    setMaxAmount('');
    table.setPage(1);
    if (searchParams.has('q')) {
      const next = new URLSearchParams(searchParams);
      next.delete('q');
      setSearchParams(next, { replace: true });
    }
  };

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
      query.setData((prev) =>
        prev ? { ...prev, items: prev.items.map((item) => (item.id === updated.id ? updated : item)) } : prev,
      );
    },
    [query.setData],
  );

  const handleExport = async () => {
    setExporting(true);
    try {
      const allMatching = await api.getTransactions({
        search: debouncedSearch,
        status,
        riskLevel,
        minAmount: parsedMin,
        maxAmount: parsedMax,
        sortBy: table.sortBy,
        sortDir: table.sortDir,
        page: 1,
        pageSize: 1000,
      });
      exportCsv(`fraudshield-analyst-transactions-${new Date().toISOString().slice(0, 10)}.csv`, allMatching.items, [
        { header: 'Transaction ID', value: (r) => r.id },
        { header: 'Timestamp', value: (r) => r.timestamp },
        { header: 'Amount (USD)', value: (r) => r.amount.toFixed(2) },
        { header: 'Merchant', value: (r) => r.merchant },
        { header: 'Channel', value: (r) => r.channel },
        { header: 'Location', value: (r) => r.location },
        { header: 'Risk Score', value: (r) => r.riskScore },
        { header: 'Prediction', value: (r) => r.prediction.label },
        { header: 'Probability', value: (r) => r.prediction.probability.toFixed(4) },
        { header: 'Status', value: (r) => STATUS_LABEL[r.status] },
      ]);
      toast({
        title: 'Export complete',
        description: `Exported ${formatNumber(allMatching.items.length)} transactions to CSV.`,
        variant: 'success',
      });
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<Transaction>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'Transaction ID',
        sortKey: 'id',
        render: (row) => (
          <div>
            <span className="font-mono text-xs font-semibold text-slate-900">{row.id}</span>
            <p className="text-xs text-slate-500">â€¢â€¢â€¢â€¢ {row.cardLast4} Â· {row.channel}</p>
          </div>
        ),
      },
      {
        key: 'merchant',
        header: 'Merchant & Location',
        hideBelow: 'lg',
        render: (row) => (
          <div>
            <p className="font-medium text-slate-800">{row.merchant}</p>
            <p className="text-xs text-slate-500">{row.location}</p>
          </div>
        ),
      },
      {
        key: 'amount',
        header: 'Amount',
        sortKey: 'amount',
        align: 'right',
        render: (row) => <span className="num font-semibold text-slate-900">{formatCurrency(row.amount)}</span>,
      },
      {
        key: 'timestamp',
        header: 'Timestamp',
        sortKey: 'timestamp',
        render: (row) => <span className="whitespace-nowrap text-xs text-slate-600">{formatDateTime(row.timestamp)}</span>,
      },
      {
        key: 'riskScore',
        header: 'Risk Score',
        sortKey: 'riskScore',
        render: (row) => (
          <div className="flex items-center gap-2">
            <RiskScoreBar score={row.riskScore} level={row.riskLevel} />
            <span className="hidden xl:inline-flex">
              <RiskBadge level={row.riskLevel} />
            </span>
          </div>
        ),
      },
      {
        key: 'prediction',
        header: 'Prediction',
        hideBelow: 'md',
        render: (row) => (
          <div className="text-xs">
            <span className={row.prediction.label === 'fraud' ? 'font-semibold text-red-600' : 'font-medium text-emerald-700'}>
              {row.prediction.label === 'fraud' ? 'Fraud' : 'Legitimate'}
            </span>
            <span className="num block text-slate-500">{formatRatio(row.prediction.probability, 1)}</span>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        sortKey: 'status',
        render: (row) => <StatusBadge status={row.status} />,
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
              setSelectedTxn(row);
            }}
          >
            Investigate
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        description="Investigate individual transactions, inspect V1â€“V28 vectors, mark dispositions, or escalate to Investigation Cases."
        actions={
          <Button variant="secondary" size="sm" loading={exporting} leftIcon={<Download className="h-4 w-4" />} onClick={handleExport}>
            Export CSV
          </Button>
        }
      />

      <Card>
        <div className="border-b border-slate-100 p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-12">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                table.setPage(1);
              }}
              placeholder="Search by transaction ID or merchantâ€¦"
              className="lg:col-span-4"
            />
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
              className="lg:col-span-2"
            />
            <FilterDropdown
              label="Risk"
              value={riskLevel}
              defaultValue="all"
              options={RISK_OPTIONS}
              icon={<SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />}
              onChange={(v) => {
                setRiskLevel(v);
                table.setPage(1);
              }}
              className="lg:col-span-2"
            />
            <div className="flex items-center gap-2 lg:col-span-3">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">$</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={minAmount}
                  onChange={(e) => {
                    setMinAmount(e.target.value);
                    table.setPage(1);
                  }}
                  placeholder="Min"
                  aria-label="Minimum amount"
                  className="input pl-6 text-xs"
                />
              </div>
              <span className="text-xs text-slate-400">to</span>
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">$</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={maxAmount}
                  onChange={(e) => {
                    setMaxAmount(e.target.value);
                    table.setPage(1);
                  }}
                  placeholder="Max"
                  aria-label="Maximum amount"
                  className="input pl-6 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-end lg:col-span-1">
              <Button variant="ghost" size="sm" disabled={!hasFilters} leftIcon={<RotateCcw className="h-3.5 w-3.5" />} onClick={resetFilters}>
                Reset
              </Button>
            </div>
          </div>
        </div>

        {query.error ? (
          <ErrorState message={query.error} onRetry={query.reload} />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={query.data?.items ?? []}
              rowKey={(row) => row.id}
              loading={query.loading}
              sortBy={table.sortBy}
              sortDir={table.sortDir}
              onSort={(key) => table.toggleSort(key as TransactionSortKey)}
              onRowClick={setSelectedTxn}
              selectedKey={selectedTxn?.id}
              density={settings.preferences.density}
              emptyState={
                <EmptyState
                  title="No matching transactions"
                  description="Adjust your search query, risk level, or amount range filters."
                  action={hasFilters && <Button variant="secondary" size="sm" onClick={resetFilters}>Reset filters</Button>}
                />
              }
            />
            {query.data && query.data.total > 0 && (
              <Pagination
                page={query.data.page}
                pageSize={query.data.pageSize}
                total={query.data.total}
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
        explainBasePath="/analyst/explainability"
        onCreateCase={(txn) => navigate(`/analyst/cases?txn=${encodeURIComponent(txn.id)}`)}
      />
    </div>
  );
}

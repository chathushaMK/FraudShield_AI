import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, CheckCircle2, Download, FileSpreadsheet, ShieldAlert, TrendingUp, Wallet } from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import DataTable, { type Column } from '@shared/components/common/DataTable';
import Pagination from '@shared/components/common/Pagination';
import EmptyState from '@shared/components/common/EmptyState';
import ChartCard from '@shared/components/charts/ChartCard';
import ChartTooltip from '@shared/components/charts/ChartTooltip';
import KPICard from '@shared/components/dashboard/KPICard';
import { DemoPill, ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import { useAsync } from '@shared/hooks/useAsync';
import { paginate } from '@shared/hooks/useTableState';
import { useSettings } from '@shared/context/SettingsContext';
import { useToast } from '@shared/context/ToastContext';
import { api } from '@shared/services';
import type { DailyStat } from '@shared/types';
import { exportCsv } from '@shared/utils/csv';
import { formatCompact, formatCompactCurrency, formatCurrency, formatDateKey, formatNumber, formatPercent, toDateKey } from '@shared/utils/format';
import { COLORS } from '@shared/utils/risk';
import { cn } from '@shared/utils/cn';

const daysBefore = (days: number): string => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return toDateKey(d);
};

const TODAY = daysBefore(0);

const PRESET_RANGES = [
  { id: '7d', label: '7D', days: 6 },
  { id: '30d', label: '30D', days: 29 },
  { id: '90d', label: '90D', days: 89 },
  { id: '365d', label: '1Y', days: 364 },
] as const;

export default function Reports() {
  const { settings } = useSettings();
  const { toast } = useToast();
  const [from, setFrom] = useState<string>(() => daysBefore(89));
  const [to, setTo] = useState<string>(TODAY);
  const [activePreset, setActivePreset] = useState<string>('90d');
  const [dailyPage, setDailyPage] = useState(1);
  const [dailyPageSize, setDailyPageSize] = useState(10);

  const report = useAsync(() => api.getReports({ from, to }), [from, to]);

  const applyPreset = (id: string, days: number) => {
    setFrom(daysBefore(days));
    setTo(TODAY);
    setActivePreset(id);
    setDailyPage(1);
  };

  const dailySortedDesc = useMemo(() => [...(report.data?.daily ?? [])].reverse(), [report.data]);
  const dailyRows = useMemo(
    () => paginate(dailySortedDesc, dailyPage, dailyPageSize),
    [dailySortedDesc, dailyPage, dailyPageSize],
  );

  const exportDailyCsv = () => {
    if (!report.data) return;
    exportCsv(`fraudshield-daily-summary-${from}-to-${to}.csv`, report.data.daily, [
      { header: 'Date', value: (r) => r.date },
      { header: 'Total Transactions', value: (r) => r.totalTransactions },
      { header: 'Legitimate', value: (r) => r.legitimate },
      { header: 'Suspicious', value: (r) => r.suspicious },
      { header: 'Under Review', value: (r) => r.underReview },
      { header: 'Fraud Detected', value: (r) => r.fraudDetected },
      { header: 'False Positives', value: (r) => r.falsePositives },
      { header: 'Total Amount (USD)', value: (r) => r.totalAmount.toFixed(2) },
      { header: 'Fraud Amount (USD)', value: (r) => r.fraudAmount.toFixed(2) },
      { header: 'Prevented Loss (USD)', value: (r) => r.preventedAmount.toFixed(2) },
    ]);
    toast({
      title: 'CSV report exported',
      description: `Downloaded daily fraud summary (${report.data.daily.length} days).`,
      variant: 'success',
    });
  };

  const exportWeeklyCsv = () => {
    if (!report.data) return;
    exportCsv(`fraudshield-weekly-stats-${from}-to-${to}.csv`, report.data.weekly, [
      { header: 'Week Starting', value: (r) => r.weekStart },
      { header: 'Total Transactions', value: (r) => r.totalTransactions },
      { header: 'Fraud Detected', value: (r) => r.fraudDetected },
      { header: 'Suspicious', value: (r) => r.suspicious },
      { header: 'False Positives', value: (r) => r.falsePositives },
      { header: 'Fraud Rate (%)', value: (r) => r.fraudRate.toFixed(3) },
      { header: 'Total Volume (USD)', value: (r) => r.totalAmount.toFixed(2) },
      { header: 'Fraud Exposure (USD)', value: (r) => r.fraudAmount.toFixed(2) },
    ]);
    toast({ title: 'Weekly CSV exported', description: `Downloaded ${report.data.weekly.length} weekly records.`, variant: 'success' });
  };

  const exportMonthlyCsv = () => {
    if (!report.data) return;
    exportCsv(`fraudshield-monthly-trends-${from}-to-${to}.csv`, report.data.monthly, [
      { header: 'Month', value: (r) => r.month },
      { header: 'Total Transactions', value: (r) => r.totalTransactions },
      { header: 'Fraud Detected', value: (r) => r.fraudDetected },
      { header: 'Fraud Rate (%)', value: (r) => r.fraudRate.toFixed(3) },
      { header: 'Fraud Amount (USD)', value: (r) => r.fraudAmount.toFixed(2) },
      { header: 'Prevented Loss (USD)', value: (r) => r.preventedAmount.toFixed(2) },
    ]);
    toast({ title: 'Monthly CSV exported', description: `Downloaded ${report.data.monthly.length} monthly records.`, variant: 'success' });
  };

  const exportModelCsv = () => {
    if (!report.data) return;
    exportCsv(`fraudshield-model-summary-${to}.csv`, report.data.modelSummary, [
      { header: 'Model', value: (r) => r.name },
      { header: 'Precision', value: (r) => r.precision.toFixed(4) },
      { header: 'Recall', value: (r) => r.recall.toFixed(4) },
      { header: 'F1-Score', value: (r) => r.f1.toFixed(4) },
      { header: 'ROC-AUC', value: (r) => r.rocAuc.toFixed(4) },
      { header: 'Production Active', value: (r) => (r.isProduction ? 'Yes' : 'No') },
    ]);
    toast({ title: 'Model summary exported', description: 'Downloaded demo classifier metrics CSV.', variant: 'success' });
  };

  const dailyColumns: Column<DailyStat>[] = useMemo(
    () => [
      {
        key: 'date',
        header: 'Date',
        render: (r) => <span className="font-medium text-slate-900">{formatDateKey(r.date, { month: 'short', day: 'numeric', year: 'numeric' })}</span>,
      },
      {
        key: 'total',
        header: 'Transactions',
        align: 'right',
        render: (r) => <span className="num text-slate-800">{formatNumber(r.totalTransactions)}</span>,
      },
      {
        key: 'fraud',
        header: 'Fraud Detected',
        align: 'right',
        render: (r) => <span className="num font-semibold text-red-600">{formatNumber(r.fraudDetected)}</span>,
      },
      {
        key: 'suspicious',
        header: 'Suspicious',
        align: 'right',
        hideBelow: 'sm',
        render: (r) => <span className="num text-amber-700">{formatNumber(r.suspicious)}</span>,
      },
      {
        key: 'fp',
        header: 'False Positives',
        align: 'right',
        hideBelow: 'md',
        render: (r) => <span className="num text-slate-600">{formatNumber(r.falsePositives)}</span>,
      },
      {
        key: 'fraudAmount',
        header: 'Fraud Exposure',
        align: 'right',
        render: (r) => <span className="num font-medium text-slate-900">{formatCurrency(r.fraudAmount)}</span>,
      },
      {
        key: 'prevented',
        header: 'Prevented Loss',
        align: 'right',
        hideBelow: 'lg',
        render: (r) => <span className="num font-semibold text-emerald-700">{formatCurrency(r.preventedAmount)}</span>,
      },
    ],
    [],
  );

  if (report.loading && !report.data) {
    return (
      <div>
        <PageHeader title="Reports & Exports" description="Generate daily, weekly, and monthly fraud compliance reports." />
        <PageSkeleton />
      </div>
    );
  }

  if (report.error || !report.data) {
    return (
      <div>
        <PageHeader title="Reports & Exports" />
        <Card>
          <ErrorState message={report.error ?? 'Failed to load reports.'} onRetry={report.reload} />
        </Card>
      </div>
    );
  }

  const { totals, weekly, monthly, modelSummary } = report.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Exports"
        description="Daily fraud summaries, weekly transaction statistics, monthly fraud trends, and model performance exports."
        badge={<DemoPill label="Demo Data" />}
        actions={
          <Button leftIcon={<Download className="h-4 w-4" />} onClick={exportDailyCsv}>
            Export CSV
          </Button>
        }
      />

      {/* Date Range Filter Bar */}
      <Card>
        <CardBody className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Calendar className="h-4 w-4 text-slate-400" /> Date Range
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={from}
                max={to}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setActivePreset('custom');
                  setDailyPage(1);
                }}
                aria-label="Start date"
                className="input w-auto text-xs"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={to}
                min={from}
                max={TODAY}
                onChange={(e) => {
                  setTo(e.target.value);
                  setActivePreset('custom');
                  setDailyPage(1);
                }}
                aria-label="End date"
                className="input w-auto text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_RANGES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id, p.days)}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                  activePreset === p.id
                    ? 'border-brand-300 bg-brand-50 text-brand-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* Period KPI Summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard
          title="Total Volume"
          value={formatNumber(totals.transactions)}
          icon={<FileSpreadsheet className="h-5 w-5" />}
          iconBgClassName="bg-brand-50 text-brand-600"
          caption={`${report.data.daily.length} days selected`}
        />
        <KPICard
          title="Fraud Detected"
          value={formatNumber(totals.fraudDetected)}
          icon={<ShieldAlert className="h-5 w-5" />}
          iconBgClassName="bg-red-50 text-red-600"
          caption={`${formatNumber(totals.falsePositives)} false positives`}
        />
        <KPICard
          title="Effective Fraud Rate"
          value={formatPercent(totals.fraudRate, 3)}
          icon={<TrendingUp className="h-5 w-5" />}
          iconBgClassName="bg-orange-50 text-orange-600"
          caption="detected fraud / total volume"
        />
        <KPICard
          title="Prevented Fraud Loss"
          value={formatCompactCurrency(totals.preventedAmount)}
          icon={<Wallet className="h-5 w-5" />}
          iconBgClassName="bg-emerald-50 text-emerald-600"
          caption={`of ${formatCompactCurrency(totals.fraudAmount)} exposure`}
        />
      </section>

      {/* Weekly Statistics & Monthly Fraud Trends */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ChartCard
          title="Weekly Transaction Statistics"
          subtitle="Weekly confirmed fraud detections and suspicious alerts"
          heightClassName="h-72"
          actions={
            <Button variant="ghost" size="sm" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={exportWeeklyCsv}>
              CSV
            </Button>
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weekly} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: COLORS.axis }} axisLine={false} tickLine={false} minTickGap={20} />
              <YAxis tickFormatter={(v: number) => formatCompact(v)} tick={{ fontSize: 11, fill: COLORS.axis }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip valueFormatter={(v) => formatNumber(v)} />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              <Bar dataKey="fraudDetected" name="Fraud Detected" fill={COLORS.fraud} radius={[3, 3, 0, 0]} maxBarSize={24} />
              <Bar dataKey="suspicious" name="Suspicious" fill={COLORS.suspicious} radius={[3, 3, 0, 0]} maxBarSize={24} />
              <Bar dataKey="falsePositives" name="False Positives" fill={COLORS.slate} radius={[3, 3, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Monthly Fraud Trends"
          subtitle="Monthly fraud exposure vs prevented loss (USD)"
          heightClassName="h-72"
          actions={
            <Button variant="ghost" size="sm" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={exportMonthlyCsv}>
              CSV
            </Button>
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthly} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
              <defs>
                <linearGradient id="preventedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={COLORS.legit} stopOpacity={0.22} />
                  <stop offset="95%" stopColor={COLORS.legit} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: COLORS.axis }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v: number) => formatCompactCurrency(v)} tick={{ fontSize: 11, fill: COLORS.axis }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip valueFormatter={(v) => formatCurrency(v)} />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              <Area
                type="monotone"
                dataKey="fraudAmount"
                name="Total Fraud Exposure"
                stroke={COLORS.fraud}
                strokeWidth={2}
                fillOpacity={0}
              />
              <Area
                type="monotone"
                dataKey="preventedAmount"
                name="Prevented Loss"
                stroke={COLORS.legit}
                strokeWidth={2}
                fill="url(#preventedGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      {/* Model Performance Summary */}
      <Card>
        <CardHeader
          title="Model Performance Summary (Demo Metrics)"
          subtitle="Evaluation snapshot included in scheduled compliance reports"
          actions={
            <Button variant="secondary" size="sm" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={exportModelCsv}>
              Export Model CSV
            </Button>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-2.5">Model</th>
                <th className="px-5 py-2.5 text-right">Precision</th>
                <th className="px-5 py-2.5 text-right">Recall</th>
                <th className="px-5 py-2.5 text-right">F1-Score</th>
                <th className="px-5 py-2.5 text-right">ROC-AUC</th>
                <th className="px-5 py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {modelSummary.map((m) => (
                <tr key={m.name} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">{m.name}</td>
                  <td className="num px-5 py-3 text-right text-slate-700">{formatPercent(m.precision * 100, 1)}</td>
                  <td className="num px-5 py-3 text-right text-slate-700">{formatPercent(m.recall * 100, 1)}</td>
                  <td className="num px-5 py-3 text-right font-semibold text-slate-900">{formatPercent(m.f1 * 100, 1)}</td>
                  <td className="num px-5 py-3 text-right text-slate-700">{formatPercent(m.rocAuc * 100, 1)}</td>
                  <td className="px-5 py-3 text-right">
                    {m.isProduction ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                        <CheckCircle2 className="h-3 w-3" /> Active
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">Standby</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Daily Fraud Summary Table */}
      <Card>
        <CardHeader
          title="Daily Fraud Summary"
          subtitle={`Daily breakdown from ${formatDateKey(from, { month: 'short', day: 'numeric', year: 'numeric' })} to ${formatDateKey(to, { month: 'short', day: 'numeric', year: 'numeric' })}`}
          actions={
            <Button variant="secondary" size="sm" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={exportDailyCsv}>
              Export Daily CSV
            </Button>
          }
        />
        <DataTable
          columns={dailyColumns}
          data={dailyRows}
          rowKey={(r) => r.date}
          density={settings.preferences.density}
          caption="Daily fraud summary report"
          emptyState={
            <EmptyState
              title="No report data in selected range"
              description="Try expanding the date range or selecting one of the preset windows above."
            />
          }
        />
        {dailySortedDesc.length > 0 && (
          <Pagination
            page={dailyPage}
            pageSize={dailyPageSize}
            total={dailySortedDesc.length}
            onPageChange={setDailyPage}
            onPageSizeChange={(size) => {
              setDailyPageSize(size);
              setDailyPage(1);
            }}
          />
        )}
      </Card>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, BrainCircuit, Eye, GitCommitHorizontal, Sparkles } from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import ChartCard from '@shared/components/charts/ChartCard';
import ChartTooltip from '@shared/components/charts/ChartTooltip';
import StatusBadge from '@shared/components/common/StatusBadge';
import RiskBadge from '@shared/components/common/RiskBadge';
import { DemoNotice, DemoPill, ErrorState } from '@shared/components/common/Feedback';
import LoadingState from '@shared/components/common/LoadingState';
import TransactionDetailsDrawer from '@shared/components/transactions/TransactionDetailsDrawer';
import { useAsync } from '@shared/hooks/useAsync';
import { api } from '@shared/services';
import type { Transaction } from '@shared/types';
import { formatCurrency, formatDateTime, formatRatio } from '@shared/utils/format';
import { describeContribution } from '@shared/utils/simulation';
import { COLORS } from '@shared/utils/risk';
import { cn } from '@shared/utils/cn';

export default function Explainability() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('id') ?? '');
  const [topN, setTopN] = useState<10 | 15 | 30>(10);
  const [drawerTxn, setDrawerTxn] = useState<Transaction | null>(null);

  const txnsState = useAsync(() => api.getTransactions({ page: 1, pageSize: 60, sortBy: 'riskScore', sortDir: 'desc' }), []);

  // Select default transaction (high-risk) once loaded if no URL param
  useEffect(() => {
    const items = txnsState.data?.items;
    if (!items || items.length === 0) return;
    if (!selectedId) {
      const preferred = items.find((t) => t.status === 'fraudulent') ?? items[0];
      setSelectedId(preferred.id);
    }
  }, [txnsState.data, selectedId]);

  const urlId = searchParams.get('id');
  useEffect(() => {
    if (urlId && urlId !== selectedId) setSelectedId(urlId);
  }, [urlId, selectedId]);

  const selectedTxnQuery = useAsync(
    async () => {
      if (!selectedId) return null;
      return api.getTransaction(selectedId);
    },
    [selectedId],
  );

  const explanationQuery = useAsync(
    async () => {
      if (!selectedId) return null;
      return api.getExplanation(selectedId);
    },
    [selectedId],
  );

  const handleSelectTransaction = (id: string) => {
    setSelectedId(id);
    const next = new URLSearchParams(searchParams);
    next.set('id', id);
    setSearchParams(next, { replace: true });
  };

  const quickPicks = useMemo(() => {
    const items = txnsState.data?.items ?? [];
    const fraud = items.find((t) => t.status === 'fraudulent');
    const suspicious = items.find((t) => t.status === 'suspicious');
    const legit = items.find((t) => t.status === 'legitimate');
    return [
      fraud && { label: 'Fraud Example', txn: fraud },
      suspicious && { label: 'Suspicious Example', txn: suspicious },
      legit && { label: 'Legitimate Example', txn: legit },
    ].filter((x): x is { label: string; txn: Transaction } => Boolean(x));
  }, [txnsState.data]);

  const chartData = useMemo(() => {
    if (!explanationQuery.data) return [];
    return [...explanationQuery.data.contributions]
      .sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap))
      .slice(0, topN)
      .map((c) => ({
        feature: c.feature,
        label: `${c.feature} (${c.feature === 'Amount' ? `$${c.value.toFixed(0)}` : c.value.toFixed(2)})`,
        shap: c.shap,
        value: c.value,
      }));
  }, [explanationQuery.data, topN]);

  const positiveDrivers = useMemo(
    () =>
      (explanationQuery.data?.contributions ?? [])
        .filter((c) => c.shap > 0)
        .sort((a, b) => b.shap - a.shap)
        .slice(0, 5),
    [explanationQuery.data],
  );

  const negativeDrivers = useMemo(
    () =>
      (explanationQuery.data?.contributions ?? [])
        .filter((c) => c.shap < 0)
        .sort((a, b) => a.shap - b.shap)
        .slice(0, 5),
    [explanationQuery.data],
  );

  const waterfallPreview = useMemo(() => {
    if (!explanationQuery.data) return [];
    const sorted = [...explanationQuery.data.contributions].sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap));
    const top = sorted.slice(0, 6);
    const restSum = sorted.slice(6).reduce((s, c) => s + c.shap, 0);
    let running = explanationQuery.data.baseValue;
    const steps = top.map((c) => {
      const from = running;
      running += c.shap;
      return { feature: c.feature, shap: c.shap, from, to: running };
    });
    if (sorted.length > 6) {
      steps.push({
        feature: `${sorted.length - 6} other features`,
        shap: Number(restSum.toFixed(4)),
        from: running,
        to: explanationQuery.data.outputValue,
      });
    }
    return steps;
  }, [explanationQuery.data]);

  const txn = selectedTxnQuery.data;
  const explanation = explanationQuery.data;

  const selectableTransactions = useMemo(() => {
    const items = txnsState.data?.items ?? [];
    if (txn && !items.some((item) => item.id === txn.id)) return [txn, ...items];
    return items;
  }, [txnsState.data, txn]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Explainable AI (SHAP)"
        description="Inspect feature-level attributions explaining why a transaction was scored as fraudulent or legitimate."
        badge={<DemoPill label="Illustrative SHAP" />}
      />

      <DemoNotice title="Illustrative feature attributions">
        The SHAP values and feature explanations below are illustrative demo approximations derived from our frontend heuristic. Exact TreeSHAP /
        LinearSHAP attributions and waterfall vectors will be served by{' '}
        <code className="rounded bg-amber-100/80 px-1 py-0.5 font-mono text-xs">GET /api/v1/explainability/{'{transaction_id}'}</code> once the
        FastAPI backend is connected.
      </DemoNotice>

      {/* Transaction Selector */}
      <Card>
        <CardBody className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex-1 space-y-1.5">
            <label htmlFor="shap-txn-select" className="label">
              Select Transaction to Explain
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                id="shap-txn-select"
                value={selectedId}
                onChange={(e) => handleSelectTransaction(e.target.value)}
                className="input max-w-md font-mono text-xs"
                disabled={txnsState.loading && !txnsState.data}
              >
                {selectableTransactions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id} Â· {formatCurrency(item.amount)} Â· Risk {item.riskScore} ({item.status.replace('_', ' ')})
                  </option>
                ))}
              </select>
              {txn && (
                <Button variant="secondary" size="sm" leftIcon={<Eye className="h-3.5 w-3.5" />} onClick={() => setDrawerTxn(txn)}>
                  Inspect Full Record
                </Button>
              )}
            </div>
          </div>

          {quickPicks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Quick pick:</span>
              {quickPicks.map(({ label, txn: pick }) => (
                <button
                  key={pick.id}
                  type="button"
                  onClick={() => handleSelectTransaction(pick.id)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                    selectedId === pick.id
                      ? 'border-brand-300 bg-brand-50 text-brand-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {explanationQuery.error ? (
        <Card>
          <ErrorState message={explanationQuery.error} onRetry={explanationQuery.reload} />
        </Card>
      ) : explanationQuery.loading && !explanation ? (
        <Card>
          <LoadingState label="Computing illustrative SHAP attributionsâ€¦" />
        </Card>
      ) : (
        explanation && (
          <>
            {/* Prediction & Log-Odds Summary Strip */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-4">
                <p className="text-xs font-medium text-slate-500">Selected Transaction</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="font-mono text-base font-semibold text-slate-900">{explanation.transactionId}</span>
                  {txn && <StatusBadge status={txn.status} />}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {txn ? `${formatCurrency(txn.amount)} Â· ${txn.merchant}` : 'â€”'}
                </p>
              </Card>

              <Card className="p-4">
                <p className="text-xs font-medium text-slate-500">Prediction Probability</p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="num text-2xl font-bold text-slate-900">{formatRatio(explanation.probability, 2)}</span>
                  {txn && <RiskBadge level={txn.riskLevel} />}
                </div>
                <p className="mt-1 text-xs text-slate-500">Model: {explanation.model}</p>
              </Card>

              <Card className="p-4">
                <p className="text-xs font-medium text-slate-500">Base Value E[f(X)]</p>
                <p className="num mt-1.5 font-mono text-2xl font-bold text-slate-900">{explanation.baseValue.toFixed(3)}</p>
                <p className="mt-1 text-xs text-slate-500">Expected log-odds over background set</p>
              </Card>

              <Card className="p-4">
                <p className="text-xs font-medium text-slate-500">Final Output f(X)</p>
                <p
                  className={cn(
                    'num mt-1.5 font-mono text-2xl font-bold',
                    explanation.outputValue >= 0 ? 'text-red-600' : 'text-emerald-700',
                  )}
                >
                  {explanation.outputValue >= 0 ? `+${explanation.outputValue.toFixed(3)}` : explanation.outputValue.toFixed(3)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {txn ? formatDateTime(txn.timestamp) : 'Log-odds after all feature effects'}
                </p>
              </Card>
            </section>

            {/* Horizontal SHAP Bar Chart + Feature Impact Explanation */}
            <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <ChartCard
                title="SHAP Feature Importance (Positive & Negative Contributions)"
                subtitle="Red bars push risk toward Fraud (+log-odds); blue bars push risk toward Legitimate (âˆ’log-odds)"
                heightClassName={topN === 30 ? 'h-[640px]' : topN === 15 ? 'h-[420px]' : 'h-[340px]'}
                className="xl:col-span-7"
                actions={
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                    {([10, 15, 30] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setTopN(n)}
                        className={cn(
                          'rounded-md px-2.5 py-1 font-medium transition-colors',
                          topN === n ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
                        )}
                      >
                        Top {n}
                      </button>
                    ))}
                  </div>
                }
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-red-600" /> Increases fraud risk (+SHAP)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-brand-600" /> Decreases fraud risk (âˆ’SHAP)
                      </span>
                    </div>
                    <DemoPill label="Illustrative" />
                  </div>
                }
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 20, left: 24, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: COLORS.axis }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1))}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={118}
                      tick={{ fontSize: 11, fill: '#334155', fontFamily: 'JetBrains Mono, monospace' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={
                        <ChartTooltip
                          valueFormatter={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(4)} log-odds`}
                        />
                      }
                    />
                    <ReferenceLine x={0} stroke="#475569" strokeWidth={1.25} />
                    <Bar dataKey="shap" name="SHAP Impact" radius={[3, 3, 3, 3]} maxBarSize={20}>
                      {chartData.map((entry) => (
                        <Cell key={entry.feature} fill={entry.shap >= 0 ? COLORS.fraud : COLORS.brand} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* Feature Impact Explanation */}
              <Card className="flex flex-col xl:col-span-5">
                <CardHeader
                  title="Feature Impact Explanation"
                  subtitle="Plain-language interpretation of the strongest additive contributors"
                  icon={<BrainCircuit className="h-4 w-4 text-brand-600" />}
                />
                <CardBody className="flex-1 space-y-5">
                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-red-700">
                      <ArrowUpRight className="h-4 w-4" /> Top Risk-Increasing Factors
                    </h4>
                    {positiveDrivers.length === 0 ? (
                      <p className="text-xs text-slate-500">No features materially increased fraud risk.</p>
                    ) : (
                      <ul className="space-y-2">
                        {positiveDrivers.map((c) => (
                          <li key={c.feature} className="rounded-lg border border-red-100 bg-red-50/40 px-3 py-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-slate-900">{c.feature}</span>
                              <span className="num font-mono font-semibold text-red-700">+{c.shap.toFixed(3)}</span>
                            </div>
                            <p className="mt-0.5 text-slate-600">{describeContribution(c)}.</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-700">
                      <ArrowDownRight className="h-4 w-4" /> Top Risk-Reducing Factors
                    </h4>
                    {negativeDrivers.length === 0 ? (
                      <p className="text-xs text-slate-500">No features materially reduced fraud risk.</p>
                    ) : (
                      <ul className="space-y-2">
                        {negativeDrivers.map((c) => (
                          <li key={c.feature} className="rounded-lg border border-brand-100 bg-brand-50/40 px-3 py-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-slate-900">{c.feature}</span>
                              <span className="num font-mono font-semibold text-brand-700">{c.shap.toFixed(3)}</span>
                            </div>
                            <p className="mt-0.5 text-slate-600">{describeContribution(c)}.</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </CardBody>
              </Card>
            </section>

            {/* SHAP Waterfall Plot Placeholder */}
            <Card>
              <CardHeader
                title="SHAP Waterfall Plot"
                subtitle="Step-by-step additive cascade from base value E[f(X)] to final prediction f(X)"
                icon={<GitCommitHorizontal className="h-4 w-4 text-brand-600" />}
                actions={<DemoPill label="Backend Plot Placeholder" />}
              />
              <CardBody>
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5">
                  <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <Sparkles className="h-4 w-4 text-brand-600" />
                      Waterfall Visualization Slot (Illustrative Preview)
                    </div>
                    <span className="font-mono text-xs text-slate-500">
                      E[f(X)] = {explanation.baseValue.toFixed(2)} â†’ f(X) = {explanation.outputValue.toFixed(2)} (
                      {formatRatio(explanation.probability, 1)})
                    </span>
                  </div>

                  {/* Structured illustrative step bars */}
                  <div className="space-y-2">
                    {waterfallPreview.map((step) => {
                      const pos = step.shap >= 0;
                      const widthPct = Math.min(100, Math.max(6, Math.abs(step.shap) * 14));
                      return (
                        <div key={step.feature} className="grid grid-cols-[130px_1fr_95px] items-center gap-3 text-xs">
                          <span className="truncate font-mono text-slate-700">{step.feature}</span>
                          <div className="h-5 overflow-hidden rounded bg-white ring-1 ring-slate-200/80">
                            <div
                              className={cn(
                                'flex h-full items-center px-2 font-mono text-[11px] font-medium text-white',
                                pos ? 'bg-red-500' : 'bg-brand-600',
                              )}
                              style={{ width: `${widthPct}%` }}
                            >
                              {pos ? `+${step.shap.toFixed(2)}` : step.shap.toFixed(2)}
                            </div>
                          </div>
                          <span className="num text-right font-mono text-slate-600">â†’ {step.to.toFixed(2)}</span>
                        </div>
                      );
                    })}
                  </div>

                  <p className="mt-4 text-xs text-slate-500">
                    Placeholder container ready to render backend-generated SHAP waterfall charts (SVG / JSON waterfall bins) once FastAPI SHAP
                    integration is enabled.
                  </p>
                </div>
              </CardBody>
            </Card>
          </>
        )
      )}

      <TransactionDetailsDrawer
        transaction={drawerTxn}
        onClose={() => setDrawerTxn(null)}
        onStatusUpdated={(updated) => {
          setDrawerTxn(updated);
          selectedTxnQuery.setData(() => updated);
        }}
      />
    </div>
  );
}

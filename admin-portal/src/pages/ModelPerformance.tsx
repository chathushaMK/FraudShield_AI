import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Clock, Cpu, Gauge, Layers, Sparkles } from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import DataTable, { type Column } from '@shared/components/common/DataTable';
import ChartCard from '@shared/components/charts/ChartCard';
import ChartTooltip from '@shared/components/charts/ChartTooltip';
import { DemoNotice, DemoPill, ErrorState } from '@shared/components/common/Feedback';
import { PageSkeleton } from '@shared/components/common/LoadingState';
import { useAsync } from '@shared/hooks/useAsync';
import { useSettings } from '@shared/context/SettingsContext';
import { useToast } from '@shared/context/ToastContext';
import { api, getErrorMessage } from '@shared/services';
import type { ClassifierName, ExperimentStatus, ModelPerformance as ModelPerf, TrainingExperiment } from '@shared/types';
import { formatDateTime, formatNumber, formatPercent } from '@shared/utils/format';
import { COLORS } from '@shared/utils/risk';
import { cn } from '@shared/utils/cn';

const MODEL_COLORS: Record<ClassifierName, string> = {
  'Logistic Regression': '#64748b',
  'Random Forest': '#3b76f6',
  XGBoost: '#1e39af',
};

const EXP_BADGE: Record<ExperimentStatus, string> = {
  deployed: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  candidate: 'bg-brand-50 text-brand-700 ring-brand-600/20',
  archived: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  failed: 'bg-red-50 text-red-700 ring-red-600/20',
};

export default function ModelPerformance() {
  const { settings, updateSection } = useSettings();
  const { toast } = useToast();
  const state = useAsync(() => api.getModelPerformance(), []);
  const [selectedName, setSelectedName] = useState<ClassifierName>('XGBoost');
  const [promoting, setPromoting] = useState<ClassifierName | null>(null);

  const handlePromote = async (model: ClassifierName) => {
    setPromoting(model);
    try {
      const updated = await api.setProductionModel(model);
      state.setData(() => updated);
      updateSection('model', { ...settings.model, activeModel: model });
      toast({
        title: 'Active model updated',
        description: `${model} is now selected as the active production classifier (demo state).`,
        variant: 'success',
      });
    } catch (err) {
      toast({ title: 'Could not switch model', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setPromoting(null);
    }
  };

  const selectedModel: ModelPerf | undefined = useMemo(() => {
    if (!state.data) return undefined;
    return state.data.models.find((m) => m.name === selectedName) ?? state.data.models[0];
  }, [state.data, selectedName]);

  const comparisonData = useMemo(() => {
    if (!state.data) return [];
    const metricDefs: { key: keyof ModelPerf['metrics']; label: string }[] = [
      { key: 'precision', label: 'Precision' },
      { key: 'recall', label: 'Recall' },
      { key: 'f1', label: 'F1-Score' },
      { key: 'rocAuc', label: 'ROC-AUC' },
      { key: 'prAuc', label: 'PR-AUC' },
    ];
    return metricDefs.map(({ key, label }) => {
      const row: Record<string, string | number> = { metric: label };
      state.data?.models.forEach((m) => {
        row[m.name] = Number((m.metrics[key] * 100).toFixed(1));
      });
      return row;
    });
  }, [state.data]);

  const experimentColumns: Column<TrainingExperiment>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'Run ID',
        render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.id}</span>,
      },
      {
        key: 'model',
        header: 'Model',
        render: (r) => <span className="font-medium text-slate-800">{r.model}</span>,
      },
      {
        key: 'dataset',
        header: 'Dataset & Sampling',
        hideBelow: 'md',
        render: (r) => (
          <div className="text-xs">
            <span className="font-mono text-slate-700">{r.datasetVersion}</span>
            <p className="text-slate-500">{r.sampling}</p>
          </div>
        ),
      },
      {
        key: 'f1',
        header: 'F1',
        align: 'right',
        render: (r) => <span className="num font-semibold text-slate-900">{r.f1 !== null ? r.f1.toFixed(3) : 'â€”'}</span>,
      },
      {
        key: 'rocAuc',
        header: 'ROC-AUC',
        align: 'right',
        hideBelow: 'sm',
        render: (r) => <span className="num text-slate-700">{r.rocAuc !== null ? r.rocAuc.toFixed(3) : 'â€”'}</span>,
      },
      {
        key: 'prAuc',
        header: 'PR-AUC',
        align: 'right',
        hideBelow: 'lg',
        render: (r) => <span className="num text-slate-700">{r.prAuc !== null ? r.prAuc.toFixed(3) : 'â€”'}</span>,
      },
      {
        key: 'startedAt',
        header: 'Started',
        hideBelow: 'xl',
        render: (r) => (
          <span className="text-xs text-slate-500">
            {formatDateTime(r.startedAt)} ({r.durationMin}m)
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (r) => (
          <span
            className={cn(
              'inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset',
              EXP_BADGE[r.status],
            )}
          >
            {r.status}
          </span>
        ),
      },
      {
        key: 'notes',
        header: 'Notes',
        hideBelow: 'lg',
        render: (r) => <span className="text-xs text-slate-600">{r.notes}</span>,
      },
    ],
    [],
  );

  if (state.loading && !state.data) {
    return (
      <div>
        <PageHeader title="Model Performance" description="Compare evaluation metrics across candidate fraud classifiers." />
        <PageSkeleton />
      </div>
    );
  }

  if (state.error || !state.data || !selectedModel) {
    return (
      <div>
        <PageHeader title="Model Performance" />
        <Card>
          <ErrorState message={state.error ?? 'Failed to load model metrics.'} onRetry={state.reload} />
        </Card>
      </div>
    );
  }

  const { models, productionModel, experiments, evaluationSet } = state.data;
  const cm = selectedModel.confusionMatrix;
  const totalSamples = cm.tn + cm.fp + cm.fn + cm.tp;
  const fpr = cm.fp / (cm.fp + cm.tn);
  const specificity = cm.tn / (cm.tn + cm.fp);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Model Performance"
        description="Side-by-side comparison of Precision, Recall, F1-Score, ROC-AUC, and PR-AUC across fraud classifiers."
        badge={<DemoPill label="Demo Metrics" />}
      />

      <DemoNotice title="Illustrative demo metrics">
        All evaluation scores, confusion matrices, and experiment runs shown below are illustrative demo metrics modeled on a stratified holdout set (
        <span className="num font-medium">{formatNumber(evaluationSet.samples)}</span> samples,{' '}
        <span className="num font-medium">{evaluationSet.fraudCases}</span> fraud cases). Real training artifacts will populate from{' '}
        <code className="rounded bg-amber-100/80 px-1 py-0.5 font-mono text-xs">GET /api/v1/models/performance</code>.
      </DemoNotice>

      {/* Three Model Cards */}
      <section aria-label="Classifier comparison cards" className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {models.map((model) => {
          const isProduction = model.name === productionModel;
          const isSelected = model.name === selectedModel.name;
          return (
            <div
              key={model.name}
              onClick={() => setSelectedName(model.name)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedName(model.name);
                }
              }}
              className={cn(
                'card flex cursor-pointer flex-col justify-between p-5 text-left transition-all',
                isSelected ? 'border-brand-500 ring-2 ring-brand-500/20' : 'hover:border-slate-300',
              )}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900">{model.name}</h3>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-slate-500">{model.version}</p>
                  </div>
                  {isProduction ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Active
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                      Candidate
                    </span>
                  )}
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{model.description}</p>

                {/* Metrics Grid */}
                <dl className="mt-4 grid grid-cols-5 gap-1.5 rounded-xl bg-slate-50 p-3 text-center">
                  {(
                    [
                      ['Precision', model.metrics.precision],
                      ['Recall', model.metrics.recall],
                      ['F1', model.metrics.f1],
                      ['ROC-AUC', model.metrics.rocAuc],
                      ['PR-AUC', model.metrics.prAuc],
                    ] as const
                  ).map(([label, val]) => (
                    <div key={label}>
                      <dt className="text-[10px] font-medium uppercase text-slate-500">{label}</dt>
                      <dd className="num mt-0.5 text-xs font-bold text-slate-900">{formatPercent(val * 100, 1)}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Gauge className="h-3.5 w-3.5 text-slate-400" />
                    <span className="num">{model.inferenceMs} ms</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span className="num">{model.trainingTimeSec}s</span>
                  </span>
                </div>
                <Button
                  size="sm"
                  variant={isProduction ? 'secondary' : 'primary'}
                  disabled={isProduction}
                  loading={promoting === model.name}
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePromote(model.name);
                  }}
                >
                  {isProduction ? 'In Production' : 'Select Model'}
                </Button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Comparison Bar Chart + Confusion Matrix */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <ChartCard
          title="Model Metrics Comparison (Demo)"
          subtitle="Evaluation metrics scaled to 0â€“100% across all three models"
          heightClassName="h-80"
          className="xl:col-span-7"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
              <XAxis dataKey="metric" tick={{ fontSize: 12, fill: COLORS.axis }} axisLine={false} tickLine={false} />
              <YAxis
                domain={[50, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 11, fill: COLORS.axis }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<ChartTooltip valueFormatter={(v) => `${v.toFixed(1)}%`} />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
              {models.map((m) => (
                <Bar key={m.name} dataKey={m.name} fill={MODEL_COLORS[m.name]} radius={[4, 4, 0, 0]} maxBarSize={26} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Confusion Matrix */}
        <Card className="flex flex-col xl:col-span-5">
          <CardHeader
            title={`Confusion Matrix Â· ${selectedModel.name}`}
            subtitle={`Evaluated on ${formatNumber(totalSamples)} holdout transactions (demo)`}
            actions={
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {models.map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => setSelectedName(m.name)}
                    className={cn(
                      'rounded-md px-2 py-1 font-medium transition-colors',
                      selectedModel.name === m.name ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
                    )}
                  >
                    {m.name === 'Logistic Regression' ? 'LR' : m.name === 'Random Forest' ? 'RF' : 'XGB'}
                  </button>
                ))}
              </div>
            }
          />
          <CardBody className="flex flex-1 flex-col justify-between gap-4">
            <div>
              <div className="mb-2 grid grid-cols-[90px_1fr_1fr] gap-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span />
                <span>Predicted Legit</span>
                <span>Predicted Fraud</span>
              </div>

              <div className="space-y-2">
                {/* Actual Legitimate Row */}
                <div className="grid grid-cols-[90px_1fr_1fr] items-center gap-2">
                  <span className="text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500 pr-1">
                    Actual Legit
                  </span>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-center">
                    <p className="text-[11px] font-semibold text-emerald-700">True Negative (TN)</p>
                    <p className="num mt-1 text-xl font-bold text-emerald-900">{formatNumber(cm.tn)}</p>
                    <p className="num text-[11px] text-emerald-700">{formatPercent(specificity * 100, 3)} spec.</p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-center">
                    <p className="text-[11px] font-semibold text-amber-700">False Positive (FP)</p>
                    <p className="num mt-1 text-xl font-bold text-amber-900">{formatNumber(cm.fp)}</p>
                    <p className="num text-[11px] text-amber-700">{formatPercent(fpr * 100, 3)} FPR</p>
                  </div>
                </div>

                {/* Actual Fraud Row */}
                <div className="grid grid-cols-[90px_1fr_1fr] items-center gap-2">
                  <span className="text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500 pr-1">
                    Actual Fraud
                  </span>
                  <div className="rounded-xl border border-red-200 bg-red-50/80 p-3.5 text-center">
                    <p className="text-[11px] font-semibold text-red-700">False Negative (FN)</p>
                    <p className="num mt-1 text-xl font-bold text-red-900">{formatNumber(cm.fn)}</p>
                    <p className="num text-[11px] text-red-700">Missed fraud</p>
                  </div>
                  <div className="rounded-xl border border-brand-200 bg-brand-50/80 p-3.5 text-center">
                    <p className="text-[11px] font-semibold text-brand-700">True Positive (TP)</p>
                    <p className="num mt-1 text-xl font-bold text-brand-900">{formatNumber(cm.tp)}</p>
                    <p className="num text-[11px] text-brand-700">
                      {formatPercent(selectedModel.metrics.recall * 100, 1)} recall
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Hyperparameters snapshot */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Cpu className="h-3.5 w-3.5" /> Key Hyperparameters
              </p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(selectedModel.hyperparameters).map(([k, v]) => (
                  <span key={k} className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700">
                    {k}={String(v)}
                  </span>
                ))}
              </div>
            </div>
          </CardBody>
        </Card>
      </section>

      {/* Training Experiment History */}
      <Card>
        <CardHeader
          title="Training Experiment History"
          subtitle="Recent offline evaluation runs logged in the model registry (demo history)"
          icon={<Layers className="h-4 w-4 text-brand-600" />}
          actions={
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-brand-500" />
              Active: <strong className="text-slate-800">{productionModel}</strong>
            </span>
          }
        />
        <DataTable
          columns={experimentColumns}
          data={experiments}
          rowKey={(r) => r.id}
          density={settings.preferences.density}
          caption="Training experiment history"
        />
      </Card>
    </div>
  );
}

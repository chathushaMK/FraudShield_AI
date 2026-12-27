import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertOctagon,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  RotateCcw,
  ScanSearch,
  Sparkles,
  Zap,
} from 'lucide-react';
import PageHeader from '@shared/components/common/PageHeader';
import Button from '@shared/components/common/Button';
import { Card, CardBody, CardHeader } from '@shared/components/common/Card';
import RiskBadge from '@shared/components/common/RiskBadge';
import { DemoNotice, DemoPill } from '@shared/components/common/Feedback';
import EmptyState from '@shared/components/common/EmptyState';
import { useSettings } from '@shared/context/SettingsContext';
import { useToast } from '@shared/context/ToastContext';
import { api, getErrorMessage } from '@shared/services';
import type { ClassifierName, FraudPredictionResponse } from '@shared/types';
import { describeContribution, FEATURE_NAMES } from '@shared/utils/simulation';
import { formatCurrency, formatRatio, formatSeconds, formatTime } from '@shared/utils/format';
import { getRiskLevel } from '@shared/utils/risk';
import { cn } from '@shared/utils/cn';

const MODELS: ClassifierName[] = ['XGBoost', 'Random Forest', 'Logistic Regression'];

const finiteNum = (min: number, max: number, label: string) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z
      .number({ required_error: `${label} is required`, invalid_type_error: `${label} must be a number` })
      .finite(`${label} must be a valid number`)
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} must be at most ${max}`),
  );

const schema = z.object({
  amount: finiteNum(0, 1_000_000, 'Amount'),
  time: finiteNum(0, 1_000_000, 'Time'),
  model: z.enum(['Logistic Regression', 'Random Forest', 'XGBoost']),
  features: z.array(finiteNum(-50, 50, 'Feature')).length(28),
});

type FormValues = z.infer<typeof schema>;

interface Preset {
  id: string;
  label: string;
  tone: 'emerald' | 'amber' | 'red';
  amount: number;
  time: number;
  features: number[];
}

const PRESETS: Preset[] = [
  {
    id: 'legit',
    label: 'Legitimate Sample',
    tone: 'emerald',
    amount: 42.8,
    time: 54_120,
    features: [
      1.19, 0.26, 0.17, 0.45, 0.06, -0.08, -0.08, 0.09, -0.26, -0.17, 1.61, 1.07, 0.49, 0.14,
      0.64, 0.46, -0.11, -0.18, -0.15, -0.07, -0.23, -0.64, 0.1, -0.34, 0.17, 0.13, -0.01, 0.01,
    ],
  },
  {
    id: 'suspicious',
    label: 'Suspicious Sample',
    tone: 'amber',
    amount: 749.0,
    time: 12_450,
    features: [
      -1.24, 0.91, -1.62, 1.85, -0.42, -0.71, -1.18, 0.42, -1.04, -1.89, 1.48, -2.14, 0.31, -2.41,
      -0.19, -1.12, -1.55, -0.64, 0.52, 0.31, 0.49, 0.12, -0.18, -0.09, 0.21, 0.18, 0.33, 0.14,
    ],
  },
  {
    id: 'fraud',
    label: 'High-Risk Fraud Sample',
    tone: 'red',
    amount: 1845.5,
    time: 8_910,
    features: [
      -3.04, 2.71, -4.45, 3.92, -1.12, -1.54, -3.28, 0.88, -2.65, -4.72, 3.31, -5.28, -0.44, -6.42,
      0.15, -3.19, -5.11, -1.94, 0.96, 0.51, 0.92, 0.27, -0.35, -0.22, 0.38, 0.29, 0.67, 0.34,
    ],
  },
];

const ZERO_FEATURES = Array.from({ length: 28 }, () => 0);

interface HistoryEntry {
  response: FraudPredictionResponse;
  amount: number;
}

export default function FraudDetection() {
  const { settings } = useSettings();
  const { toast } = useToast();
  const [result, setResult] = useState<FraudPredictionResponse | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [showAllInputs, setShowAllInputs] = useState(true);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: PRESETS[1].amount,
      time: PRESETS[1].time,
      model: settings.model.activeModel,
      features: PRESETS[1].features,
    },
  });

  const watchedModel = watch('model');

  const applyPreset = (preset: Preset) => {
    reset({ amount: preset.amount, time: preset.time, model: watchedModel, features: preset.features });
    toast({ title: `Loaded ${preset.label}`, description: 'Click "Analyze Transaction" to run the demo scoring engine.', variant: 'info' });
  };

  const resetZero = () => {
    reset({ amount: 0, time: 0, model: watchedModel, features: ZERO_FEATURES });
    setResult(null);
  };

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    try {
      const response = await api.predictFraud({
        amount: values.amount,
        time: values.time,
        features: values.features,
        model: values.model,
        threshold: settings.thresholds.decision / 100,
      });
      setResult(response);
      setHistory((prev) => [{ response, amount: values.amount }, ...prev].slice(0, 6));
      toast({
        title: 'Simulation completed',
        description: `Demo fraud probability: ${formatRatio(response.probability, 1)} (${response.label.toUpperCase()}).`,
        variant: response.label === 'fraud' ? 'warning' : 'success',
      });
    } catch (err) {
      toast({ title: 'Analysis failed', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const riskLevel = result ? getRiskLevel(result.riskScore, settings.thresholds) : null;
  const featureErrorsCount = Array.isArray(errors.features) ? errors.features.filter(Boolean).length : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fraud Detection"
        description="Submit transaction attributes and PCA components (V1â€“V28) to evaluate fraud probability."
        badge={<DemoPill label="Frontend Simulation" />}
      />

      <DemoNotice title="Demo simulation only">
        Predictions on this page are computed by a deterministic frontend heuristic rather than a trained ML model. Once the Python FastAPI backend
        is connected (<code className="rounded bg-amber-100/80 px-1 py-0.5 font-mono text-xs">POST /api/v1/predictions/fraud</code>), this form will
        stream live scores from Logistic Regression, Random Forest, or XGBoost.
      </DemoNotice>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Input Form */}
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5 xl:col-span-7">
          <Card>
            <CardHeader
              title="Transaction Input"
              subtitle="Enter raw transaction metadata and V1â€“V28 anonymized features"
              actions={
                <div className="flex flex-wrap items-center gap-1.5">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                        p.tone === 'emerald' && 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
                        p.tone === 'amber' && 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100',
                        p.tone === 'red' && 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
                      )}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              }
            />

            <CardBody className="space-y-5">
              {/* Primary fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="amount" className="label">
                    Transaction Amount (USD)
                  </label>
                  <input
                    id="amount"
                    type="number"
                    step="0.01"
                    {...register('amount')}
                    className={cn('input num', errors.amount && 'input-error')}
                  />
                  {errors.amount && <p className="field-error">{errors.amount.message}</p>}
                </div>

                <div>
                  <label htmlFor="time" className="label">
                    Time (seconds elapsed)
                  </label>
                  <input
                    id="time"
                    type="number"
                    step="1"
                    {...register('time')}
                    className={cn('input num', errors.time && 'input-error')}
                  />
                  {errors.time && <p className="field-error">{errors.time.message}</p>}
                </div>

                <div>
                  <label htmlFor="model" className="label">
                    Scoring Model
                  </label>
                  <select id="model" {...register('model')} className="input">
                    {MODELS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* V1-V28 Feature Grid */}
              <div className="border-t border-slate-100 pt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Anonymized Features (V1â€“V28)
                    </h4>
                    <p className="text-xs text-slate-500">PCA-transformed components expected in range [-50, 50]</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {featureErrorsCount > 0 && (
                      <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600">
                        {featureErrorsCount} invalid field{featureErrorsCount > 1 ? 's' : ''}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowAllInputs((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
                    >
                      {showAllInputs ? (
                        <>
                          Collapse <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          Expand all 28 <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {showAllInputs && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {FEATURE_NAMES.map((name, idx) => {
                      const err = errors.features?.[idx];
                      return (
                        <div key={name}>
                          <label htmlFor={`feature-${name}`} className="mb-1 block font-mono text-[11px] font-medium text-slate-600">
                            {name}
                          </label>
                          <input
                            id={`feature-${name}`}
                            type="number"
                            step="0.01"
                            {...register(`features.${idx}` as const)}
                            className={cn('input num h-8 px-2 font-mono text-xs', err && 'input-error')}
                          />
                          {err && <p className="mt-0.5 text-[11px] text-red-600">{err.message}</p>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <Button type="button" variant="secondary" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={resetZero}>
                  Reset to Zero
                </Button>
                <Button type="submit" loading={submitting} leftIcon={<ScanSearch className="h-4 w-4" />} size="lg">
                  Analyze Transaction
                </Button>
              </div>
            </CardBody>
          </Card>
        </form>

        {/* Prediction Result Column */}
        <div className="space-y-5 xl:col-span-5">
          <Card>
            <CardHeader
              title="Analysis Result"
              subtitle="Simulated fraud score and decision summary"
              actions={result && <DemoPill label="Demo Output" />}
            />
            <CardBody>
              {!result ? (
                <EmptyState
                  icon={<Sparkles className="h-5 w-5" />}
                  title="Ready to analyze"
                  description='Select a sample preset or enter feature values and click "Analyze Transaction" to simulate a prediction.'
                  className="py-14"
                />
              ) : (
                <div className="animate-fade-in space-y-5">
                  {/* Verdict Banner */}
                  <div
                    className={cn(
                      'flex items-start justify-between gap-3 rounded-xl border p-4',
                      result.label === 'fraud'
                        ? 'border-red-200 bg-red-50/70'
                        : 'border-emerald-200 bg-emerald-50/70',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      {result.label === 'fraud' ? (
                        <AlertOctagon className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
                      )}
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-600">Prediction Result</p>
                        <p className={cn('text-lg font-bold', result.label === 'fraud' ? 'text-red-700' : 'text-emerald-800')}>
                          {result.label === 'fraud' ? 'Fraudulent Transaction' : 'Legitimate Transaction'}
                        </p>
                      </div>
                    </div>
                    {riskLevel && <RiskBadge level={riskLevel} score={result.riskScore} />}
                  </div>

                  {/* Fraud Probability Meter */}
                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <span className="text-xs font-medium text-slate-600">Fraud Probability</span>
                      <span className="num text-2xl font-bold text-slate-900">{formatRatio(result.probability, 2)}</span>
                    </div>
                    <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-500',
                          result.probability >= 0.85
                            ? 'bg-red-600'
                            : result.probability >= 0.6
                              ? 'bg-orange-500'
                              : result.probability >= 0.3
                                ? 'bg-amber-500'
                                : 'bg-emerald-600',
                        )}
                        style={{ width: `${Math.max(2, result.probability * 100)}%` }}
                      />
                      <div
                        className="absolute inset-y-0 w-0.5 bg-slate-800"
                        style={{ left: `${result.threshold * 100}%` }}
                        title={`Decision threshold: ${formatRatio(result.threshold, 0)}`}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                      <span>0%</span>
                      <span>Decision cutoff: {formatRatio(result.threshold, 0)}</span>
                      <span>100%</span>
                    </div>
                  </div>

                  {/* Model Metadata Grid */}
                  <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
                    <div>
                      <dt className="flex items-center gap-1 text-slate-500">
                        <Cpu className="h-3.5 w-3.5" /> Model Used
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">{result.model}</dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1 text-slate-500">
                        <Zap className="h-3.5 w-3.5" /> Simulated Latency
                      </dt>
                      <dd className="num mt-0.5 font-semibold text-slate-900">{result.latencyMs} ms</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Risk Classification</dt>
                      <dd className="mt-0.5 font-semibold capitalize text-slate-900">{riskLevel} Risk</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Request ID</dt>
                      <dd className="mt-0.5 font-mono font-medium text-slate-800">{result.requestId}</dd>
                    </div>
                  </dl>

                  {/* Analysis Summary */}
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Analysis Summary (Illustrative Drivers)
                    </h4>
                    <p className="mb-3 text-xs leading-relaxed text-slate-600">
                      {result.label === 'fraud'
                        ? `Simulated ${result.model} scored this transaction at ${formatRatio(result.probability, 1)}, exceeding the ${formatRatio(result.threshold, 0)} alert threshold. Immediate review or block is recommended.`
                        : `Simulated ${result.model} scored this transaction at ${formatRatio(result.probability, 1)}, below the ${formatRatio(result.threshold, 0)} fraud cutoff. No immediate intervention is triggered.`}
                    </p>
                    <ul className="space-y-1.5">
                      {result.topFactors.map((factor) => {
                        const positive = factor.shap >= 0;
                        return (
                          <li
                            key={factor.feature}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-1.5 text-xs"
                          >
                            <span className="text-slate-700">{describeContribution(factor)}</span>
                            <span
                              className={cn(
                                'num shrink-0 rounded px-1.5 py-0.5 font-mono font-semibold',
                                positive ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700',
                              )}
                            >
                              {positive ? `+${factor.shap.toFixed(2)}` : factor.shap.toFixed(2)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              )}
            </CardBody>
          </Card>

          {/* Session Simulation History */}
          {history.length > 0 && (
            <Card>
              <CardHeader title="Recent Session Analyses" subtitle="Click any previous run to inspect its output" />
              <ul className="divide-y divide-slate-100">
                {history.map(({ response, amount }) => (
                  <li key={response.requestId}>
                    <button
                      type="button"
                      onClick={() => setResult(response)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 px-5 py-3 text-left text-xs hover:bg-slate-50',
                        result?.requestId === response.requestId && 'bg-brand-50/50',
                      )}
                    >
                      <div>
                        <p className="font-mono font-semibold text-slate-800">{response.requestId}</p>
                        <p className="text-slate-500">
                          {response.model} Â· {formatCurrency(amount)} Â· {formatTime(response.analyzedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="num font-semibold text-slate-900">{formatRatio(response.probability, 1)}</span>
                        <RiskBadge level={getRiskLevel(response.riskScore, settings.thresholds)} />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {/* Reference note for dataset Time feature */}
      <p className="text-xs text-slate-400">
        Reference: sample time <span className="num">{formatSeconds(PRESETS[1].time)}</span> corresponds to seconds elapsed from the start of the
        monitoring batch.
      </p>
    </div>
  );
}

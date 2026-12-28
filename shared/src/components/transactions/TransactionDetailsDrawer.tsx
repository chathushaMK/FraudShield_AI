import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  BrainCircuit,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  CreditCard,
  Globe,
  Radar,
  ShieldAlert,
  Store,
} from 'lucide-react';
import Drawer from '@shared/components/common/Drawer';
import Button from '@shared/components/common/Button';
import StatusBadge from '@shared/components/common/StatusBadge';
import RiskBadge, { RiskScoreBar } from '@shared/components/common/RiskBadge';
import { DemoPill } from '@shared/components/common/Feedback';
import type { Transaction, TransactionStatus } from '@shared/types';
import { api, getErrorMessage } from '@shared/services';
import { useAuth } from '@shared/context/AuthContext';
import { useToast } from '@shared/context/ToastContext';
import { formatCurrency, formatDateTime, formatRatio, formatSeconds } from '@shared/utils/format';
import { FEATURE_NAMES } from '@shared/utils/simulation';
import { ANOMALY_THRESHOLD, getAnomalySeverity } from '@shared/utils/risk';
import { cn } from '@shared/utils/cn';

interface TransactionDetailsDrawerProps {
  transaction: Transaction | null;
  onClose: () => void;
  onStatusUpdated?: (updated: Transaction) => void;
  /** When false, decision status buttons are hidden (e.g., Admin read-only oversight). Defaults to true. */
  allowDecisionChange?: boolean;
  /** Target route for the SHAP explainability shortcut. Omit or set null to hide button. */
  explainBasePath?: string | null;
  /** Optional quick action to open an investigation case for this transaction (Analyst workflow). */
  onCreateCase?: (transaction: Transaction) => void;
}

const DECISION_ACTIONS: { status: TransactionStatus; label: string; icon: typeof CheckCircle2; variant: 'success' | 'warning' | 'secondary' | 'danger' }[] = [
  { status: 'legitimate', label: 'Mark Legitimate', icon: CheckCircle2, variant: 'success' },
  { status: 'under_review', label: 'Under Review', icon: Clock3, variant: 'secondary' },
  { status: 'suspicious', label: 'Flag Suspicious', icon: ShieldAlert, variant: 'warning' },
  { status: 'fraudulent', label: 'Confirm Fraud', icon: AlertOctagon, variant: 'danger' },
];

export default function TransactionDetailsDrawer({
  transaction,
  onClose,
  onStatusUpdated,
  allowDecisionChange = true,
  explainBasePath = '/analyst/explainability',
  onCreateCase,
}: TransactionDetailsDrawerProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [updating, setUpdating] = useState<TransactionStatus | null>(null);
  const [copied, setCopied] = useState(false);
  const [showAllFeatures, setShowAllFeatures] = useState(false);

  const handleCopyId = async () => {
    if (!transaction) return;
    try {
      await navigator.clipboard.writeText(transaction.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast({ title: 'Copy failed', description: 'Clipboard access was denied.', variant: 'warning' });
    }
  };

  const handleUpdateStatus = async (status: TransactionStatus) => {
    if (!transaction || transaction.status === status) return;
    setUpdating(status);
    try {
      const updated = await api.updateTransactionStatus(transaction.id, status, user?.email);
      onStatusUpdated?.(updated);
      toast({
        title: 'Decision updated',
        description: `${updated.id} status changed to ${status.replace('_', ' ')}.`,
        variant: 'success',
      });
    } catch (err) {
      toast({ title: 'Update failed', description: getErrorMessage(err), variant: 'error' });
    } finally {
      setUpdating(null);
    }
  };

  const indexedFeatures = transaction
    ? transaction.features.map((value, i) => ({ name: FEATURE_NAMES[i], value }))
    : [];

  const visibleFeatures = showAllFeatures
    ? indexedFeatures
    : [...indexedFeatures].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 8);

  return (
    <Drawer
      open={Boolean(transaction)}
      onClose={onClose}
      title={
        transaction ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-base font-semibold text-slate-900">{transaction.id}</span>
            <button
              type="button"
              onClick={handleCopyId}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Copy transaction ID"
              title="Copy ID"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <StatusBadge status={transaction.status} />
          </div>
        ) : null
      }
      subtitle={transaction ? `${formatDateTime(transaction.timestamp)} Â· ${transaction.merchant}` : undefined}
      footer={
        transaction && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {explainBasePath && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<BrainCircuit className="h-4 w-4 text-brand-600" />}
                  onClick={() => {
                    onClose();
                    navigate(`${explainBasePath}?id=${encodeURIComponent(transaction.id)}`);
                  }}
                >
                  Explain with SHAP
                </Button>
              )}
              {onCreateCase && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onCreateCase(transaction);
                  }}
                >
                  Open Case
                </Button>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        )
      }
    >
      {transaction && (
        <div className="divide-y divide-slate-100">
          {/* Amount & Risk summary */}
          <section className="grid grid-cols-2 gap-4 bg-slate-50/70 p-5">
            <div className="rounded-xl border border-slate-200/80 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Transaction Amount</p>
              <p className="num mt-1 text-2xl font-semibold text-slate-900">{formatCurrency(transaction.amount)}</p>
              <p className="mt-1 text-xs text-slate-500">{transaction.currency} Â· {transaction.channel}</p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Risk Score</p>
                <RiskBadge level={transaction.riskLevel} />
              </div>
              <div className="mt-2">
                <RiskScoreBar score={transaction.riskScore} level={transaction.riskLevel} />
              </div>
              <p className="num mt-1.5 text-xs text-slate-500">
                Fraud prob. <span className="font-medium text-slate-700">{formatRatio(transaction.prediction.probability, 2)}</span>
              </p>
            </div>
          </section>

          {/* Transaction Metadata */}
          <section className="p-5">
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Transaction Details</h4>
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <Store className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-500">Merchant</dt>
                  <dd className="font-medium text-slate-900">{transaction.merchant}</dd>
                  <dd className="text-xs text-slate-500">{transaction.merchantCategory}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-500">Location</dt>
                  <dd className="font-medium text-slate-900">{transaction.location}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-500">Card & Channel</dt>
                  <dd className="font-medium text-slate-900">â€¢â€¢â€¢â€¢ {transaction.cardLast4} ({transaction.channel})</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-500">Dataset Time Feature</dt>
                  <dd className="num font-medium text-slate-900">{formatSeconds(transaction.time)}</dd>
                </div>
              </div>
            </dl>
          </section>

          {/* Model Prediction & Anomaly Score */}
          <section className="p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Model Prediction</h4>
              <DemoPill label="Simulated" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3.5">
                <p className="text-xs text-slate-500">Classifier</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">{transaction.prediction.model}</p>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Prediction</span>
                  <span
                    className={cn(
                      'font-semibold uppercase',
                      transaction.prediction.label === 'fraud' ? 'text-red-600' : 'text-emerald-700',
                    )}
                  >
                    {transaction.prediction.label}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Probability / Threshold</span>
                  <span className="num font-medium text-slate-800">
                    {formatRatio(transaction.prediction.probability, 1)} / {formatRatio(transaction.prediction.threshold, 0)}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1 text-xs text-slate-500">
                    <Radar className="h-3.5 w-3.5 text-slate-400" /> Isolation Forest
                  </p>
                  {transaction.anomalyScore >= ANOMALY_THRESHOLD && (
                    <RiskBadge level={getAnomalySeverity(transaction.anomalyScore)} />
                  )}
                </div>
                <p className="num mt-0.5 text-sm font-semibold text-slate-900">
                  Score {transaction.anomalyScore.toFixed(3)}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {transaction.anomalyScore >= ANOMALY_THRESHOLD
                    ? `Exceeds anomaly cutoff (${ANOMALY_THRESHOLD.toFixed(2)}).`
                    : `Within expected baseline (< ${ANOMALY_THRESHOLD.toFixed(2)}).`}
                </p>
              </div>
            </div>
          </section>

          {/* Analyst Decision Actions */}
          {allowDecisionChange && (
            <section className="p-5">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Analyst Decision Status</h4>
              <p className="mb-3 text-xs text-slate-500">
                Update the review disposition for this transaction (recorded in the demo audit trail).
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DECISION_ACTIONS.map((action) => {
                  const isCurrent = transaction.status === action.status;
                  const Icon = action.icon;
                  return (
                    <Button
                      key={action.status}
                      variant={isCurrent ? 'primary' : action.variant}
                      size="sm"
                      loading={updating === action.status}
                      disabled={updating !== null || isCurrent}
                      leftIcon={<Icon className="h-3.5 w-3.5" />}
                      onClick={() => handleUpdateStatus(action.status)}
                      className="justify-start"
                    >
                      {action.label}
                    </Button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Anonymised Transaction Features (V1-V28) */}
          <section className="p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Transaction Features (V1â€“V28)
                </h4>
                <p className="text-xs text-slate-500">
                  {showAllFeatures ? 'Showing all 28 PCA-transformed components' : 'Showing top 8 highest-magnitude components'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllFeatures((v) => !v)}
                className="text-xs font-medium text-brand-600 hover:text-brand-700"
              >
                {showAllFeatures ? 'Show top 8' : 'Show all 28'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {visibleFeatures.map((f) => {
                const strong = Math.abs(f.value) >= 2.5;
                return (
                  <div
                    key={f.name}
                    className={cn(
                      'rounded-lg border px-2.5 py-2 text-xs',
                      strong ? 'border-amber-200 bg-amber-50/50' : 'border-slate-200 bg-slate-50/50',
                    )}
                  >
                    <span className="font-mono text-[11px] font-semibold text-slate-500">{f.name}</span>
                    <p
                      className={cn(
                        'num mt-0.5 font-mono text-xs font-medium',
                        f.value < -2.5 ? 'text-red-700' : f.value > 2.5 ? 'text-orange-700' : 'text-slate-800',
                      )}
                    >
                      {f.value >= 0 ? `+${f.value.toFixed(3)}` : f.value.toFixed(3)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </Drawer>
  );
}

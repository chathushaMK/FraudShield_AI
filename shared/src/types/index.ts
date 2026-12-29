/* =========================================================================
 * FraudShield AI – shared domain types
 * These interfaces mirror the payloads expected from the future FastAPI
 * backend so that swapping mock services for HTTP services is seamless.
 * ========================================================================= */

export type TransactionStatus = 'legitimate' | 'suspicious' | 'fraudulent' | 'under_review';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type AnomalySeverity = 'low' | 'medium' | 'high' | 'critical';
export type ClassifierName = 'Logistic Regression' | 'Random Forest' | 'XGBoost';
export type ModelName = ClassifierName | 'Isolation Forest';
export type Channel = 'Card Present' | 'Online' | 'Mobile Wallet' | 'ATM';
export type PredictionLabel = 'fraud' | 'legitimate';
export type SortDirection = 'asc' | 'desc';

export interface ModelPrediction {
  label: PredictionLabel;
  /** Fraud probability in the range 0..1 */
  probability: number;
  model: ClassifierName;
  /** Decision threshold (0..1) used to derive the label */
  threshold: number;
}

export interface Transaction {
  id: string;
  amount: number;
  currency: 'USD';
  /** ISO-8601 timestamp */
  timestamp: string;
  /** Seconds elapsed since the start of the observation window (dataset "Time" column) */
  time: number;
  /** PCA-anonymised features V1..V28 */
  features: number[];
  /** 0..100 */
  riskScore: number;
  riskLevel: RiskLevel;
  status: TransactionStatus;
  prediction: ModelPrediction;
  merchant: string;
  merchantCategory: string;
  channel: Channel;
  location: string;
  cardLast4: string;
  /** Isolation Forest style anomaly score 0..1 (higher = more anomalous) */
  anomalyScore: number;
}

export type TransactionSortKey = 'id' | 'amount' | 'timestamp' | 'riskScore' | 'status';

export interface TransactionQuery {
  search?: string;
  status?: TransactionStatus | 'all';
  riskLevel?: RiskLevel | 'all';
  minAmount?: number;
  maxAmount?: number;
  sortBy?: TransactionSortKey;
  sortDir?: SortDirection;
  page?: number;
  pageSize?: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/* ----------------------------- Dashboard -------------------------------- */

export interface DailyStat {
  /** yyyy-mm-dd */
  date: string;
  totalTransactions: number;
  legitimate: number;
  suspicious: number;
  underReview: number;
  fraudDetected: number;
  fraudMissed: number;
  falsePositives: number;
  totalAmount: number;
  fraudAmount: number;
  preventedAmount: number;
  pendingReviews: number;
}

export interface KpiMetric {
  id: 'total' | 'fraud' | 'rate' | 'pending';
  label: string;
  value: number;
  format: 'number' | 'percent';
  /** Percentage change vs previous period */
  change: number;
  /** When true, an increase is a positive outcome */
  positiveIsGood: boolean;
  trend: number[];
  caption: string;
}

export interface CategorySlice {
  name: string;
  value: number;
  color: string;
}

export interface WeeklyTrendPoint {
  week: string;
  detected: number;
  falsePositives: number;
  missed: number;
}

export interface RiskBucket {
  range: string;
  count: number;
  level: RiskLevel;
}

export interface DashboardSummary {
  kpis: KpiMetric[];
  dailyVolume: DailyStat[];
  statusBreakdown: CategorySlice[];
  fraudTrends: WeeklyTrendPoint[];
  riskDistribution: RiskBucket[];
  periodLabel: string;
}

/* ----------------------------- Models ----------------------------------- */

export interface ConfusionMatrixData {
  tn: number;
  fp: number;
  fn: number;
  tp: number;
}

export interface ModelMetrics {
  precision: number;
  recall: number;
  f1: number;
  rocAuc: number;
  prAuc: number;
}

export interface ModelPerformance {
  name: ClassifierName;
  version: string;
  description: string;
  metrics: ModelMetrics;
  confusionMatrix: ConfusionMatrixData;
  trainingTimeSec: number;
  inferenceMs: number;
  lastTrained: string;
  hyperparameters: Record<string, string | number>;
}

export type ExperimentStatus = 'deployed' | 'candidate' | 'archived' | 'failed';

export interface TrainingExperiment {
  id: string;
  model: ClassifierName;
  startedAt: string;
  durationMin: number;
  datasetVersion: string;
  sampling: string;
  f1: number | null;
  rocAuc: number | null;
  prAuc: number | null;
  status: ExperimentStatus;
  notes: string;
}

export interface ModelPerformanceResponse {
  models: ModelPerformance[];
  productionModel: ClassifierName;
  experiments: TrainingExperiment[];
  evaluationSet: { name: string; samples: number; fraudCases: number };
}

/* --------------------------- Explainability ----------------------------- */

export interface ShapContribution {
  feature: string;
  /** Raw feature value */
  value: number;
  /** SHAP value in log-odds space */
  shap: number;
}

export interface ShapExplanation {
  transactionId: string;
  model: ClassifierName;
  baseValue: number;
  outputValue: number;
  probability: number;
  contributions: ShapContribution[];
  isIllustrative: boolean;
}

/* ------------------------------ Prediction ------------------------------ */

export interface FraudPredictionRequest {
  amount: number;
  time: number;
  features: number[];
  model: ClassifierName;
  /** Optional decision threshold (0..1). Defaults to 0.5 server-side. */
  threshold?: number;
}

export interface FraudPredictionResponse {
  requestId: string;
  probability: number;
  label: PredictionLabel;
  riskScore: number;
  model: ClassifierName;
  threshold: number;
  topFactors: ShapContribution[];
  latencyMs: number;
  isSimulated: boolean;
  analyzedAt: string;
}

/* ------------------------------ Anomalies ------------------------------- */

export interface IsolationForestInfo {
  version: string;
  nEstimators: number;
  maxSamples: number | 'auto';
  contamination: number;
  maxFeatures: number;
  threshold: number;
  lastTrained: string;
  trainingSamples: number;
}

export interface AnomalyRecord {
  transaction: Transaction;
  anomalyScore: number;
  severity: AnomalySeverity;
  topDeviations: { feature: string; value: number }[];
  detectedAt: string;
}

export interface AnomalyBucket {
  range: string;
  start: number;
  normal: number;
  anomalous: number;
}

export interface AnomalySummary {
  totalAnalyzed: number;
  detectedAnomalies: number;
  anomalyRate: number;
  averageScore: number;
  changeVsPrevious: number;
}

export interface AnomalyResponse {
  summary: AnomalySummary;
  model: IsolationForestInfo;
  distribution: AnomalyBucket[];
  anomalies: AnomalyRecord[];
}

/* ------------------------------- Reports -------------------------------- */

export interface WeeklyStat {
  weekStart: string;
  label: string;
  totalTransactions: number;
  fraudDetected: number;
  suspicious: number;
  falsePositives: number;
  totalAmount: number;
  fraudAmount: number;
  fraudRate: number;
}

export interface MonthlyStat {
  month: string;
  label: string;
  totalTransactions: number;
  fraudDetected: number;
  fraudRate: number;
  fraudAmount: number;
  preventedAmount: number;
}

export interface ReportQuery {
  from: string;
  to: string;
}

export interface ReportResponse {
  range: ReportQuery;
  daily: DailyStat[];
  weekly: WeeklyStat[];
  monthly: MonthlyStat[];
  totals: {
    transactions: number;
    fraudDetected: number;
    fraudRate: number;
    fraudAmount: number;
    preventedAmount: number;
    falsePositives: number;
  };
  modelSummary: { name: ClassifierName; precision: number; recall: number; f1: number; rocAuc: number; isProduction: boolean }[];
}

/* ---------------------------- Notifications ----------------------------- */

export type NotificationType = 'fraud' | 'anomaly' | 'model' | 'system' | 'review';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  transactionId?: string;
  link?: string;
}

import type { AnomalySeverity, RiskLevel, TransactionStatus } from '@shared/types';

export interface RiskThresholds {
  medium: number;
  high: number;
  critical: number;
}

export const DEFAULT_RISK_THRESHOLDS: RiskThresholds = { medium: 30, high: 60, critical: 85 };

export function getRiskLevel(score: number, t: RiskThresholds = DEFAULT_RISK_THRESHOLDS): RiskLevel {
  if (score >= t.critical) return 'critical';
  if (score >= t.high) return 'high';
  if (score >= t.medium) return 'medium';
  return 'low';
}

export const STATUS_LABEL: Record<TransactionStatus, string> = {
  legitimate: 'Legitimate',
  suspicious: 'Suspicious',
  fraudulent: 'Fraudulent',
  under_review: 'Under Review',
};

export const RISK_LABEL: Record<RiskLevel, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const SEVERITY_LABEL: Record<AnomalySeverity, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const STATUS_OPTIONS: { value: TransactionStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'legitimate', label: 'Legitimate' },
  { value: 'suspicious', label: 'Suspicious' },
  { value: 'fraudulent', label: 'Fraudulent' },
  { value: 'under_review', label: 'Under Review' },
];

export const RISK_OPTIONS: { value: RiskLevel | 'all'; label: string }[] = [
  { value: 'all', label: 'All risk levels' },
  { value: 'low', label: 'Low (0â€“29)' },
  { value: 'medium', label: 'Medium (30â€“59)' },
  { value: 'high', label: 'High (60â€“84)' },
  { value: 'critical', label: 'Critical (85â€“100)' },
];

export const ANOMALY_THRESHOLD = 0.55;

export function getAnomalySeverity(score: number): AnomalySeverity {
  if (score >= 0.8) return 'critical';
  if (score >= 0.7) return 'high';
  if (score >= 0.62) return 'medium';
  return 'low';
}

/** Semantic colours shared by charts (Tailwind palette values). */
export const COLORS = {
  brand: '#2558eb',
  brandLight: '#93bbfd',
  legit: '#16a34a',
  suspicious: '#f59e0b',
  review: '#f97316',
  fraud: '#dc2626',
  slate: '#94a3b8',
  grid: '#e2e8f0',
  axis: '#64748b',
};

export const RISK_COLORS: Record<RiskLevel, string> = {
  low: '#16a34a',
  medium: '#f59e0b',
  high: '#f97316',
  critical: '#dc2626',
};

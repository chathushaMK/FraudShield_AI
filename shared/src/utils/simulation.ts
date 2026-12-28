/* =========================================================================
 * DEMO SIMULATION ENGINE
 * -------------------------------------------------------------------------
 * This is NOT a trained machine-learning model. It is a transparent,
 * hand-tuned logistic scoring heuristic used only to generate consistent
 * demo data (risk scores, illustrative SHAP-style attributions and the
 * Fraud Detection page simulation) until the FastAPI backend is connected.
 * ========================================================================= */
import type { ClassifierName, ShapContribution } from '@shared/types';
import { round } from './random';

export const FEATURE_NAMES: string[] = Array.from({ length: 28 }, (_, i) => `V${i + 1}`);

/** Illustrative per-feature log-odds weights (loosely inspired by public credit-card-fraud EDA). */
const FEATURE_WEIGHTS: number[] = [
  -0.15, 0.2, -0.35, 0.55, -0.05, -0.04, -0.3, 0.06, -0.25, -0.55, 0.45, -0.6, -0.03, -0.9,
  0.02, -0.3, -0.5, -0.2, 0.08, 0.05, 0.15, 0.04, -0.02, -0.03, 0.02, 0.03, 0.1, 0.05,
];

/** Expected model output (log-odds) over the background dataset â€“ the SHAP "base value". */
export const BASE_LOGIT = -4.2;

const MODEL_CALIBRATION: Record<ClassifierName, { scale: number; offset: number }> = {
  'Logistic Regression': { scale: 0.82, offset: -0.25 },
  'Random Forest': { scale: 0.94, offset: -0.05 },
  XGBoost: { scale: 1, offset: 0 },
};

/** Typical shift applied to features for fraud-like patterns (used by the mock data generator). */
export const FRAUD_PATTERN: Partial<Record<number, number>> = {
  13: -5, // V14
  11: -4, // V12
  9: -3.5, // V10
  16: -4, // V17
  3: 3, // V4
  10: 2.5, // V11
  2: -3, // V3
  6: -2, // V7
  15: -2, // V16
};

export const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
export const logit = (p: number): number => Math.log(p / (1 - p));

export const amountContribution = (amount: number): number => 0.35 * (Math.log10(Math.max(amount, 0) + 1) - 1.95);

export const timeContribution = (time: number): number => {
  const hour = (time % 86400) / 3600;
  return hour >= 1 && hour < 5 ? 0.35 : -0.03;
};

/** Per-feature contributions in log-odds space (illustrative SHAP-style values). */
export function computeContributions(features: number[], amount: number, time: number, model: ClassifierName = 'XGBoost'): ShapContribution[] {
  const { scale } = MODEL_CALIBRATION[model];
  const contributions: ShapContribution[] = features.map((value, i) => ({
    feature: FEATURE_NAMES[i],
    value: round(value, 4),
    shap: round(FEATURE_WEIGHTS[i] * value * scale, 4),
  }));
  contributions.push({ feature: 'Amount', value: round(amount, 2), shap: round(amountContribution(amount) * scale, 4) });
  contributions.push({ feature: 'Time', value: Math.round(time), shap: round(timeContribution(time) * scale, 4) });
  return contributions;
}

export function baseValueFor(model: ClassifierName = 'XGBoost'): number {
  const { scale, offset } = MODEL_CALIBRATION[model];
  return round(BASE_LOGIT * scale + offset, 4);
}

export interface SimulatedScore {
  probability: number;
  outputValue: number;
  baseValue: number;
  contributions: ShapContribution[];
}

export function scoreTransaction(features: number[], amount: number, time: number, model: ClassifierName = 'XGBoost'): SimulatedScore {
  const contributions = computeContributions(features, amount, time, model);
  const baseValue = baseValueFor(model);
  const outputValue = baseValue + contributions.reduce((sum, c) => sum + c.shap, 0);
  return {
    probability: sigmoid(outputValue),
    outputValue: round(outputValue, 4),
    baseValue,
    contributions,
  };
}

/** Isolation-Forest style anomaly score (0..1), derived from feature magnitude & amount outlierness. */
export function computeAnomalyScore(features: number[], amount: number, noise = 0): number {
  const normSq = features.reduce((s, v) => s + v * v, 0) / features.length;
  const amountDev = Math.abs(Math.log10(amount + 1) - 1.95);
  const raw = 0.36 + 0.5 * Math.tanh((normSq - 0.64) / 3) + 0.05 * amountDev + noise;
  return round(Math.min(0.97, Math.max(0.18, raw)), 3);
}

export function topContributions(contributions: ShapContribution[], n = 5): ShapContribution[] {
  return [...contributions].sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap)).slice(0, n);
}

export function describeContribution(c: ShapContribution): string {
  const direction = c.shap >= 0 ? 'increased' : 'decreased';
  const value = c.feature === 'Amount' ? `$${c.value.toFixed(2)}` : c.value.toFixed(2);
  return `${c.feature} = ${value} ${direction} the fraud log-odds by ${Math.abs(c.shap).toFixed(2)}`;
}

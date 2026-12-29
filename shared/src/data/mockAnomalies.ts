import type { AnomalyBucket, AnomalyRecord, AnomalyResponse, IsolationForestInfo, Transaction } from '@shared/types';
import { ANOMALY_THRESHOLD, getAnomalySeverity } from '@shared/utils/risk';
import { FEATURE_NAMES } from '@shared/utils/simulation';
import { round } from '@shared/utils/random';
import { sum } from '@shared/utils/aggregations';
import { mockDailyStats } from './mockDashboard';

/* =========================================================================
 * Isolation Forest anomaly monitoring â€“ mock data.
 * Scores follow the sklearn "score_samples" convention flipped to 0..1
 * (higher = more anomalous). Values are illustrative only.
 * ========================================================================= */

export const isolationForestInfo: IsolationForestInfo = {
  version: 'iforest-v1.3.0',
  nEstimators: 200,
  maxSamples: 256,
  contamination: 0.0042,
  maxFeatures: 30,
  threshold: ANOMALY_THRESHOLD,
  lastTrained: (() => {
    const d = new Date();
    d.setDate(d.getDate() - 3);
    d.setHours(3, 30, 0, 0);
    return d.toISOString();
  })(),
  trainingSamples: 227_845,
};

const gaussianPdf = (x: number, mean: number, sd: number): number =>
  Math.exp(-0.5 * ((x - mean) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));

function buildDistribution(total: number, anomalies: number): AnomalyBucket[] {
  const buckets: AnomalyBucket[] = [];
  const width = 0.05;
  const normalTotal = total - anomalies;
  const tailWeights: number[] = [];
  for (let start = 0.2; start < 0.999; start += width) {
    const s = round(start, 2);
    tailWeights.push(s >= ANOMALY_THRESHOLD ? Math.exp(-(s - ANOMALY_THRESHOLD) * 6) : 0);
  }
  const tailSum = tailWeights.reduce((a, b) => a + b, 0);

  let idx = 0;
  for (let start = 0.2; start < 0.999; start += width) {
    const s = round(start, 2);
    const mid = s + width / 2;
    const normal = s < ANOMALY_THRESHOLD ? Math.round(normalTotal * gaussianPdf(mid, 0.36, 0.055) * width) : 0;
    const anomalous = Math.round((anomalies * tailWeights[idx]) / tailSum);
    buckets.push({ range: s.toFixed(2), start: s, normal, anomalous });
    idx += 1;
  }
  return buckets;
}

function toAnomalyRecord(t: Transaction): AnomalyRecord {
  const topDeviations = t.features
    .map((value, i) => ({ feature: FEATURE_NAMES[i], value }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 3);
  return {
    transaction: t,
    anomalyScore: t.anomalyScore,
    severity: getAnomalySeverity(t.anomalyScore),
    topDeviations,
    detectedAt: new Date(new Date(t.timestamp).getTime() + 1500).toISOString(),
  };
}

export function buildAnomalyResponse(transactions: Transaction[]): AnomalyResponse {
  const anomalies = transactions
    .filter((t) => t.anomalyScore >= ANOMALY_THRESHOLD)
    .map(toAnomalyRecord)
    .sort((a, b) => b.anomalyScore - a.anomalyScore);

  const current = mockDailyStats.slice(-30);
  const previous = mockDailyStats.slice(-60, -30);
  const totalAnalyzed = sum(current, (r) => r.totalTransactions);
  const detectedAnomalies = Math.round(totalAnalyzed * isolationForestInfo.contamination * 1.04);
  const previousDetected = Math.round(sum(previous, (r) => r.totalTransactions) * isolationForestInfo.contamination);
  const averageScore = round(sum(transactions, (t) => t.anomalyScore) / Math.max(1, transactions.length), 3);

  return {
    summary: {
      totalAnalyzed,
      detectedAnomalies,
      anomalyRate: round((detectedAnomalies / totalAnalyzed) * 100, 3),
      averageScore,
      changeVsPrevious: previousDetected ? round(((detectedAnomalies - previousDetected) / previousDetected) * 100, 1) : 0,
    },
    model: isolationForestInfo,
    distribution: buildDistribution(totalAnalyzed, detectedAnomalies),
    anomalies,
  };
}

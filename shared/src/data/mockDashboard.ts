import type { CategorySlice, DailyStat, DashboardSummary, KpiMetric, RiskBucket, WeeklyTrendPoint } from '@shared/types';
import { createRng, clamp, round } from '@shared/utils/random';
import { formatDateKey, toDateKey } from '@shared/utils/format';
import { pctChange, sum } from '@shared/utils/aggregations';
import { COLORS } from '@shared/utils/risk';

/* =========================================================================
 * Platform-wide daily statistics for the last 365 days (deterministic).
 * Powers the Overview dashboard KPIs/charts and the Reports page.
 * ========================================================================= */

const rng = createRng(4242);
const HISTORY_DAYS = 365;

function generateDailyStats(): DailyStat[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let pending = 165;
  const stats: DailyStat[] = [];

  for (let offset = HISTORY_DAYS - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);

    const progress = (HISTORY_DAYS - 1 - offset) / HISTORY_DAYS;
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const month = date.getMonth();
    const seasonal = 1 + 0.06 * Math.sin((2 * Math.PI * (month + 2)) / 12) + (month === 10 || month === 11 ? 0.1 : 0);

    const totalTransactions = Math.round(3900 * (1 + 0.24 * progress) * seasonal * (weekend ? 0.86 : 1) * (1 + rng.normal(0, 0.04)));
    const spike = rng.chance(0.05) ? rng.range(0.0009, 0.0024) : 0;
    const fraudRate = clamp(0.0021 + rng.normal(0, 0.00028) + spike, 0.0009, 0.006);
    const fraudDetected = Math.max(1, Math.round(totalTransactions * fraudRate));
    const fraudMissed = Math.round(fraudDetected * rng.range(0.03, 0.1));
    const suspicious = Math.round(totalTransactions * rng.range(0.004, 0.0068));
    const underReview = Math.round(totalTransactions * rng.range(0.003, 0.0048));
    const falsePositives = Math.round(fraudDetected * rng.range(0.05, 0.14));
    const fraudAmount = round(fraudDetected * rng.range(175, 330), 2);

    pending = Math.round(clamp(pending + rng.normal(-0.15, 9), 95, 260));

    stats.push({
      date: toDateKey(date),
      totalTransactions,
      legitimate: totalTransactions - fraudDetected - suspicious - underReview,
      suspicious,
      underReview,
      fraudDetected,
      fraudMissed,
      falsePositives,
      totalAmount: round(totalTransactions * rng.range(84, 98), 2),
      fraudAmount,
      preventedAmount: round(fraudAmount * rng.range(0.82, 0.93), 2),
      pendingReviews: pending,
    });
  }
  return stats;
}

export const mockDailyStats: DailyStat[] = generateDailyStats();

const detectionRate = (rows: DailyStat[]): number => {
  const detected = sum(rows, (r) => r.fraudDetected);
  const missed = sum(rows, (r) => r.fraudMissed);
  return detected + missed === 0 ? 0 : round((detected / (detected + missed)) * 100, 2);
};

function buildKpis(daily: DailyStat[]): KpiMetric[] {
  const current = daily.slice(-30);
  const previous = daily.slice(-60, -30);
  const recent = daily.slice(-14);

  const totalCur = sum(current, (r) => r.totalTransactions);
  const totalPrev = sum(previous, (r) => r.totalTransactions);
  const fraudCur = sum(current, (r) => r.fraudDetected);
  const fraudPrev = sum(previous, (r) => r.fraudDetected);
  const rateCur = detectionRate(current);
  const ratePrev = detectionRate(previous);
  const pendingCur = current[current.length - 1].pendingReviews;
  const pendingPrev = previous[previous.length - 1].pendingReviews;

  return [
    {
      id: 'total',
      label: 'Total Transactions',
      value: totalCur,
      format: 'number',
      change: pctChange(totalCur, totalPrev),
      positiveIsGood: true,
      trend: recent.map((r) => r.totalTransactions),
      caption: 'vs previous 30 days',
    },
    {
      id: 'fraud',
      label: 'Fraud Detected',
      value: fraudCur,
      format: 'number',
      change: pctChange(fraudCur, fraudPrev),
      positiveIsGood: false,
      trend: recent.map((r) => r.fraudDetected),
      caption: 'vs previous 30 days',
    },
    {
      id: 'rate',
      label: 'Fraud Detection Rate',
      value: rateCur,
      format: 'percent',
      change: pctChange(rateCur, ratePrev),
      positiveIsGood: true,
      trend: recent.map((r) => detectionRate([r])),
      caption: 'of confirmed fraud caught',
    },
    {
      id: 'pending',
      label: 'Pending Reviews',
      value: pendingCur,
      format: 'number',
      change: pctChange(pendingCur, pendingPrev),
      positiveIsGood: false,
      trend: recent.map((r) => r.pendingReviews),
      caption: 'analyst queue backlog',
    },
  ];
}

function buildStatusBreakdown(daily: DailyStat[]): CategorySlice[] {
  const rows = daily.slice(-30);
  return [
    { name: 'Legitimate', value: sum(rows, (r) => r.legitimate), color: COLORS.legit },
    { name: 'Suspicious', value: sum(rows, (r) => r.suspicious), color: COLORS.suspicious },
    { name: 'Under Review', value: sum(rows, (r) => r.underReview), color: COLORS.review },
    { name: 'Fraudulent', value: sum(rows, (r) => r.fraudDetected), color: COLORS.fraud },
  ];
}

function buildFraudTrends(daily: DailyStat[]): WeeklyTrendPoint[] {
  const rows = daily.slice(-84);
  const points: WeeklyTrendPoint[] = [];
  for (let i = 0; i < rows.length; i += 7) {
    const week = rows.slice(i, i + 7);
    points.push({
      week: formatDateKey(week[0].date),
      detected: sum(week, (r) => r.fraudDetected),
      falsePositives: sum(week, (r) => r.falsePositives),
      missed: sum(week, (r) => r.fraudMissed),
    });
  }
  return points;
}

const RISK_WEIGHTS = [0.618, 0.2, 0.081, 0.04, 0.025, 0.015, 0.009, 0.006, 0.0035, 0.0025];

function buildRiskDistribution(daily: DailyStat[]): RiskBucket[] {
  const total = sum(daily.slice(-30), (r) => r.totalTransactions);
  const local = createRng(77);
  return RISK_WEIGHTS.map((w, i) => {
    const start = i * 10;
    return {
      range: `${start}â€“${start + 9 + (i === 9 ? 1 : 0)}`,
      count: Math.round(total * w * (1 + local.normal(0, 0.03))),
      level: start >= 90 ? 'critical' : start >= 60 ? 'high' : start >= 30 ? 'medium' : 'low',
    };
  });
}

export function buildDashboardSummary(daily: DailyStat[] = mockDailyStats): DashboardSummary {
  return {
    kpis: buildKpis(daily),
    dailyVolume: daily.slice(-90),
    statusBreakdown: buildStatusBreakdown(daily),
    fraudTrends: buildFraudTrends(daily),
    riskDistribution: buildRiskDistribution(daily),
    periodLabel: 'Last 30 days',
  };
}

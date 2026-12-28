import type { DailyStat, MonthlyStat, WeeklyStat } from '@shared/types';
import { formatDateKey, parseLocalDate, toDateKey } from './format';
import { round } from './random';

const sum = <T>(rows: T[], pick: (row: T) => number): number => rows.reduce((acc, r) => acc + pick(r), 0);

export const pctChange = (current: number, previous: number): number =>
  previous === 0 ? 0 : round(((current - previous) / previous) * 100, 1);

export function aggregateWeekly(daily: DailyStat[]): WeeklyStat[] {
  const groups = new Map<string, DailyStat[]>();
  daily.forEach((d) => {
    const date = parseLocalDate(d.date);
    const monday = new Date(date);
    monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    const key = toDateKey(monday);
    const list = groups.get(key) ?? [];
    list.push(d);
    groups.set(key, list);
  });

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, rows]) => {
      const total = sum(rows, (r) => r.totalTransactions);
      const fraud = sum(rows, (r) => r.fraudDetected);
      return {
        weekStart,
        label: `Wk of ${formatDateKey(weekStart)}`,
        totalTransactions: total,
        fraudDetected: fraud,
        suspicious: sum(rows, (r) => r.suspicious),
        falsePositives: sum(rows, (r) => r.falsePositives),
        totalAmount: round(sum(rows, (r) => r.totalAmount), 2),
        fraudAmount: round(sum(rows, (r) => r.fraudAmount), 2),
        fraudRate: total ? round((fraud / total) * 100, 3) : 0,
      };
    });
}

export function aggregateMonthly(daily: DailyStat[]): MonthlyStat[] {
  const groups = new Map<string, DailyStat[]>();
  daily.forEach((d) => {
    const key = d.date.slice(0, 7);
    const list = groups.get(key) ?? [];
    list.push(d);
    groups.set(key, list);
  });

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, rows]) => {
      const total = sum(rows, (r) => r.totalTransactions);
      const fraud = sum(rows, (r) => r.fraudDetected);
      return {
        month,
        label: formatDateKey(`${month}-01`, { month: 'short', year: '2-digit' }),
        totalTransactions: total,
        fraudDetected: fraud,
        fraudRate: total ? round((fraud / total) * 100, 3) : 0,
        fraudAmount: round(sum(rows, (r) => r.fraudAmount), 2),
        preventedAmount: round(sum(rows, (r) => r.preventedAmount), 2),
      };
    });
}

export function summarizeDaily(daily: DailyStat[]) {
  const transactions = sum(daily, (r) => r.totalTransactions);
  const fraudDetected = sum(daily, (r) => r.fraudDetected);
  return {
    transactions,
    fraudDetected,
    fraudRate: transactions ? round((fraudDetected / transactions) * 100, 3) : 0,
    fraudAmount: round(sum(daily, (r) => r.fraudAmount), 2),
    preventedAmount: round(sum(daily, (r) => r.preventedAmount), 2),
    falsePositives: sum(daily, (r) => r.falsePositives),
  };
}

export { sum };

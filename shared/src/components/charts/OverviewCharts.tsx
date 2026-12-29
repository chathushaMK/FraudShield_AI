import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import ChartCard from './ChartCard';
import ChartTooltip from './ChartTooltip';
import type { CategorySlice, DailyStat, RiskBucket, WeeklyTrendPoint } from '@shared/types';
import { formatCompact, formatDateKey, formatNumber, formatPercent } from '@shared/utils/format';
import { COLORS, RISK_COLORS } from '@shared/utils/risk';
import { cn } from '@shared/utils/cn';

/* 1. Transaction Volume Over Time â€“ Area Chart */
export function TransactionVolumeChart({ data }: { data: DailyStat[] }) {
  const [range, setRange] = useState<14 | 30 | 90>(30);
  const sliced = data.slice(-range);

  return (
    <ChartCard
      title="Transaction Volume Over Time"
      subtitle="Daily processed transactions and flagged alerts"
      heightClassName="h-72"
      actions={
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
          {([14, 30, 90] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRange(days)}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium transition-colors',
                range === days ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
              )}
            >
              {days}D
            </button>
          ))}
        </div>
      }
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={sliced} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="volumeFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={COLORS.brand} stopOpacity={0.22} />
              <stop offset="95%" stopColor={COLORS.brand} stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(v: string) => formatDateKey(v)}
            tick={{ fontSize: 11, fill: COLORS.axis }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={(v: number) => formatCompact(v)}
            tick={{ fontSize: 11, fill: COLORS.axis }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={
              <ChartTooltip
                labelFormatter={(l) => formatDateKey(String(l), { month: 'short', day: 'numeric', year: 'numeric' })}
                valueFormatter={(v) => formatNumber(v)}
              />
            }
          />
          <Area
            type="monotone"
            dataKey="totalTransactions"
            name="Total Transactions"
            stroke={COLORS.brand}
            strokeWidth={2}
            fill="url(#volumeFill)"
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
          <Area
            type="monotone"
            dataKey="suspicious"
            name="Suspicious"
            stroke={COLORS.suspicious}
            strokeWidth={1.75}
            fillOpacity={0}
            activeDot={{ r: 3.5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/* 2. Fraud vs Legitimate Transactions â€“ Pie Chart */
export function FraudStatusPieChart({ data }: { data: CategorySlice[] }) {
  const total = data.reduce((acc, s) => acc + s.value, 0);
  const flagged = data.filter((s) => s.name !== 'Legitimate').reduce((acc, s) => acc + s.value, 0);

  return (
    <ChartCard
      title="Fraud vs Legitimate Transactions"
      subtitle="Classification share over the last 30 days"
      heightClassName="h-72"
      footer={
        <div className="grid grid-cols-2 gap-2 text-xs">
          {data.map((slice) => {
            const pct = total ? (slice.value / total) * 100 : 0;
            return (
              <div key={slice.name} className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5">
                <span className="flex items-center gap-1.5 truncate text-slate-600">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: slice.color }} />
                  <span className="truncate">{slice.name}</span>
                </span>
                <span className="num font-semibold text-slate-900">{formatPercent(pct, 2)}</span>
              </div>
            );
          })}
        </div>
      }
    >
      <div className="relative h-full w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="60%"
              outerRadius="84%"
              paddingAngle={2}
              strokeWidth={0}
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              content={
                <ChartTooltip
                  valueFormatter={(v) => `${formatNumber(v)} (${formatPercent(total ? (v / total) * 100 : 0, 2)})`}
                />
              }
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Flagged</span>
          <span className="num text-xl font-semibold text-slate-900">{formatNumber(flagged)}</span>
          <span className="num text-[11px] text-slate-500">{formatPercent(total ? (flagged / total) * 100 : 0, 2)}</span>
        </div>
      </div>
    </ChartCard>
  );
}

/* 3. Fraud Detection Trends â€“ Line Chart */
export function FraudTrendsLineChart({ data }: { data: WeeklyTrendPoint[] }) {
  return (
    <ChartCard title="Fraud Detection Trends" subtitle="Weekly confirmed fraud detections, false positives, and missed cases" heightClassName="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
          <XAxis dataKey="week" tick={{ fontSize: 11, fill: COLORS.axis }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: COLORS.axis }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip valueFormatter={(v) => formatNumber(v)} />} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          <Line
            type="monotone"
            dataKey="detected"
            name="Fraud Detected"
            stroke={COLORS.fraud}
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="falsePositives"
            name="False Positives"
            stroke={COLORS.suspicious}
            strokeWidth={2}
            dot={{ r: 2.5 }}
            activeDot={{ r: 4.5 }}
          />
          <Line
            type="monotone"
            dataKey="missed"
            name="Missed Cases"
            stroke={COLORS.slate}
            strokeWidth={1.75}
            strokeDasharray="4 4"
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/* 4. Transaction Risk Distribution â€“ Bar Chart */
export function RiskDistributionBarChart({ data }: { data: RiskBucket[] }) {
  return (
    <ChartCard
      title="Transaction Risk Distribution"
      subtitle="Volume of scored transactions grouped by risk score band (0â€“100)"
      heightClassName="h-72"
      footer={
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          {(
            [
              ['Low (0â€“29)', RISK_COLORS.low],
              ['Medium (30â€“59)', RISK_COLORS.medium],
              ['High (60â€“89)', RISK_COLORS.high],
              ['Critical (90â€“100)', RISK_COLORS.critical],
            ] as const
          ).map(([label, color]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
              {label}
            </span>
          ))}
        </div>
      }
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
          <XAxis dataKey="range" tick={{ fontSize: 11, fill: COLORS.axis }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(v: number) => formatCompact(v)} tick={{ fontSize: 11, fill: COLORS.axis }} axisLine={false} tickLine={false} />
          <Tooltip
            content={
              <ChartTooltip
                labelFormatter={(l) => `Risk band ${l}`}
                valueFormatter={(v) => `${formatNumber(v)} txns`}
              />
            }
          />
          <Bar dataKey="count" name="Transactions" radius={[4, 4, 0, 0]} maxBarSize={36}>
            {data.map((bucket) => (
              <Cell key={bucket.range} fill={RISK_COLORS[bucket.level]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

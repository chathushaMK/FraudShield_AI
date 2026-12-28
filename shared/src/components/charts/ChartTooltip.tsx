interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  labelFormatter?: (label: string | number) => string;
  valueFormatter?: (value: number, name: string) => string;
}

export default function ChartTooltip({ active, payload, label, labelFormatter, valueFormatter }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const formattedLabel = label !== undefined ? (labelFormatter ? labelFormatter(label) : String(label)) : null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      {formattedLabel && <p className="mb-1.5 font-semibold text-slate-900">{formattedLabel}</p>}
      <ul className="space-y-1">
        {payload.map((entry, idx) => {
          const name = String(entry.name ?? entry.dataKey ?? '');
          const numeric = typeof entry.value === 'number' ? entry.value : Number(entry.value ?? 0);
          const display = valueFormatter ? valueFormatter(numeric, name) : numeric.toLocaleString('en-US');
          return (
            <li key={`${name}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color ?? '#2558eb' }} />
                {name}
              </span>
              <span className="num font-semibold text-slate-900">{display}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

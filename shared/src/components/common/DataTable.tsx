import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { SortDirection } from '@shared/types';
import type { TableDensity } from '@shared/types/settings';
import { cn } from '@shared/utils/cn';
import { Skeleton } from './LoadingState';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  /** Present when the column is sortable */
  sortKey?: string;
  align?: 'left' | 'right' | 'center';
  className?: string;
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  rowKey: (row: T) => string;
  sortBy?: string;
  sortDir?: SortDirection;
  onSort?: (key: string) => void;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  emptyState?: ReactNode;
  density?: TableDensity;
  selectedKey?: string | null;
  skeletonRows?: number;
  caption?: string;
}

const HIDE: Record<NonNullable<Column<unknown>['hideBelow']>, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
};

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;

export default function DataTable<T>({
  columns,
  data,
  rowKey,
  sortBy,
  sortDir,
  onSort,
  onRowClick,
  loading,
  emptyState,
  density = 'comfortable',
  selectedKey,
  skeletonRows = 6,
  caption,
}: DataTableProps<T>) {
  const cellPad = density === 'compact' ? 'px-4 py-2' : 'px-4 py-3';
  const showSkeleton = loading && data.length === 0;

  return (
    <div className="relative">
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70">
              {columns.map((col) => {
                const sortable = Boolean(col.sortKey && onSort);
                const active = sortable && sortBy === col.sortKey;
                const SortIcon = active ? (sortDir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn(
                      'whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500',
                      ALIGN[col.align ?? 'left'],
                      col.hideBelow && HIDE[col.hideBelow],
                    )}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => onSort?.(col.sortKey as string)}
                        className={cn(
                          'inline-flex items-center gap-1 uppercase tracking-wide hover:text-slate-800',
                          active && 'text-slate-800',
                          col.align === 'right' && 'flex-row-reverse',
                        )}
                      >
                        {col.header}
                        <SortIcon className={cn('h-3.5 w-3.5', !active && 'opacity-40')} />
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {showSkeleton &&
              Array.from({ length: skeletonRows }, (_, i) => (
                <tr key={`sk-${i}`}>
                  {columns.map((col) => (
                    <td key={col.key} className={cn(cellPad, col.hideBelow && HIDE[col.hideBelow])}>
                      <Skeleton className="h-4 w-full max-w-[120px]" />
                    </td>
                  ))}
                </tr>
              ))}
            {!showSkeleton &&
              data.map((row) => {
                const key = rowKey(row);
                return (
                  <tr
                    key={key}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      'transition-colors',
                      onRowClick && 'cursor-pointer hover:bg-slate-50',
                      selectedKey === key && 'bg-brand-50/60 hover:bg-brand-50',
                    )}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={cn(cellPad, 'align-middle text-slate-700', ALIGN[col.align ?? 'left'], col.hideBelow && HIDE[col.hideBelow], col.className)}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {!loading && data.length === 0 && emptyState}
      {loading && data.length > 0 && <div className="pointer-events-none absolute inset-0 bg-white/50" aria-hidden />}
    </div>
  );
}

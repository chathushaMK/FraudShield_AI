import { useCallback, useState } from 'react';
import type { SortDirection } from '@shared/types';

/** Shared state for sortable, paginated tables. */
export function useTableState<K extends string>(defaults: { sortBy: K; sortDir?: SortDirection; pageSize?: number }) {
  const [sortBy, setSortBy] = useState<K>(defaults.sortBy);
  const [sortDir, setSortDir] = useState<SortDirection>(defaults.sortDir ?? 'desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(defaults.pageSize ?? 10);

  const toggleSort = useCallback(
    (key: K) => {
      if (key === sortBy) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortBy(key);
        setSortDir('desc');
      }
      setPage(1);
    },
    [sortBy],
  );

  const setPageSize = useCallback((size: number) => {
    setPageSizeState(size);
    setPage(1);
  }, []);

  return { sortBy, sortDir, page, pageSize, setPage, setPageSize, toggleSort };
}

/** Client-side helpers for tables backed by already-loaded arrays. */
export function paginate<T>(rows: T[], page: number, pageSize: number): T[] {
  return rows.slice((page - 1) * pageSize, page * pageSize);
}

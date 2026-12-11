import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBranchStore } from '@/store/branchStore';
import { normalizeApiError } from '@/utils/errors';
import type { TabbedReportData } from '@/utils/inventoryReportNormalizers';

export type TabbedReportFilters = {
  branch_id: string;
  warehouse_id: string;
  product_id?: string;
  supplier_id?: string;
  product_role?: string;
  from_date: string;
  to_date: string;
  include_comparison: boolean;
  comparison_mode: string;
  compare_from_date: string;
  compare_to_date: string;
};

export type TabbedFetchParams = {
  tab: string;
  branch_id?: string;
  warehouse_id?: string;
  product_id?: number | string;
  supplier_id?: number | string;
  product_role?: string;
  from_date?: string;
  to_date?: string;
  page?: number;
  per_page?: number;
  include_aggregates?: boolean;
  include_comparison?: boolean;
  comparison_mode?: string;
  compare_from_date?: string;
  compare_to_date?: string;
};

import { dateToLocalDateString } from '@/utils/dateLocal';

const PER_PAGE = 20;

export function defaultTabbedFilters(): TabbedReportFilters {
  const to = new Date();
  const from = new Date();
  from.setMonth(from.getMonth() - 1);
  const fmt = (d: Date) => dateToLocalDateString(d);
  return {
    branch_id: '',
    warehouse_id: '',
    product_id: '',
    supplier_id: '',
    product_role: '',
    from_date: fmt(from),
    to_date: fmt(to),
    include_comparison: false,
    comparison_mode: 'previous_period',
    compare_from_date: '',
    compare_to_date: '',
  };
}

type Options<TTab extends string> = {
  tab: TTab;
  tabsNeedingDates: TTab[];
  tabsWithComparison?: TTab[];
  initialFilters?: Record<string, string | number | boolean | undefined>;
  fetch: (params: TabbedFetchParams) => Promise<unknown>;
  normalize: (payload: unknown, previous?: TabbedReportData | null) => TabbedReportData;
};

export function useTabbedReport<TTab extends string>({
  tab,
  tabsNeedingDates,
  tabsWithComparison = [],
  initialFilters,
  fetch,
  normalize,
}: Options<TTab>) {
  const viewMode = useBranchStore((s) => s.viewMode);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const [filters, setFilters] = useState<TabbedReportFilters>(() => {
    const base = defaultTabbedFilters();
    if (!initialFilters) return base;
    return {
      ...base,
      branch_id: initialFilters.branch_id != null ? String(initialFilters.branch_id) : base.branch_id,
      warehouse_id: initialFilters.warehouse_id != null ? String(initialFilters.warehouse_id) : base.warehouse_id,
      product_id: initialFilters.product_id != null ? String(initialFilters.product_id) : base.product_id,
      supplier_id: initialFilters.supplier_id != null ? String(initialFilters.supplier_id) : base.supplier_id,
      product_role: initialFilters.product_role != null ? String(initialFilters.product_role) : base.product_role,
      from_date: initialFilters.from_date != null ? String(initialFilters.from_date) : base.from_date,
      to_date: initialFilters.to_date != null ? String(initialFilters.to_date) : base.to_date,
      include_comparison: Boolean(initialFilters.include_comparison ?? base.include_comparison),
      comparison_mode:
        initialFilters.comparison_mode != null ? String(initialFilters.comparison_mode) : base.comparison_mode,
      compare_from_date:
        initialFilters.compare_from_date != null ? String(initialFilters.compare_from_date) : base.compare_from_date,
      compare_to_date:
        initialFilters.compare_to_date != null ? String(initialFilters.compare_to_date) : base.compare_to_date,
    };
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [tableLoading, setTableLoading] = useState(false);
  const [data, setData] = useState<TabbedReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const skipTablePageEffect = useRef(false);
  const fetchRef = useRef(fetch);
  const normalizeRef = useRef(normalize);
  const requestSeqRef = useRef(0);

  useLayoutEffect(() => {
    fetchRef.current = fetch;
    normalizeRef.current = normalize;
  }, [fetch, normalize]);

  useEffect(() => {
    if (initialFilters?.branch_id !== undefined) return;
    if (viewMode === 'global') {
      setFilters((f) => (f.branch_id ? { ...f, branch_id: '' } : f));
    } else if (viewMode === 'branch' && activeBranch?.id) {
      setFilters((f) => (f.branch_id === activeBranch.id ? f : { ...f, branch_id: activeBranch.id }));
    }
  }, [viewMode, activeBranch?.id, initialFilters?.branch_id]);

  const needsDates = tabsNeedingDates.includes(tab);
  const supportsComparison = tabsWithComparison.includes(tab);

  const filtersKey = [
    tab,
    filters.branch_id,
    filters.warehouse_id,
    filters.product_id ?? '',
    filters.supplier_id ?? '',
    filters.product_role ?? '',
    filters.from_date,
    filters.to_date,
    filters.include_comparison,
    filters.comparison_mode,
    filters.compare_from_date,
    filters.compare_to_date,
  ].join('|');

  const buildParams = useCallback(
    (targetPage: number, includeAggregates: boolean): TabbedFetchParams => {
      const params: TabbedFetchParams = {
        tab,
        branch_id: filters.branch_id || undefined,
        warehouse_id: filters.warehouse_id || undefined,
        product_id: filters.product_id ? Number(filters.product_id) || filters.product_id : undefined,
        supplier_id: filters.supplier_id ? Number(filters.supplier_id) || filters.supplier_id : undefined,
        product_role: filters.product_role || undefined,
        page: targetPage,
        per_page: PER_PAGE,
        include_aggregates: includeAggregates,
      };
      if (needsDates) {
        if (filters.from_date) params.from_date = filters.from_date;
        if (filters.to_date) params.to_date = filters.to_date;
      }
      if (supportsComparison && filters.include_comparison) {
        params.include_comparison = true;
        params.comparison_mode = filters.comparison_mode || undefined;
        if (filters.compare_from_date) params.compare_from_date = filters.compare_from_date;
        if (filters.compare_to_date) params.compare_to_date = filters.compare_to_date;
      }
      return params;
    },
    [tab, filters, needsDates, supportsComparison],
  );

  const loadFull = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRef.current(buildParams(1, true));
      if (seq !== requestSeqRef.current) return;
      setData(normalizeRef.current(res));
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(normalizeApiError(err).message);
      setData(null);
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [buildParams]);

  const loadTablePage = useCallback(
    async (targetPage: number) => {
      const seq = ++requestSeqRef.current;
      setTableLoading(true);
      try {
        const res = await fetchRef.current(buildParams(targetPage, false));
        if (seq !== requestSeqRef.current) return;
        setData((prev) => normalizeRef.current(res, prev));
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(normalizeApiError(err).message);
      } finally {
        if (seq === requestSeqRef.current) setTableLoading(false);
      }
    },
    [buildParams],
  );

  const loadFullRef = useRef(loadFull);
  useLayoutEffect(() => {
    loadFullRef.current = loadFull;
  }, [loadFull]);

  useEffect(() => {
    skipTablePageEffect.current = true;
    setPage(1);
    void loadFullRef.current();
  }, [filtersKey]);

  useEffect(() => {
    if (skipTablePageEffect.current) {
      skipTablePageEffect.current = false;
      return;
    }
    if (page <= 1) return;
    void loadTablePage(page);
  }, [page, loadTablePage]);

  const refresh = useCallback(() => loadFull(), [loadFull]);

  return {
    filters,
    setFilters,
    page,
    setPage,
    loading,
    tableLoading,
    data,
    error,
    refresh,
    perPage: PER_PAGE,
    needsDates,
    supportsComparison,
  };
}

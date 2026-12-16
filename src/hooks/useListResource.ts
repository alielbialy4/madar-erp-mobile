import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { ApiEnvelope, ListParams, PaginationMeta } from '@/types/api';
import { extractArray, extractPagination, mergeListRowsById } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import {
  subscribeDomainInvalidation,
  type InvalidatedDomain,
} from '@/services/cache/domainInvalidation';

type Loader<T> = (params: ListParams) => Promise<ApiEnvelope<T[]>>;

type UseListResourceOptions = {
  refreshOnFocus?: boolean;
  invalidateDomains?: InvalidatedDomain[];
  enabled?: boolean;
};

export function useListResource<T>(
  loader: Loader<T>,
  baseParams: ListParams = {},
  options?: UseListResourceOptions,
) {
  const enabled = options?.enabled !== false;
  const [items, setItems] = useState<T[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pageRef = useRef(1);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const hasMountedFocusRef = useRef(false);
  const dirtyRef = useRef(false);

  const stableParams = useMemo(() => JSON.stringify(baseParams), [baseParams]);
  const refreshOnFocus = options?.refreshOnFocus !== false;
  const domainsKey = useMemo(
    () => (options?.invalidateDomains ?? []).join(','),
    [options?.invalidateDomains],
  );

  const load = useCallback(
    async (nextPage = 1, mode: 'replace' | 'append' = 'replace', silent = false) => {
      if (!enabled) {
        setItems([]);
        setPagination(undefined);
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
        setError(null);
        return;
      }
      const isFirstPage = nextPage === 1;
      if (mode === 'replace' && isFirstPage && !silent) {
        setLoading(true);
        setRefreshing(true);
      }
      if (mode === 'append') setLoadingMore(true);
      if (!silent) setError(null);
      try {
        const parsed = JSON.parse(stableParams) as ListParams;
        const params = { ...parsed, page: nextPage, per_page: parsed.per_page ?? 20 };
        const response = await loaderRef.current(params);
        const rows = extractArray<T>(response);
        const meta = extractPagination(response);
        setPagination(meta);
        setItems((current) => (mode === 'append' ? mergeListRowsById(current, rows) : mergeListRowsById([], rows)));
        pageRef.current = nextPage;
        dirtyRef.current = false;
      } catch (err) {
        if (!silent) setError(normalizeApiError(err).message);
      } finally {
        if (mode === 'replace' && isFirstPage && !silent) {
          setLoading(false);
          setRefreshing(false);
        }
        if (mode === 'append') setLoadingMore(false);
      }
    },
    [enabled, stableParams],
  );

  useEffect(() => {
    pageRef.current = 1;
    void load(1, 'replace');
  }, [load]);

  useEffect(() => {
    if (!domainsKey) return undefined;
    const domains = domainsKey.split(',').filter(Boolean) as InvalidatedDomain[];
    return subscribeDomainInvalidation(domains, () => {
      dirtyRef.current = true;
      pageRef.current = 1;
      void load(1, 'replace', true);
    });
  }, [domainsKey, load]);

  useFocusEffect(
    useCallback(() => {
      if (!hasMountedFocusRef.current) {
        hasMountedFocusRef.current = true;
        return undefined;
      }
      if (refreshOnFocus || dirtyRef.current) {
        pageRef.current = 1;
        void load(1, 'replace', true);
      }
      return undefined;
    }, [load, refreshOnFocus]),
  );

  const refresh = useCallback(() => {
    pageRef.current = 1;
    return load(1, 'replace');
  }, [load]);

  const loadMore = useCallback(() => {
    if (loading || loadingMore) return;
    const currentPage = pageRef.current;
    if (pagination?.last_page && currentPage >= pagination.last_page) return;
    void load(currentPage + 1, 'append');
  }, [load, loading, loadingMore, pagination?.last_page]);

  return { items, loading, refreshing, loadingMore, error, pagination, refresh, loadMore };
}

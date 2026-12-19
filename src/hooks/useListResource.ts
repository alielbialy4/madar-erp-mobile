import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { ApiEnvelope, ListParams, PaginationMeta } from '@/types/api';
import { extractArray, extractPagination, mergeListRowsById } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import {
  subscribeDomainInvalidation,
  type InvalidatedDomain,
} from '@/services/cache/domainInvalidation';
import { useNetworkStore } from '@/store/networkStore';
import { useOptionalToast } from '@/components/feedback/AppToast';
import {
  isStaleResponse,
  resolveOfflineManualRefresh,
  resolveRefreshErrorAction,
  resolveRefreshLoadingFlags,
  shouldSkipManualRefresh,
} from './useListResourceGuards';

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
  const toast = useOptionalToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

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
  const isFocusedRef = useRef(true);
  const dirtyRef = useRef(false);
  const hasDataRef = useRef(false);
  hasDataRef.current = items.length > 0;
  const inFlightManualRef = useRef(false);
  const requestSeqRef = useRef(0);

  const stableParams = useMemo(() => JSON.stringify(baseParams), [baseParams]);
  const refreshOnFocus = options?.refreshOnFocus !== false;
  const domainsKey = useMemo(
    () => (options?.invalidateDomains ?? []).join(','),
    [options?.invalidateDomains],
  );

  const load = useCallback(
    async (
      nextPage = 1,
      mode: 'replace' | 'append' = 'replace',
      silent = false,
      manualRefresh = false,
    ) => {
      if (!enabled) {
        requestSeqRef.current += 1;
        setItems([]);
        setPagination(undefined);
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
        setError(null);
        return;
      }

      if (manualRefresh && shouldSkipManualRefresh(inFlightManualRef.current)) {
        return;
      }

      if (manualRefresh && !useNetworkStore.getState().isOnline) {
        const offlineOutcome = resolveOfflineManualRefresh(hasDataRef.current);
        setRefreshing(false);
        setLoading(false);
        if (offlineOutcome.toastMessage) {
          toastRef.current?.show(offlineOutcome.toastMessage, 'warning');
        }
        if (offlineOutcome.errorMessage) {
          setError(offlineOutcome.errorMessage);
        }
        return;
      }

      const seq = ++requestSeqRef.current;
      const isFirstPage = nextPage === 1;
      const flags = resolveRefreshLoadingFlags({
        manualRefresh,
        silent,
        hasData: hasDataRef.current,
        isFirstPage,
        mode,
      });

      if (manualRefresh) inFlightManualRef.current = true;
      if (flags.setLoading) setLoading(true);
      if (flags.setRefreshing) setRefreshing(true);
      if (flags.setLoadingMore) setLoadingMore(true);
      if (!silent) setError(null);

      try {
        const parsed = JSON.parse(stableParams) as ListParams;
        const params = { ...parsed, page: nextPage, per_page: parsed.per_page ?? 20 };
        const response = await loaderRef.current(params);
        if (isStaleResponse(seq, requestSeqRef.current)) return;
        const rows = extractArray<T>(response);
        const meta = extractPagination(response);
        setPagination(meta);
        setItems((current) =>
          mode === 'append' ? mergeListRowsById(current, rows) : mergeListRowsById([], rows),
        );
        setError(null);
        pageRef.current = nextPage;
        dirtyRef.current = false;
      } catch (err) {
        if (isStaleResponse(seq, requestSeqRef.current)) return;
        const msg = normalizeApiError(err).message;
        const outcome = resolveRefreshErrorAction({
          hasData: hasDataRef.current,
          silent,
          message: msg,
        });
        if (outcome.setErrorState) setError(outcome.setErrorState);
        if (outcome.toastMessage) toastRef.current?.error(outcome.toastMessage);
      } finally {
        if (manualRefresh) inFlightManualRef.current = false;
        if (!isStaleResponse(seq, requestSeqRef.current)) {
          if (flags.setLoading) setLoading(false);
          if (flags.setRefreshing) setRefreshing(false);
          if (flags.setLoadingMore) setLoadingMore(false);
        } else if (manualRefresh) {
          setRefreshing(false);
        }
      }
    },
    [enabled, stableParams],
  );

  useEffect(() => {
    pageRef.current = 1;
    void load(1, 'replace', false, false);
  }, [load]);

  useEffect(() => {
    if (!domainsKey) return undefined;
    const domains = domainsKey.split(',').filter(Boolean) as InvalidatedDomain[];
    return subscribeDomainInvalidation(domains, () => {
      dirtyRef.current = true;
      // PERF-010: Defer domain-invalidation refetches while screen is blurred;
      // useFocusEffect reloads automatically when the screen regains focus.
      if (!isFocusedRef.current) return;
      pageRef.current = 1;
      void load(1, 'replace', true, false);
    });
  }, [domainsKey, load]);

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      if (!hasMountedFocusRef.current) {
        hasMountedFocusRef.current = true;
        return () => {
          isFocusedRef.current = false;
        };
      }
      if (refreshOnFocus || dirtyRef.current) {
        pageRef.current = 1;
        void load(1, 'replace', true, false);
      }
      return () => {
        isFocusedRef.current = false;
      };
    }, [load, refreshOnFocus]),
  );

  const refresh = useCallback(() => {
    pageRef.current = 1;
    return load(1, 'replace', false, true);
  }, [load]);

  const loadMore = useCallback(() => {
    if (loading || loadingMore) return;
    const currentPage = pageRef.current;
    if (pagination?.last_page && currentPage >= pagination.last_page) return;
    void load(currentPage + 1, 'append', false, false);
  }, [load, loading, loadingMore, pagination?.last_page]);

  return { items, loading, refreshing, loadingMore, error, pagination, refresh, loadMore };
}

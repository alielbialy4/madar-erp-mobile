import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { ApiEnvelope } from '@/types/api';
import { extractData } from '@/utils/data';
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
  shouldSkipManualRefresh,
} from './useListResourceGuards';

type UseAsyncResourceOptions = {
  refreshOnFocus?: boolean;
  invalidateDomains?: readonly InvalidatedDomain[];
};

export function useAsyncResource<T>(
  loader: () => Promise<ApiEnvelope<T>>,
  options?: UseAsyncResourceOptions,
) {
  const toast = useOptionalToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const [data, setData] = useState<T | undefined>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasFocusedOnceRef = useRef(false);
  const isFocusedRef = useRef(true);
  const dirtyRef = useRef(false);
  const hasDataRef = useRef(false);
  hasDataRef.current = data !== undefined;
  const inFlightManualRef = useRef(false);
  const requestSeqRef = useRef(0);
  const refreshOnFocus = options?.refreshOnFocus === true;
  const domainsKey = (options?.invalidateDomains ?? []).join(',');

  const load = useCallback(
    async (isRefresh = false, silent = false) => {
      if (isRefresh && !silent && shouldSkipManualRefresh(inFlightManualRef.current)) {
        return;
      }

      if (isRefresh && !silent && !useNetworkStore.getState().isOnline) {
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
      const isManual = isRefresh && !silent;
      if (isManual) inFlightManualRef.current = true;
      if (isManual) {
        setRefreshing(true);
        if (!hasDataRef.current) setLoading(true);
      } else if (!silent) {
        setLoading(true);
      }
      if (!silent) setError(null);

      try {
        const response = await loader();
        if (isStaleResponse(seq, requestSeqRef.current)) return;
        setData(extractData<T>(response));
        setError(null);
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
        if (isManual) inFlightManualRef.current = false;
        if (!isStaleResponse(seq, requestSeqRef.current)) {
          setLoading(false);
          setRefreshing(false);
        } else if (isManual) {
          setRefreshing(false);
        }
      }
    },
    [loader],
  );

  useEffect(() => {
    void load(false, false);
  }, [load]);

  const reload = useCallback(() => load(false, false), [load]);
  const refresh = useCallback(() => load(true, false), [load]);
  const silentRefresh = useCallback(() => load(true, true), [load]);
  const silentRefreshRef = useRef(silentRefresh);
  silentRefreshRef.current = silentRefresh;

  useEffect(() => {
    if (!domainsKey) return undefined;
    const list = domainsKey.split(',').filter(Boolean) as InvalidatedDomain[];
    return subscribeDomainInvalidation(list, () => {
      dirtyRef.current = true;
      // PERF-010: Defer background refetches while blurred until screen regains focus.
      if (!isFocusedRef.current) return;
      void silentRefreshRef.current();
    });
  }, [domainsKey]);

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      if (!hasFocusedOnceRef.current) {
        hasFocusedOnceRef.current = true;
        return () => {
          isFocusedRef.current = false;
        };
      }
      if (refreshOnFocus || dirtyRef.current) {
        void silentRefreshRef.current();
      }
      return () => {
        isFocusedRef.current = false;
      };
    }, [refreshOnFocus]),
  );

  return { data, loading, refreshing, error, reload, refresh };
}

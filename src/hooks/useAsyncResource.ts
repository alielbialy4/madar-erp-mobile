import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { ApiEnvelope } from '@/types/api';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import {
  subscribeDomainInvalidation,
  type InvalidatedDomain,
} from '@/services/cache/domainInvalidation';

type UseAsyncResourceOptions = {
  refreshOnFocus?: boolean;
  invalidateDomains?: readonly InvalidatedDomain[];
};

export function useAsyncResource<T>(
  loader: () => Promise<ApiEnvelope<T>>,
  options?: UseAsyncResourceOptions,
) {
  const [data, setData] = useState<T | undefined>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasFocusedOnceRef = useRef(false);
  const refreshOnFocus = options?.refreshOnFocus === true;
  const domainsKey = (options?.invalidateDomains ?? []).join(',');

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const response = await loader();
      setData(extractData<T>(response));
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loader]);

  useEffect(() => {
    void load(false);
  }, [load]);

  const reload = useCallback(() => load(false), [load]);
  const refresh = useCallback(() => load(true), [load]);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!domainsKey) return undefined;
    const list = domainsKey.split(',').filter(Boolean) as InvalidatedDomain[];
    return subscribeDomainInvalidation(list, () => {
      void refreshRef.current();
    });
  }, [domainsKey]);

  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnceRef.current) {
        hasFocusedOnceRef.current = true;
        return undefined;
      }
      if (refreshOnFocus) {
        void refreshRef.current();
      }
      return undefined;
    }, [refreshOnFocus]),
  );

  return { data, loading, refreshing, error, reload, refresh };
}

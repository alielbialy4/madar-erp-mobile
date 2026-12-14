import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiEnvelope } from '@/types/api';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';

export function useAsyncResource<T>(loader: () => Promise<ApiEnvelope<T>>) {
  const [data, setData] = useState<T | undefined>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(
    async (refresh = false) => {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const response = await loader();
        if (!mountedRef.current) return;
        setData(extractData<T>(response));
      } catch (err) {
        if (!mountedRef.current) return;
        setError(normalizeApiError(err).message);
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [loader],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const reload = useCallback(() => load(false), [load]);
  const refresh = useCallback(() => load(true), [load]);

  return { data, loading, refreshing, error, reload, refresh };
}

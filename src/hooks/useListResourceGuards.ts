export const OFFLINE_REFRESH_PRESERVED_MESSAGE =
  'لا يوجد اتصال بالخادم — يتم عرض البيانات المحفوظة.';

export const OFFLINE_REFRESH_EMPTY_MESSAGE =
  'لا يوجد اتصال بالخادم — تعذر تحديث البيانات.';

export const DEFAULT_TOAST_DEDUPE_WINDOW_MS = 2500;

export function shouldSkipManualRefresh(inFlightManual: boolean): boolean {
  return inFlightManual;
}

export function isStaleResponse(requestSeq: number, latestSeq: number): boolean {
  return requestSeq !== latestSeq;
}

export function resolveRefreshLoadingFlags(params: {
  manualRefresh: boolean;
  silent: boolean;
  hasData: boolean;
  isFirstPage: boolean;
  mode: 'replace' | 'append';
}): {
  setLoading: boolean;
  setRefreshing: boolean;
  setLoadingMore: boolean;
} {
  if (params.mode === 'append') {
    return { setLoading: false, setRefreshing: false, setLoadingMore: true };
  }
  if (params.silent) {
    return { setLoading: false, setRefreshing: false, setLoadingMore: false };
  }
  if (params.manualRefresh) {
    // Keep existing visible rows mounted during pull-to-refresh instead of flashing a skeleton.
    // When empty (e.g. retrying from an error state), activate loading so retry shows progress.
    return {
      setLoading: !params.hasData,
      setRefreshing: true,
      setLoadingMore: false,
    };
  }
  if (params.isFirstPage) {
    return { setLoading: true, setRefreshing: false, setLoadingMore: false };
  }
  return { setLoading: false, setRefreshing: false, setLoadingMore: false };
}

export function resolveOfflineManualRefresh(hasData: boolean): {
  shouldFetch: false;
  preserveData: boolean;
  toastMessage: string | null;
  errorMessage: string | null;
} {
  if (hasData) {
    return {
      shouldFetch: false,
      preserveData: true,
      toastMessage: OFFLINE_REFRESH_PRESERVED_MESSAGE,
      errorMessage: null,
    };
  }
  return {
    shouldFetch: false,
    preserveData: false,
    toastMessage: null,
    errorMessage: OFFLINE_REFRESH_EMPTY_MESSAGE,
  };
}

export function resolveRefreshErrorAction(params: {
  hasData: boolean;
  silent: boolean;
  message: string;
}): {
  setErrorState: string | null;
  toastMessage: string | null;
  preserveData: boolean;
} {
  if (params.hasData) {
    return {
      setErrorState: null,
      toastMessage: params.silent ? null : params.message,
      preserveData: true,
    };
  }
  return {
    setErrorState: params.silent ? null : params.message,
    toastMessage: null,
    preserveData: false,
  };
}

/**
 * Deduplicates identical toast messages within `windowMs` so repeated network or
 * validation failures do not flood the overlay or fire duplicate haptics.
 */
export function shouldDedupeToast(
  lastShownMap: Map<string, number>,
  key: string,
  nowMs: number,
  windowMs = DEFAULT_TOAST_DEDUPE_WINDOW_MS,
): boolean {
  const prev = lastShownMap.get(key);
  if (prev != null && nowMs - prev < windowMs) {
    return true;
  }
  lastShownMap.set(key, nowMs);
  if (lastShownMap.size > 40) {
    for (const [entryKey, ts] of lastShownMap.entries()) {
      if (nowMs - ts >= windowMs) {
        lastShownMap.delete(entryKey);
      }
    }
  }
  return false;
}

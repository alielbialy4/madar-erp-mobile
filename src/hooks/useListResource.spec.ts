import assert from 'node:assert/strict';
import {
  DEFAULT_TOAST_DEDUPE_WINDOW_MS,
  OFFLINE_REFRESH_EMPTY_MESSAGE,
  OFFLINE_REFRESH_PRESERVED_MESSAGE,
  isStaleResponse,
  resolveOfflineManualRefresh,
  resolveRefreshErrorAction,
  resolveRefreshLoadingFlags,
  shouldDedupeToast,
  shouldSkipManualRefresh,
} from './useListResourceGuards';

// 1. Concurrent manual refresh deduplication
assert.equal(shouldSkipManualRefresh(false), false);
assert.equal(shouldSkipManualRefresh(true), true);

// 2. Stale out-of-order response protection
assert.equal(isStaleResponse(1, 2), true);
assert.equal(isStaleResponse(2, 2), false);
assert.equal(isStaleResponse(3, 5), true);

// 3. Loading flag resolution preserves visible rows on pull-to-refresh
assert.deepEqual(
  resolveRefreshLoadingFlags({
    manualRefresh: true,
    silent: false,
    hasData: true,
    isFirstPage: true,
    mode: 'replace',
  }),
  { setLoading: false, setRefreshing: true, setLoadingMore: false },
);

// Retrying when empty activates loading + refreshing so retry feedback is visible
assert.deepEqual(
  resolveRefreshLoadingFlags({
    manualRefresh: true,
    silent: false,
    hasData: false,
    isFirstPage: true,
    mode: 'replace',
  }),
  { setLoading: true, setRefreshing: true, setLoadingMore: false },
);

// Initial load sets loading without activating pull-to-refresh spinner
assert.deepEqual(
  resolveRefreshLoadingFlags({
    manualRefresh: false,
    silent: false,
    hasData: false,
    isFirstPage: true,
    mode: 'replace',
  }),
  { setLoading: true, setRefreshing: false, setLoadingMore: false },
);

// Silent background focus refresh touches neither spinner nor skeleton
assert.deepEqual(
  resolveRefreshLoadingFlags({
    manualRefresh: false,
    silent: true,
    hasData: true,
    isFirstPage: true,
    mode: 'replace',
  }),
  { setLoading: false, setRefreshing: false, setLoadingMore: false },
);

// Pagination append sets only loadingMore
assert.deepEqual(
  resolveRefreshLoadingFlags({
    manualRefresh: false,
    silent: false,
    hasData: true,
    isFirstPage: false,
    mode: 'append',
  }),
  { setLoading: false, setRefreshing: false, setLoadingMore: true },
);

// 4. Offline pull-to-refresh preserves visible data & emits truthful Arabic warning
assert.deepEqual(resolveOfflineManualRefresh(true), {
  shouldFetch: false,
  preserveData: true,
  toastMessage: OFFLINE_REFRESH_PRESERVED_MESSAGE,
  errorMessage: null,
});

assert.deepEqual(resolveOfflineManualRefresh(false), {
  shouldFetch: false,
  preserveData: false,
  toastMessage: null,
  errorMessage: OFFLINE_REFRESH_EMPTY_MESSAGE,
});

// 5. Transient refresh failure preserves existing data & surfaces toast instead of wiping screen
assert.deepEqual(
  resolveRefreshErrorAction({
    hasData: true,
    silent: false,
    message: 'تعذر الاتصال بالخادم',
  }),
  {
    setErrorState: null,
    toastMessage: 'تعذر الاتصال بالخادم',
    preserveData: true,
  },
);

// Silent background error with existing data does not disrupt operator
assert.deepEqual(
  resolveRefreshErrorAction({
    hasData: true,
    silent: true,
    message: 'تعذر الاتصال بالخادم',
  }),
  {
    setErrorState: null,
    toastMessage: null,
    preserveData: true,
  },
);

// Error when no data exists renders inline error state
assert.deepEqual(
  resolveRefreshErrorAction({
    hasData: false,
    silent: false,
    message: 'تعذر الاتصال بالخادم',
  }),
  {
    setErrorState: 'تعذر الاتصال بالخادم',
    toastMessage: null,
    preserveData: false,
  },
);

// 6. Toast deduplication within 2.5s window
const map = new Map<string, number>();
assert.equal(shouldDedupeToast(map, 'error:timeout', 1000), false);
assert.equal(shouldDedupeToast(map, 'error:timeout', 2200), true);
assert.equal(shouldDedupeToast(map, 'warning:timeout', 2200), false);
assert.equal(
  shouldDedupeToast(map, 'error:timeout', 1000 + DEFAULT_TOAST_DEDUPE_WINDOW_MS),
  false,
);

// Map stays bounded when many distinct keys expire
for (let i = 0; i < 45; i += 1) {
  shouldDedupeToast(map, `info:msg-${i}`, 1000 + i);
}
shouldDedupeToast(map, 'info:fresh', 10000);
assert.ok(map.size <= 5, `expected stale keys pruned, got size=${map.size}`);

console.log('useListResource.spec.ts: PASS');

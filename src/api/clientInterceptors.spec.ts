import assert from 'node:assert/strict';
import Module from 'node:module';

// Minimal in-memory storage & RN/Expo shims so production client.ts & stores run in Node.
const secureStore = new Map<string, string>();
const asyncStore = new Map<string, string>();
const mockI18n = { language: 'ar', isInitialized: true };

const originalLoad = (Module as unknown as { _load: (...args: unknown[]) => unknown })._load;
(Module as unknown as { _load: (...args: unknown[]) => unknown })._load = function (
  request: string,
  parent: unknown,
  isMain: boolean,
) {
  if (request === 'react-native') {
    return {
      Platform: { OS: 'ios' },
      I18nManager: { isRTL: true },
    };
  }
  if (request === 'expo-secure-store') {
    return {
      getItemAsync: async (k: string) => secureStore.get(k) ?? null,
      setItemAsync: async (k: string, v: string) => {
        secureStore.set(k, v);
      },
      deleteItemAsync: async (k: string) => {
        secureStore.delete(k);
      },
    };
  }
  if (request === '@react-native-async-storage/async-storage') {
    return {
      __esModule: true,
      default: {
        getItem: async (k: string) => asyncStore.get(k) ?? null,
        setItem: async (k: string, v: string) => {
          asyncStore.set(k, v);
        },
        removeItem: async (k: string) => {
          asyncStore.delete(k);
        },
        getAllKeys: async () => Array.from(asyncStore.keys()),
        multiRemove: async (keys: string[]) => {
          for (const k of keys) asyncStore.delete(k);
        },
      },
    };
  }
  if (request === '@/i18n' || request.endsWith('/i18n') || request.endsWith('/i18n/index.ts')) {
    return { __esModule: true, default: mockI18n, i18n: mockI18n };
  }
  return originalLoad.call(this, request, parent, isMain);
};

async function run() {
  const { apiClient, putMultipart, setUnauthorizedHandler, StaleContextError, CommittedMutationContextError, MutationOutcomeUnknownContextError } = await import('./client');
  const { shiftsAPI } = await import('./shifts');
  const { storageKeys } = await import('@/services/storage/keys');
  const { activateSessionCredentials, advanceBranchGeneration, beginSessionTransition, completeBranchContextTransition, getBranchGeneration } = await import('@/services/session/generation');

  let unauthorizedCalls = 0;
  setUnauthorizedHandler(() => {
    unauthorizedCalls += 1;
  });

  // Helper to set active session & branch in storage
  const setSession = (token: string | null, tenantSlug: string | null, branchId: string | null, viewMode: 'branch' | 'global' = 'branch') => {
    const generation = beginSessionTransition();
    if (token) activateSessionCredentials(generation);
    advanceBranchGeneration();
    completeBranchContextTransition(getBranchGeneration());
    if (token) {
      secureStore.set(storageKeys.authSession, JSON.stringify({ token, tenant_slug: tenantSlug, user: { id: 1 } }));
    } else {
      secureStore.delete(storageKeys.authSession);
    }
    if (tenantSlug) asyncStore.set(storageKeys.tenantSlug, JSON.stringify(tenantSlug));
    else asyncStore.delete(storageKeys.tenantSlug);

    asyncStore.set(storageKeys.branchViewMode, JSON.stringify(viewMode));
    if (branchId) asyncStore.set(storageKeys.activeBranch, JSON.stringify({ id: branchId, name: branchId }));
    else asyncStore.delete(storageKeys.activeBranch);
  };

  const setBranch = (branchId: string | null, viewMode: 'branch' | 'global' = 'branch') => {
    advanceBranchGeneration();
    completeBranchContextTransition(getBranchGeneration());
    asyncStore.set(storageKeys.branchViewMode, JSON.stringify(viewMode));
    if (branchId) asyncStore.set(storageKeys.activeBranch, JSON.stringify({ id: branchId, name: branchId }));
    else asyncStore.delete(storageKeys.activeBranch);
  };

  // 4A: Stale HTTP 401 from Session A after Session B logged in must NOT trigger unauthorizedHandler
  setSession('token-A', 'tenant-1', 'branch-1');
  apiClient.defaults.adapter = async (config) => {
    // Simulate Session A logging out and Session B logging in while request A is in flight
    setSession('token-B', 'tenant-1', 'branch-1');
    const err = Object.assign(new Error('Unauthorized'), {
      isAxiosError: true,
      config,
      response: { status: 401, data: { message: 'Unauthenticated' }, headers: {}, config },
    });
    throw err;
  };
  await assert.rejects(() => apiClient.get('/products'));
  assert.equal(unauthorizedCalls, 0, 'Stale 401 from Session A must not log out Session B');

  // Same token reused across a new login still has a new session generation.
  setSession('reused-token', 'tenant-1', 'branch-1');
  apiClient.defaults.adapter = async (config) => {
    const generation = beginSessionTransition();
    activateSessionCredentials(generation);
    const err = Object.assign(new Error('Unauthorized'), {
      isAxiosError: true,
      config,
      response: { status: 401, data: { message: 'Unauthenticated' }, headers: {}, config },
    });
    throw err;
  };
  await assert.rejects(() => apiClient.get('/products'));
  assert.equal(unauthorizedCalls, 0, 'A delayed 401 must not invalidate a later session that reused the same token');

  // Current session 401 MUST trigger unauthorizedHandler
  apiClient.defaults.adapter = async (config) => {
    const err = Object.assign(new Error('Unauthorized'), {
      isAxiosError: true,
      config,
      response: { status: 401, data: { message: 'Unauthenticated' }, headers: {}, config },
    });
    throw err;
  };
  await assert.rejects(() => apiClient.get('/products'));
  assert.equal(unauthorizedCalls, 1, 'Current session 401 must trigger unauthorizedHandler');

  let concurrentInvalidations = 0;
  let unauthorizedResponses = 0;
  let releaseUnauthorizedHandler!: () => void;
  let bothUnauthorizedResponses!: () => void;
  const unauthorizedHandlerGate = new Promise<void>((resolve) => { releaseUnauthorizedHandler = resolve; });
  const bothUnauthorizedGate = new Promise<void>((resolve) => { bothUnauthorizedResponses = resolve; });
  setUnauthorizedHandler(async () => {
    concurrentInvalidations += 1;
    await unauthorizedHandlerGate;
  });
  apiClient.defaults.adapter = async (config) => {
    unauthorizedResponses += 1;
    if (unauthorizedResponses === 2) bothUnauthorizedResponses();
    const err = Object.assign(new Error('Unauthorized'), {
      isAxiosError: true,
      config,
      response: { status: 401, data: { message: 'Unauthenticated' }, headers: {}, config },
    });
    throw err;
  };
  const concurrent401Requests = Promise.allSettled([apiClient.get('/products'), apiClient.get('/customers')]);
  await bothUnauthorizedGate;
  releaseUnauthorizedHandler();
  await concurrent401Requests;
  assert.equal(concurrentInvalidations, 1, 'Concurrent 401s from one generation must trigger one invalidation');

  // 4B: Branch context switches (Branch A -> Branch B, Branch A -> Global, Global -> Branch A)
  setSession('token-B', 'tenant-1', 'branch-A', 'branch');
  apiClient.defaults.adapter = async (config) => {
    setSession('token-B', 'tenant-1', 'branch-B', 'branch');
    return { data: { status: 'success', data: [] }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await assert.rejects(
    () => apiClient.get('/products'),
    (err: unknown) => err instanceof StaleContextError,
    'Implicit GET must reject when branch switches A -> B mid-flight',
  );

  // A -> B -> A must still be stale even though the branch identifier returns to A.
  setSession('token-B', 'tenant-1', 'branch-A', 'branch');
  apiClient.defaults.adapter = async (config) => {
    setBranch('branch-B', 'branch');
    setBranch('branch-A', 'branch');
    return { data: { status: 'success', data: [] }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await assert.rejects(
    () => apiClient.get('/products'),
    (err: unknown) => err instanceof StaleContextError,
    'A -> B -> A must be fenced by branch generation, even when final branch ID is unchanged',
  );

  // Branch A -> Global View
  setSession('token-B', 'tenant-1', 'branch-A', 'branch');
  apiClient.defaults.adapter = async (config) => {
    setSession('token-B', 'tenant-1', null, 'global');
    return { data: { status: 'success', data: [] }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await assert.rejects(
    () => apiClient.get('/products'),
    (err: unknown) => err instanceof StaleContextError,
    'Implicit GET must reject when switching Branch A -> Global View mid-flight',
  );

  // Explicit target-branch request while in Global View must NOT be rejected
  setSession('token-B', 'tenant-1', null, 'global');
  apiClient.defaults.adapter = async (config) => {
    return { data: { status: 'success', data: { ok: true } }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const explicitRes = await apiClient.get('/products', { params: { branch_id: 'branch-B' } });
  assert.equal(explicitRes.status, 200);

  let openShiftRequest: { url?: string; data?: unknown; branchHeader?: string | null } | null = null;
  apiClient.defaults.adapter = async (config) => {
    const headers = config.headers as unknown as { get?: (key: string) => string | undefined; 'X-Branch-Id'?: string };
    openShiftRequest = {
      url: config.url,
      data: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
      branchHeader: headers.get?.('X-Branch-Id') ?? headers['X-Branch-Id'] ?? null,
    };
    return { data: { status: 'success', data: { id: 'shift-1' } }, status: 201, statusText: 'Created', headers: {}, config };
  };
  await shiftsAPI.open({ vault_id: 'vault-1', starting_cash: 0 }, 'branch-B');
  assert.equal(openShiftRequest?.url, '/shifts/open');
  assert.equal(openShiftRequest?.branchHeader, 'branch-B', 'Shift opening must carry its explicit authorized branch scope in global view');
  assert.equal((openShiftRequest?.data as { branch_id?: string } | undefined)?.branch_id, 'branch-B');

  setSession('token-B', 'tenant-1', null, 'global');
  apiClient.defaults.adapter = async (config) => {
    setBranch('branch-A', 'branch');
    return { data: { status: 'success', data: { ok: true } }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await assert.rejects(
    () => apiClient.get('/products', { params: { branch_id: 'branch-B' } }),
    (err: unknown) => err instanceof StaleContextError,
    'An authorized explicit-branch result must be fenced when the presentation context changes',
  );

  // A global branch switch must not inherit the old X-Branch-Id header.
  setSession('token-B', 'tenant-1', 'branch-A', 'branch');
  let globalSwitchBranchHeader: string | null = null;
  apiClient.defaults.adapter = async (config) => {
    const headers = config.headers as unknown as { get?: (key: string) => string | undefined; 'X-Branch-Id'?: string };
    globalSwitchBranchHeader = headers.get?.('X-Branch-Id') ?? headers['X-Branch-Id'] ?? null;
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await apiClient.put('/auth/current-branch', { branch_id: null });
  assert.equal(globalSwitchBranchHeader, null, 'Switching to global view must not send the previous branch header');

  // 4C: Financial mutation (POST) must NOT be rejected with StaleContextError if UI branch changes mid-flight
  setSession('token-B', 'tenant-1', 'branch-A', 'branch');
  apiClient.defaults.adapter = async (config) => {
    setBranch('branch-B', 'branch');
    return { data: { status: 'success', data: { sale_id: 555 } }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await assert.rejects(
    () => apiClient.post('/pos/sales', { total: 100 }),
    (err: unknown) => err instanceof CommittedMutationContextError && err.committed && err.transactionId === 555,
    'A committed mutation acknowledgement must be preserved and fenced from a different branch UI',
  );

  setSession('token-B', 'tenant-1', 'branch-A', 'branch');
  apiClient.defaults.adapter = async (config) => {
    setBranch('branch-B', 'branch');
    return { data: { status: 'error', message: 'Insufficient stock' }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await assert.rejects(
    () => apiClient.post('/pos/sales', { total: 100 }),
    (err: unknown) => err instanceof StaleContextError && !(err instanceof CommittedMutationContextError),
    'A business error in a 2xx envelope must not be represented as committed',
  );

  setSession('token-B', 'tenant-1', 'branch-A', 'branch');
  apiClient.defaults.adapter = async (config) => {
    setBranch('branch-B', 'branch');
    return { data: { message: 'legacy acknowledgement without status', data: { id: 556 } }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await assert.rejects(
    () => apiClient.post('/expenses', { amount: 10 }),
    (err: unknown) => err instanceof MutationOutcomeUnknownContextError && !err.committed && err.transactionId === 556,
    'A stale mutation without an explicit success envelope must remain outcome-unknown',
  );

  // 4F: putMultipart must NOT duplicate _method on RN-style _parts FormData
  const rnFormData = {
    _parts: [['_method', 'PUT'], ['name', 'Latte']],
    append(k: string, v: unknown) {
      this._parts.push([k, String(v)]);
    },
  };
  apiClient.defaults.adapter = async (config) => ({
    data: { status: 'success', data: {} },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  });
  await putMultipart('/products/1', rnFormData as unknown as FormData);
  const methodCount = rnFormData._parts.filter(([k]) => k === '_method').length;
  assert.equal(methodCount, 1, 'putMultipart must not append duplicate _method');

  const incorrectOverride = {
    _parts: [['_method', 'PATCH'], ['name', 'Latte'], ['_method', 'POST'], ['enabled', false], ['quantity', 0]],
    append(k: string, v: unknown) { this._parts.push([k, String(v)]); },
  };
  await putMultipart('/products/1', incorrectOverride as unknown as FormData);
  assert.equal(incorrectOverride._parts.filter(([k]) => k === '_method').length, 1);
  assert.equal(incorrectOverride._parts.find(([k]) => k === '_method')?.[1], 'PUT');
  assert.deepEqual(incorrectOverride._parts.slice(1).map(([, v]) => v), ['Latte', false, 0], 'Other form fields must remain untouched');

  const webFormData = new FormData();
  webFormData.append('_method', 'POST');
  webFormData.append('_method', 'PATCH');
  webFormData.append('label', 'x');
  webFormData.append('flag', 'false');
  webFormData.append('zero', '0');
  webFormData.append('file', new Blob(['synthetic-file']), 'synthetic.txt');
  apiClient.defaults.adapter = async (config) => {
    assert.equal((config.data as FormData).getAll('_method').length, 1);
    assert.equal((config.data as FormData).get('_method'), 'PUT');
    assert.equal((config.data as FormData).get('flag'), 'false');
    assert.equal((config.data as FormData).get('zero'), '0');
    assert.equal(((config.data as FormData).get('file') as File)?.name, 'synthetic.txt');
    return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
  };
  await putMultipart('/products/1', webFormData);
  await putMultipart('/products/1', webFormData);
  assert.equal(webFormData.getAll('_method').length, 1, 'Repeated multipart PUT must keep exactly one override');

  // 4G: Locale header reflects ar, en, fr
  for (const lang of ['ar', 'en', 'fr'] as const) {
    mockI18n.language = lang;
    let seenLang: unknown;
    apiClient.defaults.adapter = async (config) => {
      seenLang = config.headers?.['Accept-Language'];
      return { data: { status: 'success', data: {} }, status: 200, statusText: 'OK', headers: {}, config };
    };
    await apiClient.get('/branches');
    assert.equal(seenLang, lang, `Accept-Language must be ${lang}`);
  }

  console.log('clientInterceptors.spec.ts: OK');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

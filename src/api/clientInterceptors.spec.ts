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
  const { apiClient, putMultipart, setUnauthorizedHandler, StaleContextError } = await import('./client');
  const { storageKeys } = await import('@/services/storage/keys');

  let unauthorizedCalls = 0;
  setUnauthorizedHandler(() => {
    unauthorizedCalls += 1;
  });

  // Helper to set active session & branch in storage
  const setSession = (token: string | null, tenantSlug: string | null, branchId: string | null, viewMode: 'branch' | 'global' = 'branch') => {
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
    setSession('token-B', 'tenant-1', 'branch-A', 'branch');
    return { data: { status: 'success', data: { ok: true } }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const explicitRes = await apiClient.get('/products', { params: { branch_id: 'branch-B' } });
  assert.equal(explicitRes.status, 200);

  // 4C: Financial mutation (POST) must NOT be rejected with StaleContextError if UI branch changes mid-flight
  setSession('token-B', 'tenant-1', 'branch-A', 'branch');
  apiClient.defaults.adapter = async (config) => {
    setSession('token-B', 'tenant-1', 'branch-B', 'branch');
    return { data: { status: 'success', data: { sale_id: 555 } }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const saleRes = await apiClient.post('/pos/sales', { total: 100 });
  assert.equal((saleRes.data as { data: { sale_id: number } }).data.sale_id, 555);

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

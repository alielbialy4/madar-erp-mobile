/**
 * MADAR DIAMOND regression suite covering:
 * - DEF-PRINT-PERSIST-001: printer profiles, branch bindings, server printer maps & kitchen routing survive logout/401
 * - PERF-009: localPromotionEngine early-return preserves exact decimal subtotal
 */
import assert from 'node:assert/strict';
import Module from 'node:module';

(globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;

const kv = new Map<string, string>();
const secureKv = new Map<string, string>();
let secureGetCount = 0;

const origLoad = (Module as unknown as { _load: (...a: unknown[]) => unknown })._load;
(Module as unknown as { _load: (...a: unknown[]) => unknown })._load = function (
  request: string,
  parent: unknown,
  isMain: boolean,
) {
  if (request === '@react-native-async-storage/async-storage') {
    const api = {
      getItem: async (k: string) => kv.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        kv.set(k, v);
      },
      removeItem: async (k: string) => {
        kv.delete(k);
      },
      getAllKeys: async () => [...kv.keys()],
      multiRemove: async (keys: string[]) => {
        keys.forEach((k) => kv.delete(k));
      },
    };
    return { __esModule: true, default: api, ...api };
  }
  if (request === 'react-native') {
    return {
      Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default },
      AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) },
    };
  }
  if (request === 'expo-secure-store') {
    return {
      getItemAsync: async (k: string) => {
        secureGetCount += 1;
        return secureKv.get(k) ?? null;
      },
      setItemAsync: async (k: string, v: string) => {
        secureKv.set(k, v);
      },
      deleteItemAsync: async (k: string) => {
        secureKv.delete(k);
      },
    };
  }
  if (request === '@react-native-community/netinfo') {
    const api = {
      addEventListener: () => () => {},
      fetch: async () => ({ isConnected: true, isInternetReachable: true }),
    };
    return { __esModule: true, default: api, ...api };
  }
  if (request === 'expo-file-system' || request === 'expo-file-system/legacy') {
    return {
      __esModule: true,
      cacheDirectory: '/tmp/',
      documentDirectory: '/tmp/',
      readAsStringAsync: async () => '',
      writeAsStringAsync: async () => {},
      deleteAsync: async () => {},
      getInfoAsync: async () => ({ exists: false }),
    };
  }
  if (request === 'expo-constants') {
    return { __esModule: true, default: { expoConfig: { extra: {} } } };
  }
  if (request === 'expo' || request === 'expo-modules-core') {
    return { __esModule: true, requireOptionalNativeModule: () => null, requireNativeModule: () => ({}) };
  }
  if (request === 'expo-print') {
    return { __esModule: true, printAsync: async () => {} };
  }
  if (request === '@expo/vector-icons/MaterialIcons') {
    const glyphMap: Record<string, number> = {
      inbox: 1,
      print: 2,
      'error-outline': 3,
      'check-circle': 4,
      cancel: 5,
      info: 6,
      circle: 7,
      dashboard: 8,
    };
    const MockIcon = () => null;
    (MockIcon as unknown as { glyphMap: Record<string, number> }).glyphMap = glyphMap;
    return { __esModule: true, default: MockIcon };
  }
  return origLoad.call(this, request, parent, isMain);
};

async function main() {
  const { isPreservedStorageKey, clearPersistedAppData } = await import(
    '@/services/session/clearLocalSessionData'
  );
  const { storageKeys } = await import('@/services/storage/keys');
  const { evaluateLocalCartPromotions } = await import('@/services/pos/localPromotionEngine');

  // 1. DEF-PRINT-PERSIST-001: Device printer config keys MUST survive logout/401
  assert.equal(isPreservedStorageKey(storageKeys.printerProfiles), true);
  assert.equal(isPreservedStorageKey(storageKeys.kitchenRoutingRules), true);
  assert.equal(isPreservedStorageKey('madar.print.branch_binding.branch-1'), true);
  assert.equal(isPreservedStorageKey('madar.print.server_printer_map.branch-1'), true);
  assert.equal(isPreservedStorageKey('madar.print.kitchen_routing.branch-1'), true);
  assert.equal(isPreservedStorageKey('madar.print.profiles_migrated_v1'), true);
  assert.equal(isPreservedStorageKey('madar.print.profiles_migrated_v2'), true);

  // Session / user-specific caches MUST still be cleared on logout
  assert.equal(isPreservedStorageKey(storageKeys.authSession), false);
  assert.equal(isPreservedStorageKey(storageKeys.cachedUser), false);
  assert.equal(isPreservedStorageKey(storageKeys.posCatalog), false);
  assert.equal(isPreservedStorageKey(storageKeys.activeBranch), false);

  // End-to-end clearPersistedAppData preserves printer profile + bindings while clearing auth/catalog
  secureKv.set(storageKeys.authSession, '{"token":"secret"}');
  kv.set(storageKeys.cachedUser, '{"id":1}');
  kv.set(storageKeys.posCatalog, '{"products":[]}');
  kv.set(storageKeys.printerProfiles, '[{"id":"p1","ip":"192.168.0.150","port":9100}]');
  kv.set('madar.print.branch_binding.branch-1', '{"defaultReceiptProfileId":"p1"}');
  kv.set('madar.print.server_printer_map.branch-1', '{"srv-1":"p1"}');
  kv.set('madar.print.kitchen_routing.branch-1', '{"categories":[],"products":{"data":[]}}');

  await clearPersistedAppData();

  assert.equal(secureKv.get(storageKeys.authSession), undefined);
  assert.equal(kv.get(storageKeys.cachedUser), undefined);
  assert.equal(kv.get(storageKeys.posCatalog), undefined);
  assert.ok(kv.get(storageKeys.printerProfiles)?.includes('192.168.0.150'));
  assert.ok(kv.get('madar.print.branch_binding.branch-1')?.includes('p1'));
  assert.ok(kv.get('madar.print.server_printer_map.branch-1')?.includes('srv-1'));
  assert.ok(kv.get('madar.print.kitchen_routing.branch-1')?.includes('categories'));

  // 2. PERF-009: localPromotionEngine early-return preserves exact gross subtotal
  const res = evaluateLocalCartPromotions(
    [],
    [
      { product_id: 1, product_name: 'برجر', quantity: 2, unit_price: 125.5, discount: 0 },
      {
        product_id: 2,
        product_name: 'مياه',
        quantity: 3,
        unit_price: 15,
        discount: 0,
        selected_options: [
          {
            group_id: 1,
            group_name: 'إضافات',
            pricing_type: 'per_option',
            options: [{ option_id: 10, option_name: 'ثلج', option_price: 2.5 }],
          },
        ],
      },
    ],
    [],
    'branch-1',
  );
  // 2*125.5 + 3*(15 + 2.5) = 251 + 52.5 = 303.5
  assert.equal(res.originalTotal, 303.5);
  assert.equal(res.promotionDiscountTotal, 0);
  assert.deepEqual(res.applied, []);

  // 3. PERF-007: Session-scoped in-memory auth & branch cache in apiClient (zero Keystore IPC per request,
  //    strict purging on logout / 401 revocation / session replacement / branch switch)
  const { apiClient, bumpSessionGeneration } = await import('@/api/client');
  const { useAuthStore } = await import('@/store/authStore');
  const { useBranchStore } = await import('@/store/branchStore');

  let capturedHeaders: Record<string, string> = {};
  apiClient.defaults.adapter = async (config) => {
    capturedHeaders = {};
    const raw = config.headers?.toJSON ? config.headers.toJSON() : (config.headers ?? {});
    for (const [k, v] of Object.entries(raw)) {
      if (v != null) capturedHeaders[k.toLowerCase()] = String(v);
    }
    return {
      data: { status: 'success', data: [] },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    };
  };

  useAuthStore.setState({
    token: 'tok-tenant-a',
    tenantSlug: 'tenant-a',
    user: { id: 10, name: 'Cashier A', email: 'a@t.test', roles: ['cashier'], permissions: [] } as never,
    bootstrapping: false,
  });
  useBranchStore.setState({
    viewMode: 'branch',
    activeBranch: { id: 'branch-a1', name: 'Main A' } as never,
    branches: [{ id: 'branch-a1', name: 'Main A' } as never],
  });
  secureGetCount = 0;

  await apiClient.get('/test-in-memory');
  assert.equal(secureGetCount, 0, 'Authenticated request must NOT touch SecureStore when authStore has token');
  assert.equal(capturedHeaders['authorization'], 'Bearer tok-tenant-a');
  assert.equal(capturedHeaders['x-tenant-slug'], 'tenant-a');
  assert.equal(capturedHeaders['x-branch-id'], 'branch-a1');

  // Branch switch updates header immediately (zero cross-branch leakage)
  useBranchStore.setState({
    viewMode: 'branch',
    activeBranch: { id: 'branch-a2', name: 'Second A' } as never,
  });
  await apiClient.get('/test-branch-switch');
  assert.equal(capturedHeaders['x-branch-id'], 'branch-a2');

  // Global view omits X-Branch-Id cleanly
  useBranchStore.setState({ viewMode: 'global', activeBranch: null });
  await apiClient.get('/test-global-view');
  assert.equal(capturedHeaders['x-branch-id'], undefined);

  // Logout / 401 revocation purges cached credentials completely
  await useAuthStore.getState().clearLocalSession();
  await apiClient.get('/test-post-logout');
  assert.equal(capturedHeaders['authorization'], undefined, 'Cleared session must never send stale Authorization');
  assert.equal(capturedHeaders['x-branch-id'], undefined, 'Cleared session must never send stale X-Branch-Id');

  // Session replacement (different tenant/user) immediately uses new identity
  useAuthStore.setState({
    token: 'tok-tenant-b',
    tenantSlug: 'tenant-b',
    user: { id: 99, name: 'Cashier B', email: 'b@t.test', roles: ['cashier'], permissions: [] } as never,
    bootstrapping: false,
  });
  useBranchStore.setState({
    viewMode: 'branch',
    activeBranch: { id: 'branch-b1', name: 'Main B' } as never,
  });
  await apiClient.get('/test-session-replace');
  assert.equal(capturedHeaders['authorization'], 'Bearer tok-tenant-b');
  assert.equal(capturedHeaders['x-tenant-slug'], 'tenant-b');
  assert.equal(capturedHeaders['x-branch-id'], 'branch-b1');

  // 4. PERF-010: posRegistersAPI.list coalesces concurrent calls & invalidates on session generation bump
  const { posRegistersAPI, clearPosRegistersCache } = await import('@/api/posRegisters');
  clearPosRegistersCache();
  let registerFetchCount = 0;
  apiClient.defaults.adapter = async (config) => {
    registerFetchCount += 1;
    await new Promise((r) => setTimeout(r, 15));
    return {
      data: { status: 'success', data: [{ uuid: 'reg-1', code: 'R1', name: 'Reg 1', is_active: true }] },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    };
  };
  const [r1, r2] = await Promise.all([posRegistersAPI.list('branch-b1'), posRegistersAPI.list()]);
  assert.equal(registerFetchCount, 1, 'Concurrent explicit + implicit active-branch register fetches must coalesce to 1');
  assert.equal(r1.length, 1);
  assert.equal(r2.length, 1);

  // Different branch does NOT reuse branch-b1 cache
  await posRegistersAPI.list('branch-b2');
  assert.equal(registerFetchCount, 2, 'Different branch must never read another branch register cache');

  // Session replacement invalidates cache via sessionGeneration
  bumpSessionGeneration();
  await posRegistersAPI.list('branch-b1');
  assert.equal(registerFetchCount, 3, 'Session generation bump must invalidate register cache');

  // 5. AppIcon empty-state icon mapping fix (tray -> inbox, never circle dot)
  const { resolveMaterialIcon } = await import('@/components/ui/AppIcon');
  assert.equal(resolveMaterialIcon('tray'), 'inbox');
  assert.equal(resolveMaterialIcon('Tray'), 'inbox');
  assert.equal(resolveMaterialIcon('printer'), 'print');
  assert.equal(resolveMaterialIcon('warning-circle'), 'error-outline');

  console.log('diamondReliabilityAndPerf.spec.ts: PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

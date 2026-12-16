/**
 * Sync Engine Hold & Error Classification Spec:
 * - Network drops during offline push must leave pending orders in `pending`
 *   (not falsely branded `failed`) and notify `networkStore.reportBackendUnreachable`.
 * - Auth failures (401) must leave orders `pending` and halt further branch loops.
 * - HTTP 5xx server failures transition orders to `failed` with backoff.
 * - `syncAll` must skip network pushes while `networkStore.isOnline` is false.
 *
 * Run: npx tsx src/services/sync/syncEngineNetworkHold.spec.ts
 */
import assert from 'node:assert/strict';
import Module from 'node:module';

const kv = new Map<string, string>();
const asyncStorageMock = {
  getItem: async (k: string) => kv.get(k) ?? null,
  setItem: async (k: string, v: string) => {
    kv.set(k, v);
  },
  removeItem: async (k: string) => {
    kv.delete(k);
  },
  getAllKeys: async () => Array.from(kv.keys()),
  multiRemove: async (keys: string[]) => {
    for (const k of keys) kv.delete(k);
  },
};

let nextPushMode: 'network' | 'auth' | 'server' = 'network';
let pushCalls = 0;

const origLoad = (Module as unknown as { _load: (r: string, p: unknown, m: boolean) => unknown })._load;
(Module as unknown as { _load: (r: string, p: unknown, m: boolean) => unknown })._load = function (
  req: string,
  parent: unknown,
  isMain: boolean,
) {
  if (req === '@react-native-async-storage/async-storage') return asyncStorageMock;
  if (req === 'expo-secure-store') {
    return {
      getItemAsync: async () => null,
      setItemAsync: async () => undefined,
      deleteItemAsync: async () => undefined,
    };
  }
  if (req === 'react-native') {
    return {
      Platform: { OS: 'web' },
      Alert: { alert: () => undefined },
      AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    };
  }
  if (req === 'expo-constants') return { default: { expoConfig: { extra: {} } } };
  if (req === '@react-native-community/netinfo') {
    return {
      default: { addEventListener: () => () => undefined, fetch: async () => ({ isConnected: true, isInternetReachable: true }) },
      addEventListener: () => () => undefined,
    };
  }
  if (req === '@/api/pos') {
    return {
      posAPI: {
        pushOfflineOrders: async () => {
          pushCalls += 1;
          if (nextPushMode === 'network') {
            throw { isAxiosError: true, code: 'ERR_NETWORK', message: 'Network Error' };
          }
          if (nextPushMode === 'auth') {
            throw { isAxiosError: true, response: { status: 401, data: { message: 'Unauthenticated.' } } };
          }
          throw { isAxiosError: true, response: { status: 503, data: { message: 'Service Unavailable' } } };
        },
      },
    };
  }
  if (req === '@/services/printing/printEngine') {
    return { printEngine: { processPendingQueue: async () => undefined } };
  }
  if (req === '@/store/authStore') {
    return { useAuthStore: { getState: () => ({ token: 'tok-1', user: { id: 1 }, tenantSlug: 'omega-x-grill' }) } };
  }
  if (req === '@/store/posStore') {
    return { usePosStore: { getState: () => ({ openShiftId: 'shift-1', loadCatalog: async () => undefined }) } };
  }
  return origLoad.apply(this, [req, parent, isMain]);
};

async function main() {
  const { setActiveOfflineOwner } = await import('../offline/offlineOwnership');
  const { addPendingOrder, getPendingOrders } = await import('../offline/posOrders');
  const { useNetworkStore } = await import('../../store/networkStore');
  const { syncAll, syncPendingPosOrders } = await import('./syncEngine');

  setActiveOfflineOwner({ tenantSlug: 'omega-x-grill', userId: 1 });
  useNetworkStore.getState().reportBackendReachable();

  const o1 = await addPendingOrder({
    branchId: 'br-1',
    payload: {
      client_uuid: '00000000-0000-4000-8000-000000000101',
      items: [{ product_id: 1, quantity: 1, unit_price: 15 }],
      subtotal: 15,
      tax: 2.1,
      total: 17.1,
      paid: 17.1,
      payment_type: 'cash',
    },
  });

  // 1. Network error leaves order pending (never failed) and flags backend unreachable.
  nextPushMode = 'network';
  const netRes = await syncPendingPosOrders();
  assert.equal(netRes.pushed, 0);
  assert.equal(useNetworkStore.getState().isOnline, false);
  let rows = await getPendingOrders();
  assert.equal(rows.find((r) => r.client_uuid === o1.client_uuid)?.status, 'pending');
  assert.equal(rows.find((r) => r.client_uuid === o1.client_uuid)?.retry_count ?? 0, 0);
  assert.equal(rows.find((r) => r.client_uuid === o1.client_uuid)?.next_retry_at ?? null, null);

  // 2. syncAll must skip network calls while offline.
  const prevCalls = pushCalls;
  const skipRes = await syncAll();
  assert.equal(skipRes.skipped, true);
  assert.equal(pushCalls, prevCalls);

  // 3. Auth 401 leaves order pending without backoff/quarantine.
  useNetworkStore.getState().reportBackendReachable();
  nextPushMode = 'auth';
  const authRes = await syncPendingPosOrders();
  assert.equal(authRes.pushed, 0);
  rows = await getPendingOrders();
  assert.equal(rows.find((r) => r.client_uuid === o1.client_uuid)?.status, 'pending');

  // 4. Server 503 transitions order to failed with scheduled backoff.
  nextPushMode = 'server';
  const srvRes = await syncPendingPosOrders();
  assert.equal(srvRes.pushed, 0);
  rows = await getPendingOrders();
  const srvRow = rows.find((r) => r.client_uuid === o1.client_uuid);
  assert.equal(srvRow?.status, 'failed');
  assert.ok(srvRow?.next_retry_at);

  console.log('syncEngineNetworkHold.spec.ts: OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

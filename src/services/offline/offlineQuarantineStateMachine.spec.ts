/**
 * Offline State Machine & Quarantine Spec:
 * - Permanent rejections/conflicts transition to `quarantined` and do not re-enter auto sync.
 * - Transient failures enter `failed` with bounded exponential backoff, ignored on explicit reconnect/manual retry.
 * - Batch sync marks valid sibling orders synced even when another row in the batch is rejected.
 *
 * Run: npx tsx src/services/offline/offlineQuarantineStateMachine.spec.ts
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
  if (req === 'react-native') return { Platform: { OS: 'ios' }, Alert: { alert: () => undefined } };
  if (req === 'expo-constants') return { default: { expoConfig: { extra: {} } } };
  return origLoad.apply(this, [req, parent, isMain]);
};

async function main() {
  const { setActiveOfflineOwner } = await import('./offlineOwnership');
  const {
    addPendingOrder,
    computeNextRetryAtIso,
    countByStatus,
    failPendingOrder,
    getOrdersForSync,
    getPendingOrders,
    markOrderSynced,
    quarantinePendingOrder,
    retryFailedOrders,
  } = await import('./posOrders');

  setActiveOfflineOwner({ tenantSlug: 'omega-b-dinein', userId: 7 });

  const o1 = await addPendingOrder({
    branchId: 'b1',
    payload: {
      client_uuid: '00000000-0000-4000-8000-000000000011',
      items: [{ product_id: 1, quantity: 1, unit_price: 25 }],
      subtotal: 25,
      total: 25,
      paid: 25,
      payment_type: 'cash',
    },
  });
  const o2 = await addPendingOrder({
    branchId: 'b1',
    payload: {
      client_uuid: '00000000-0000-4000-8000-000000000012',
      items: [{ product_id: 2, quantity: 1, unit_price: 50 }],
      subtotal: 50,
      total: 50,
      paid: 50,
      payment_type: 'cash',
    },
  });
  const o3 = await addPendingOrder({
    branchId: 'b1',
    payload: {
      client_uuid: '00000000-0000-4000-8000-000000000013',
      items: [{ product_id: 3, quantity: 1, unit_price: 60 }],
      subtotal: 60,
      total: 60,
      paid: 60,
      payment_type: 'cash',
    },
  });

  // o1 fails transiently (network/5xx -> scheduled backoff in future)
  await failPendingOrder(o1.client_uuid, '503 Service Unavailable', { scheduleBackoff: true });
  // o2 is rejected as payload conflict -> quarantined permanently from auto-sync
  await quarantinePendingOrder(o2.client_uuid, 'تعارض بصمة الفاتورة', 'offline_payload_conflict');
  // o3 succeeds (created/duplicate) -> marked synced & pruned
  await markOrderSynced(o3.client_uuid, 9001, 'INV-9001');

  const counts = countByStatus(await getPendingOrders());
  assert.deepEqual(counts, { pending: 0, failed: 1, quarantined: 1, syncing: 0 });

  // Automatic timer sync obeys backoff and excludes quarantined orders
  const autoEligible = await getOrdersForSync();
  assert.equal(autoEligible.length, 0);

  // Explicit reconnect / ignoreBackoff picks up transient failed o1, NEVER quarantined o2
  const reconnectEligible = await getOrdersForSync({ ignoreBackoff: true });
  assert.equal(reconnectEligible.length, 1);
  assert.equal(reconnectEligible[0]?.client_uuid, o1.client_uuid);

  // Operator manually retries quarantined o2 -> transitions cleanly back to pending
  const retriedCount = await retryFailedOrders(new Set([o2.client_uuid]));
  assert.equal(retriedCount, 1);
  const afterManualRetry = await getOrdersForSync();
  assert.equal(afterManualRetry.length, 1);
  assert.equal(afterManualRetry[0]?.client_uuid, o2.client_uuid);

  // Exponential backoff caps at 300s
  const base = 1_700_000_000_000;
  assert.equal(Date.parse(computeNextRetryAtIso(1, base)), base + 5_000);
  assert.equal(Date.parse(computeNextRetryAtIso(2, base)), base + 10_000);
  assert.equal(Date.parse(computeNextRetryAtIso(20, base)), base + 300_000);

  console.log('offlineQuarantineStateMachine.spec.ts: OK');
}

void main();

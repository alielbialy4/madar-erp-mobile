/**
 * Safe Logout & Pending Offline Financial Preservation + Owner Isolation Spec.
 * Tests actual `clearPersistedAppData`, `posOrders`, `queue`, `pendingTakeawayJournal`, and `tableOps`.
 *
 * Run: npx tsx src/services/offline/safeLogoutPendingOrders.spec.ts
 */
import assert from 'node:assert/strict';
import Module from 'node:module';

const kv = new Map<string, string>();
const secureKv = new Map<string, string>();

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

const secureStoreMock = {
  getItemAsync: async (k: string) => secureKv.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => {
    secureKv.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    secureKv.delete(k);
  },
};

const origLoad = (Module as unknown as { _load: (r: string, p: unknown, m: boolean) => unknown })._load;
(Module as unknown as { _load: (r: string, p: unknown, m: boolean) => unknown })._load = function (
  req: string,
  parent: unknown,
  isMain: boolean,
) {
  if (req === '@react-native-async-storage/async-storage') return asyncStorageMock;
  if (req === 'expo-secure-store') return secureStoreMock;
  if (req === 'react-native') return { Platform: { OS: 'ios' }, Alert: { alert: () => undefined } };
  if (req === 'expo-constants') return { default: { expoConfig: { extra: {} } } };
  return origLoad.apply(this, [req, parent, isMain]);
};

async function main() {
  const { storageKeys } = await import('@/services/storage/keys');
  const { clearPersistedAppData } = await import('@/services/session/clearLocalSessionData');
  const { setActiveOfflineOwner } = await import('./offlineOwnership');
  const {
    addPendingOrder,
    getPendingOrders,
    getOrdersForSync,
    getAllOfflineOrders,
  } = await import('./posOrders');
  const { enqueueOfflineMutation, getOfflineQueue } = await import('./queue');
  const { enqueueOfflinePendingTakeawayCreate, listPendingTakeawayJournalOrders } = await import(
    './pendingTakeawayJournal'
  );
  const { enqueueTableOp, getTableOpsQueue } = await import('./tableOps');

  // Seed device preference + auth session + catalog cache (ephemeral)
  kv.set('erb-theme', 'dark');
  kv.set(storageKeys.posCatalog, JSON.stringify({ products: [{ id: 1 }] }));
  kv.set(storageKeys.cachedUser, JSON.stringify({ id: 11, name: 'Cashier A' }));
  secureKv.set(storageKeys.authSession, JSON.stringify({ token: 'tok-a', user: { id: 11 } }));

  // Sign in as Cashier A on tenant omega-b-dinein
  setActiveOfflineOwner({ tenantSlug: 'omega-b-dinein', userId: 11 });

  await addPendingOrder({
    branchId: 'branch-1',
    cashierId: 11,
    tenantSlug: 'omega-b-dinein',
    shiftId: 'shift-1',
    registerSessionId: 'reg-sess-1',
    posRegisterId: 'reg-1',
    payload: {
      client_uuid: '00000000-0000-4000-8000-000000000001',
      items: [{ product_id: 101, quantity: 2, unit_price: 50 }],
      subtotal: 100,
      total: 100,
      paid: 100,
      payment_type: 'cash',
    },
  });

  await addPendingOrder({
    branchId: 'branch-2',
    cashierId: 11,
    tenantSlug: 'omega-b-dinein',
    shiftId: 'shift-2',
    payload: {
      client_uuid: '00000000-0000-4000-8000-000000000002',
      items: [{ product_id: 102, quantity: 1, unit_price: 75 }],
      subtotal: 75,
      total: 75,
      paid: 75,
      payment_type: 'card',
    },
  });

  await enqueueOfflineMutation({
    url: '/pos/notes',
    method: 'POST',
    payload: { note: 'a' },
    branch_id: 'branch-1',
  });

  await enqueueOfflinePendingTakeawayCreate({
    branchId: 'branch-1',
    draft: { client_uuid: '00000000-0000-4000-8000-000000000003', items: [], total: 40 },
    total: 40,
  });

  await enqueueTableOp({
    branch_id: 'branch-1',
    op_type: 'ADD_ITEMS',
    payload: { table_id: 't1' },
  });

  assert.equal((await getPendingOrders()).length, 2);
  assert.equal((await getOfflineQueue()).length, 1);
  assert.equal((await listPendingTakeawayJournalOrders()).length, 1);
  assert.equal((await getTableOpsQueue()).length, 1);

  // Logout / 401 session cleanup executes clearPersistedAppData()
  await clearPersistedAppData();
  setActiveOfflineOwner(null);

  // Auth/cached data MUST be removed; theme & durable offline financial records MUST survive
  assert.equal(kv.get('erb-theme'), 'dark');
  assert.equal(kv.get(storageKeys.posCatalog), undefined);
  assert.equal(kv.get(storageKeys.cachedUser), undefined);
  assert.equal(secureKv.get(storageKeys.authSession), undefined);

  // While logged out: caller sees 0 pending orders (no unauthorized exposure)
  assert.equal((await getPendingOrders()).length, 0);
  assert.equal((await getOrdersForSync()).length, 0);
  assert.equal((await getOfflineQueue()).length, 0);
  assert.equal((await listPendingTakeawayJournalOrders()).length, 0);
  assert.equal((await getTableOpsQueue()).length, 0);
  assert.equal((await getAllOfflineOrders()).length, 2);

  // Different cashier (#22) logs in on SAME tenant
  setActiveOfflineOwner({ tenantSlug: 'omega-b-dinein', userId: 22 });
  assert.equal((await getPendingOrders()).length, 0);
  assert.equal((await getOrdersForSync()).length, 0);
  assert.equal((await getOfflineQueue()).length, 0);
  assert.equal((await listPendingTakeawayJournalOrders()).length, 0);
  assert.equal((await getTableOpsQueue()).length, 0);

  // Cashier B creates 1 order — must NOT erase Cashier A's 2 orders
  await addPendingOrder({
    branchId: 'branch-1',
    cashierId: 22,
    tenantSlug: 'omega-b-dinein',
    payload: {
      client_uuid: '00000000-0000-4000-8000-000000000004',
      items: [{ product_id: 201, quantity: 1, unit_price: 30 }],
      subtotal: 30,
      total: 30,
      paid: 30,
      payment_type: 'cash',
    },
  });
  assert.equal((await getPendingOrders()).length, 1);
  assert.equal((await getAllOfflineOrders()).length, 3);

  // Colliding integer userId=11 on DIFFERENT tenant omega-a-takeaway -> isolated (0 orders!)
  setActiveOfflineOwner({ tenantSlug: 'omega-a-takeaway', userId: 11 });
  assert.equal((await getPendingOrders()).length, 0);
  assert.equal((await getOfflineQueue()).length, 0);
  assert.equal((await listPendingTakeawayJournalOrders()).length, 0);
  assert.equal((await getTableOpsQueue()).length, 0);

  // Original Cashier A (#11 on omega-b-dinein) logs back in -> full recovery!
  setActiveOfflineOwner({ tenantSlug: 'omega-b-dinein', userId: 11 });
  const recovered = await getPendingOrders();
  assert.equal(recovered.length, 2);
  assert.deepEqual(
    recovered.map((o) => o.branch_id).sort(),
    ['branch-1', 'branch-2'],
  );
  assert.equal(recovered.find((o) => o.branch_id === 'branch-1')?.register_session_id, 'reg-sess-1');
  assert.equal((await getOfflineQueue()).length, 1);
  assert.equal((await listPendingTakeawayJournalOrders()).length, 1);
  assert.equal((await getTableOpsQueue()).length, 1);

  console.log('safeLogoutPendingOrders.spec.ts: OK');
}

void main();

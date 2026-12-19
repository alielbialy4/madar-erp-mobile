/**
 * MADAR DIAMOND regression suite covering:
 * - DEF-PRINT-PERSIST-001: printer profiles, branch bindings, server printer maps & kitchen routing survive logout/401
 * - PERF-009: localPromotionEngine early-return preserves exact decimal subtotal
 */
import assert from 'node:assert/strict';
import Module from 'node:module';

const kv = new Map<string, string>();
const secureKv = new Map<string, string>();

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
    return { Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default } };
  }
  if (request === 'expo-secure-store') {
    return {
      getItemAsync: async (k: string) => secureKv.get(k) ?? null,
      setItemAsync: async (k: string, v: string) => {
        secureKv.set(k, v);
      },
      deleteItemAsync: async (k: string) => {
        secureKv.delete(k);
      },
    };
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

  console.log('diamondReliabilityAndPerf.spec.ts: PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

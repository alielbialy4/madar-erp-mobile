import assert from 'node:assert/strict';
import { hasFeature, hasPermission, normalizeFeatureList } from './permissions';
import type { User } from '@/types/api';

// 1. normalizeFeatureList edge cases
assert.deepEqual(normalizeFeatureList(['pos', 'offline_pos']), ['pos', 'offline_pos']);
assert.deepEqual(normalizeFeatureList({ pos: true, qr_table_ordering: false, offline_pos: 1 }), ['pos', 'offline_pos']);
assert.deepEqual(normalizeFeatureList(null), []);
assert.deepEqual(normalizeFeatureList(undefined), []);
assert.deepEqual(normalizeFeatureList(12345), []);
assert.deepEqual(normalizeFeatureList('pos'), []);
assert.deepEqual(normalizeFeatureList(['pos', null, 42, { bad: true }]), ['pos']);

// 2. Disabled feature flags must NOT grant unauthorized access
const cashierObjFeatures: User = {
  id: 1,
  name: 'QA Cashier',
  email: 'qa-pos@local.dev',
  is_super_admin: false,
  roles: [{ id: 1, name: 'cashier' } as any],
  permissions: ['process_sales'],
  plan_access: {
    can_operate: true,
    features: { pos: true, qr_table_ordering: false } as any,
    enabled_features: [],
  },
};
assert.equal(hasFeature(cashierObjFeatures, 'pos'), true);
assert.equal(hasFeature(cashierObjFeatures, 'qr_table_ordering'), false);

// 3. Array features still strictly enforce inclusion
const waiterArrFeatures: User = {
  id: 3,
  name: 'QA Waiter',
  email: 'qa-waiter@local.dev',
  is_super_admin: false,
  roles: [{ id: 3, name: 'waiter' } as any],
  permissions: ['manage_dining'],
  plan_access: {
    can_operate: true,
    features: ['dining_tables'],
    enabled_features: [],
  },
};
assert.equal(hasFeature(waiterArrFeatures, 'dining_tables'), true);
assert.equal(hasFeature(waiterArrFeatures, 'offline_pos'), false);

// 4. can_operate: false blocks all gated features even if present
const suspended: User = {
  ...cashierObjFeatures,
  plan_access: { can_operate: false, features: ['pos'], enabled_features: ['pos'] },
};
assert.equal(hasFeature(suspended, 'pos'), false);

// 5. Malformed object with all false values does not grant an explicitly gated feature when another array has a feature
const mixedUser: User = {
  ...cashierObjFeatures,
  plan_access: {
    can_operate: true,
    features: { qr_table_ordering: false } as any,
    enabled_features: ['pos'],
  },
};
assert.equal(hasFeature(mixedUser, 'qr_table_ordering'), false);
assert.equal(hasFeature(mixedUser, 'pos'), true);

// 6. Role permission boundaries
assert.equal(hasPermission(cashierObjFeatures, 'process_sales'), true);
assert.equal(hasPermission(cashierObjFeatures, 'manage_employees'), false);
assert.equal(hasPermission(waiterArrFeatures, 'manage_dining'), true);
assert.equal(hasPermission(waiterArrFeatures, 'manage_vaults'), false);

console.log('permissions.spec.ts: OK (all feature & role regression cases passed)');

import assert from 'node:assert/strict';
import type { User } from '@/types/api';
import {
  canAccessBranchOperationalDashboard,
  canUseGlobalView,
  hasFeature,
  hasPermission,
  hasRole,
} from './permissions';

const baseUser: User = {
  id: 1,
  name: 'Cashier',
  email: 'cashier@test.local',
  roles: ['cashier'],
  permissions: ['pos.sell', 'pos.view_orders'],
  can_use_global_view: false,
  plan_access: {
    can_operate: true,
    features: ['pos', 'shifts'],
    enabled_features: ['printing'],
  },
};

assert.equal(hasPermission(null, 'pos.sell'), false);
assert.equal(hasPermission(baseUser, undefined), true);
assert.equal(hasPermission(baseUser, 'pos.sell'), true);
assert.equal(hasPermission(baseUser, 'products.view_cost'), false);
assert.equal(hasPermission(baseUser, ['products.view_cost', 'pos.sell']), true);

const owner: User = { ...baseUser, roles: ['owner'], permissions: [] };
assert.equal(hasPermission(owner, 'anything.at.all'), true);

const superAdmin: User = { ...baseUser, is_super_admin: true, roles: [], permissions: [] };
assert.equal(hasPermission(superAdmin, 'anything.at.all'), true);
assert.equal(hasRole(superAdmin, ['branch_manager']), true);
assert.equal(hasFeature(superAdmin, 'manufacturing'), true);

assert.equal(hasRole(baseUser, ['Cashier']), true);
assert.equal(hasRole({ ...baseUser, roles: ['branch-manager'] }, ['branch_manager']), true);
assert.equal(hasRole(baseUser, ['owner']), false);

assert.equal(canUseGlobalView(baseUser), false);
assert.equal(canUseGlobalView({ ...baseUser, can_use_global_view: true }), true);

assert.equal(canAccessBranchOperationalDashboard(baseUser), false);
assert.equal(canAccessBranchOperationalDashboard({ ...baseUser, roles: ['branch_manager'] }), true);
assert.equal(canAccessBranchOperationalDashboard({ ...baseUser, permissions: ['access_admin_routes'] }), true);

assert.equal(hasFeature(null, 'pos'), false);
assert.equal(hasFeature(baseUser, 'pos'), true);
assert.equal(hasFeature(baseUser, 'printing'), true);
assert.equal(hasFeature(baseUser, 'manufacturing'), false);
const mappedPlanUser: User = {
  ...baseUser,
  plan_access: {
    can_operate: true,
    features: { pos: true, inventory: false, reports: true },
  },
};
assert.equal(hasFeature(mappedPlanUser, 'pos'), true);
assert.equal(hasFeature(mappedPlanUser, 'inventory'), false);
assert.equal(hasFeature(mappedPlanUser, 'unknown'), false);
assert.equal(
  hasFeature({ ...mappedPlanUser, plan_access: { can_operate: true, features: {} } }, 'unknown'),
  true,
);
assert.equal(
  hasFeature({ ...baseUser, plan_access: { can_operate: false, features: ['pos'] } }, 'pos'),
  false,
);

console.log('permissions.spec.ts: OK');

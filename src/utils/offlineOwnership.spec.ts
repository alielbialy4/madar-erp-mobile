import assert from 'node:assert/strict';
import { isOfflineRecordOwnedBy } from './offlineOwnership';

const owner = { userId: 42, tenantSlug: 'tenant-a' };
assert.equal(isOfflineRecordOwnedBy({ owner_user_id: 42, owner_tenant_slug: 'tenant-a' }, owner), true);
assert.equal(isOfflineRecordOwnedBy({ owner_user_id: 42, owner_tenant_slug: 'tenant-b' }, owner), false);
assert.equal(isOfflineRecordOwnedBy({ owner_user_id: 7, owner_tenant_slug: 'tenant-a' }, owner), false);
assert.equal(isOfflineRecordOwnedBy({}, owner, 42), false, 'scoped sessions must park legacy rows with no tenant metadata');
assert.equal(isOfflineRecordOwnedBy({}, { userId: 42, tenantSlug: null }, 42), true, 'unscoped legacy POS rows can use cashier_id');
assert.equal(isOfflineRecordOwnedBy({ owner_user_id: 42 }, { userId: 42, tenantSlug: null }), true);
assert.equal(isOfflineRecordOwnedBy({ owner_user_id: 42, owner_tenant_slug: 'tenant-a' }, { userId: 42, tenantSlug: null }), false);
assert.equal(isOfflineRecordOwnedBy({}, owner), false, 'ownerless queue rows stay parked');
assert.equal(isOfflineRecordOwnedBy({ owner_user_id: 42 }, { userId: null, tenantSlug: null }), false);

console.log('offlineOwnership.spec.ts: OK');

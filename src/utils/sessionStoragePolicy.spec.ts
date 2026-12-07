import assert from 'node:assert/strict';
import { shouldPreserveAfterSessionClear } from './sessionStoragePolicy';
import { storageKeys } from '@/services/storage/keys';

for (const key of [
  storageKeys.posPendingOrders,
  storageKeys.offlineQueue,
  storageKeys.offlineTableOps,
  storageKeys.posFailedOrders,
  'erb-theme',
]) {
  assert.equal(shouldPreserveAfterSessionClear(key), true, `${key} must survive logout/login cleanup`);
}
assert.equal(shouldPreserveAfterSessionClear(storageKeys.cachedUser), false);
assert.equal(shouldPreserveAfterSessionClear(storageKeys.activeBranch), false);

console.log('sessionStoragePolicy.spec.ts: OK');

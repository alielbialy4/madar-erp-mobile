import assert from 'node:assert/strict';
import { shouldPreserveAfterSessionClear } from './sessionStoragePolicy';
import { storageKeys } from '@/services/storage/keys';

for (const key of [
  storageKeys.posPendingOrders,
  storageKeys.offlineQueue,
  storageKeys.offlineTableOps,
  storageKeys.posFailedOrders,
  storageKeys.printerInstallationId,
  storageKeys.printerRecoveryClaims,
  storageKeys.printerProfiles,
  storageKeys.printJobsQueue,
  storageKeys.kitchenRoutingRules,
  'madar.print.profiles.v3.tenant-a.device-a',
  'madar.print.jobs.v3.tenant-a.device-a.42',
  'madar.print.kitchen_routing.v2.tenant-a.device-a',
  'madar.print.branch_binding.v2.tenant-a.device-a.branch-1',
  'madar.print.server_printer_map.branch-1',
  'erb-theme',
]) {
  assert.equal(shouldPreserveAfterSessionClear(key), true, `${key} must survive logout/login cleanup`);
}
assert.equal(shouldPreserveAfterSessionClear(storageKeys.cachedUser), false);
assert.equal(shouldPreserveAfterSessionClear(storageKeys.activeBranch), false);
assert.equal(shouldPreserveAfterSessionClear(storageKeys.printDiagnostics), false, 'diagnostics are cleared on session switch');
assert.equal(shouldPreserveAfterSessionClear('madar.print.diagnostics.v2.tenant-a.device-a.42'), false, 'scoped diagnostics are session-private');

console.log('sessionStoragePolicy.spec.ts: OK');

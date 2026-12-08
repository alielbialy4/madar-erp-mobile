import { storageKeys } from '@/services/storage/keys';

const PRESERVED_ON_SESSION_CLEAR = new Set([
  'erb-theme',
  storageKeys.posPendingOrders,
  storageKeys.posFailedOrders,
  storageKeys.offlineQueue,
  storageKeys.offlineTableOps,
  storageKeys.printerInstallationId,
  storageKeys.printerRecoveryClaims,
]);

export function shouldPreserveAfterSessionClear(key: string): boolean {
  if (PRESERVED_ON_SESSION_CLEAR.has(key)) return true;
  // Scoped printer records survive logout; access remains fenced by tenant/device/user.
  if (key.startsWith('madar.print.profiles.v3.') || key.startsWith('madar.print.jobs.v3.')) return true;
  if (key.startsWith('madar.print.kitchen_routing.v2.')) return true;
  // Keep old unowned configuration as a quarantined recovery source. Runtime readers ignore it.
  if (
    key === storageKeys.printerProfiles ||
    key === storageKeys.printJobsQueue ||
    key === storageKeys.kitchenRoutingRules ||
    key.startsWith('madar.print.branch_binding.') ||
    key.startsWith('madar.print.server_printer_map.')
  ) return true;
  return false;
}

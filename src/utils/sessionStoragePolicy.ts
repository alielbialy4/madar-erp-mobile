import { storageKeys } from '@/services/storage/keys';

const PRESERVED_ON_SESSION_CLEAR = new Set([
  'erb-theme',
  storageKeys.posPendingOrders,
  storageKeys.posFailedOrders,
  storageKeys.offlineQueue,
  storageKeys.offlineTableOps,
]);

export function shouldPreserveAfterSessionClear(key: string): boolean {
  return PRESERVED_ON_SESSION_CLEAR.has(key);
}

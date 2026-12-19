import AsyncStorage from '@react-native-async-storage/async-storage';
import { storageKeys } from '@/services/storage/keys';
import { secureDelete } from '@/services/storage/secure';

/**
 * Device UX preferences and durable financial/operational offline queues
 * must survive session logout, token expiry (401), and account switches.
 * Ownership isolation on those queues enforces tenant_slug + user_id matching.
 */
const PRESERVED_STORAGE_KEYS = new Set<string>([
  'erb-theme',
  storageKeys.posPendingOrders,
  storageKeys.posFailedOrders,
  storageKeys.offlineQueue,
  storageKeys.pendingTakeawayJournal,
  storageKeys.offlineTableOps,
  storageKeys.printJobsQueue,
  storageKeys.printerProfiles,
  storageKeys.kitchenRoutingRules,
  'madar.print.profiles_migrated_v1',
  'madar.print.profiles_migrated_v2',
  storageKeys.posDeviceUuid,
  storageKeys.posPrintSequenceByScope,
  storageKeys.posPrintSequenceStartByScope,
]);

const PRESERVED_STORAGE_PREFIXES = [
  'madar.print.branch_binding.',
  'madar.print.server_printer_map.',
  'madar.print.kitchen_routing.',
];

export function isPreservedStorageKey(key: string): boolean {
  if (PRESERVED_STORAGE_KEYS.has(key)) return true;
  return PRESERVED_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix));
}

const FALLBACK_KEYS = [
  ...Object.values(storageKeys),
  storageKeys.heldCartsLocal,
  storageKeys.recentRoutes,
  storageKeys.reportsRecent,
].filter((key) => !isPreservedStorageKey(key));

export async function clearPersistedAppData(): Promise<void> {
  await secureDelete(storageKeys.authSession);

  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const remove = allKeys.filter((key) => !isPreservedStorageKey(key));
    if (remove.length > 0) {
      await AsyncStorage.multiRemove(remove);
    }
  } catch {
    const { storageDelete } = await import('@/services/storage/async');
    await Promise.all(FALLBACK_KEYS.map((key) => storageDelete(key)));
  }
}

export async function resetInMemorySessionState(): Promise<void> {
  // Dynamic imports break authStore ↔ clearLocalSession ↔ posStore require cycles.
  const [
    { useBranchStore },
    { usePosStore },
    { usePrintStore },
    { useThemeStore },
    { invalidatePrinterProfilesCache },
    { invalidateKitchenRoutingCache },
  ] = await Promise.all([
    import('@/store/branchStore'),
    import('@/store/posStore'),
    import('@/store/printStore'),
    import('@/store/themeStore'),
    import('@/services/printing/printerProfiles'),
    import('@/services/printing/kitchenRoutingResolver'),
  ]);
  invalidatePrinterProfilesCache();
  invalidateKitchenRoutingCache();
  useBranchStore.getState().clear();
  usePosStore.getState().resetSession();
  usePrintStore.getState().reset();
  useThemeStore.getState().setPrimaryHex(null);
}

export async function clearLocalSessionData(): Promise<void> {
  await clearPersistedAppData();
  await resetInMemorySessionState();
}

import { storageKeys } from '@/services/storage/keys';
import { withStorageTransaction, type StorageTransaction } from '@/services/storage/transaction';
import { getSessionGeneration } from './generation';
import { shouldPreserveAfterSessionClear } from '@/utils/sessionStoragePolicy';

/** Offline business rows survive session cleanup and are owner-scoped before display or sync. */

const FALLBACK_KEYS = [
  ...Object.values(storageKeys),
  storageKeys.heldCartsLocal,
  storageKeys.recentRoutes,
  storageKeys.reportsRecent,
].filter((key) => !shouldPreserveAfterSessionClear(key));

async function clearPersistedAppDataInTransaction(storage: StorageTransaction): Promise<void> {
  let invalidationWriteError: unknown;
  try {
    await storage.set(storageKeys.authSessionInvalidated, true);
  } catch (error) {
    invalidationWriteError = error;
  }
  try {
    await storage.secureDelete(storageKeys.authSession);
  } catch (error) {
    // SecureStore can transiently reject during lifecycle transitions; retry once before failing closed.
    try {
      await storage.secureDelete(storageKeys.authSession);
    } catch {
      throw invalidationWriteError ?? error;
    }
  }
  try {
    const allKeys = await storage.allKeys();
    const remove = allKeys.filter((key) => !shouldPreserveAfterSessionClear(key));
    if (remove.length > 0) {
      await storage.multiRemove(remove);
    }
  } catch {
    await Promise.all(FALLBACK_KEYS.map((key) => storage.delete(key)));
  }
  // The credential is confirmed deleted; a marker write failure is therefore not a stale-session risk.
  await storage.delete(storageKeys.authSessionInvalidated);
}

export async function clearPersistedAppData(): Promise<void> {
  await withStorageTransaction(clearPersistedAppDataInTransaction);
}

export async function resetInMemorySessionState(expectedGeneration?: number): Promise<void> {
  // Dynamic imports break authStore ↔ clearLocalSession ↔ posStore require cycles.
  const [{ useBranchStore }, { usePosStore }, { usePrintStore }, { useThemeStore }] =
    await Promise.all([
      import('@/store/branchStore'),
      import('@/store/posStore'),
      import('@/store/printStore'),
      import('@/store/themeStore'),
    ]);
  if (expectedGeneration !== undefined && expectedGeneration !== getSessionGeneration()) return;
  useBranchStore.getState().clear();
  usePosStore.getState().resetSession();
  usePrintStore.getState().reset();
  useThemeStore.getState().setPrimaryHex(null);
  const [{ invalidatePrinterProfilesCache }, { invalidatePrintJobsCache }, { resetPendingPrintDiagnostics }] = await Promise.all([
    import('@/services/printing/printerProfiles'),
    import('@/services/printing/printQueue'),
    import('@/services/printing/printDiagnostics'),
  ]);
  if (expectedGeneration !== undefined && expectedGeneration !== getSessionGeneration()) return;
  invalidatePrinterProfilesCache();
  invalidatePrintJobsCache();
  resetPendingPrintDiagnostics();
}

export async function clearLocalSessionData(expectedGeneration?: number): Promise<void> {
  let cleanupError: unknown;
  try {
    await withStorageTransaction(async (storage) => {
      await clearPersistedAppDataInTransaction(storage);
    });
  } catch (error) {
    cleanupError = error;
  }
  try {
    await resetInMemorySessionState(expectedGeneration);
  } catch (error) {
    cleanupError ??= error;
  }
  if (cleanupError) throw cleanupError;
}

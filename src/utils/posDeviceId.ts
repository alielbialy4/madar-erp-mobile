import { storageGet, storageKeys, storageSet } from '@/services/storage';
import { createUuid } from '@/utils/uuid';

export const MOBILE_CLIENT_VERSION = '1.0.0';

let cachedDeviceId: string | null = null;

export async function getOrCreateMobilePosDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  try {
    const existing = await storageGet<string>(storageKeys.posDeviceUuid);
    if (typeof existing === 'string' && existing.trim().length > 0) {
      cachedDeviceId = existing.trim();
      return cachedDeviceId;
    }
  } catch {
    /* fallback below */
  }
  const next = createUuid();
  cachedDeviceId = next;
  try {
    await storageSet(storageKeys.posDeviceUuid, next);
  } catch {
    /* ignore storage write error */
  }
  return next;
}

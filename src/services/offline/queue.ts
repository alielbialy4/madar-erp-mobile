import { storageGet, storageKeys, storageSet } from '@/services/storage';
import { createUuid } from '@/utils/uuid';
import { getCurrentOfflineOwner } from './offlineOwnership';
import { isOfflineRecordOwnedBy } from '@/utils/offlineOwnership';

export type OfflineMutation = {
  id: string;
  client_uuid: string;
  owner_user_id?: number | null;
  owner_tenant_slug?: string | null;
  idempotency_key: string;
  url: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  payload?: unknown;
  branch_id?: string | null;
  created_at_local: string;
  retry_count: number;
  status: 'pending' | 'syncing' | 'failed';
  last_error?: string | null;
};

async function readOfflineQueue(): Promise<OfflineMutation[]> {
  return (await storageGet<OfflineMutation[]>(storageKeys.offlineQueue)) ?? [];
}

/** Return only work owned by the current signed-in user and tenant. */
export async function getOfflineQueue(): Promise<OfflineMutation[]> {
  const [queue, owner] = await Promise.all([readOfflineQueue(), getCurrentOfflineOwner()]);
  return queue.filter((item) => isOfflineRecordOwnedBy(item, owner));
}

export async function enqueueOfflineMutation(input: Omit<OfflineMutation, 'id' | 'client_uuid' | 'idempotency_key' | 'created_at_local' | 'retry_count' | 'status'>): Promise<OfflineMutation> {
  const queue = await readOfflineQueue();
  const owner = await getCurrentOfflineOwner();
  const row: OfflineMutation = {
    ...input,
    owner_user_id: input.owner_user_id ?? owner.userId,
    owner_tenant_slug: input.owner_tenant_slug ?? owner.tenantSlug,
    id: createUuid(),
    client_uuid: createUuid(),
    idempotency_key: createUuid(),
    created_at_local: new Date().toISOString(),
    retry_count: 0,
    status: 'pending',
  };
  await storageSet(storageKeys.offlineQueue, [...queue, row]);
  return row;
}

export async function removeOfflineMutations(ids: Set<string>): Promise<void> {
  const queue = await readOfflineQueue();
  await storageSet(storageKeys.offlineQueue, queue.filter((item) => !ids.has(item.id)));
}

export async function markOfflineMutationFailed(id: string, message: string): Promise<void> {
  const queue = await readOfflineQueue();
  await storageSet(storageKeys.offlineQueue, queue.map((item) => item.id === id ? { ...item, retry_count: item.retry_count + 1, status: 'failed', last_error: message } : item));
}

export async function requeueOfflineMutations(ids?: Set<string>): Promise<number> {
  const queue = await readOfflineQueue();
  const owner = await getCurrentOfflineOwner();
  let count = 0;
  const next = queue.map((item) => {
    if (item.status !== 'failed') return item;
    if (!isOfflineRecordOwnedBy(item, owner)) return item;
    if (ids && !ids.has(item.id)) return item;
    count += 1;
    return { ...item, status: 'pending' as const, last_error: null };
  });
  await storageSet(storageKeys.offlineQueue, next);
  return count;
}

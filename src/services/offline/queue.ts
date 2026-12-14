import { storageGet, storageKeys, storageSet } from '@/services/storage';
import {
  recordMatchesOfflineOwner,
  stampOfflineOwnerFields,
} from '@/services/offline/offlineOwnership';
import { createUuid } from '@/utils/uuid';

export type OfflineMutation = {
  id: string;
  client_uuid: string;
  idempotency_key: string;
  tenant_slug?: string | null;
  user_id?: number | null;
  url: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  payload?: unknown;
  branch_id?: string | null;
  created_at_local: string;
  retry_count: number;
  status: 'pending' | 'syncing' | 'failed';
  last_error?: string | null;
};

async function readAllOfflineMutations(): Promise<OfflineMutation[]> {
  return (await storageGet<OfflineMutation[]>(storageKeys.offlineQueue)) ?? [];
}

export async function getOfflineQueue(): Promise<OfflineMutation[]> {
  const all = await readAllOfflineMutations();
  return all.filter((item) => recordMatchesOfflineOwner(item));
}

export async function enqueueOfflineMutation(input: Omit<OfflineMutation, 'id' | 'client_uuid' | 'idempotency_key' | 'created_at_local' | 'retry_count' | 'status'>): Promise<OfflineMutation> {
  const queue = await readAllOfflineMutations();
  const owner = stampOfflineOwnerFields({ tenantSlug: input.tenant_slug, userId: input.user_id });
  const row: OfflineMutation = {
    ...input,
    tenant_slug: owner.tenant_slug,
    user_id: owner.user_id,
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
  const queue = await readAllOfflineMutations();
  await storageSet(storageKeys.offlineQueue, queue.filter((item) => !ids.has(item.id)));
}

export async function markOfflineMutationFailed(id: string, message: string): Promise<void> {
  const queue = await readAllOfflineMutations();
  await storageSet(storageKeys.offlineQueue, queue.map((item) => item.id === id ? { ...item, retry_count: item.retry_count + 1, status: 'failed', last_error: message } : item));
}

export async function requeueOfflineMutations(ids?: Set<string>): Promise<number> {
  const queue = await readAllOfflineMutations();
  let count = 0;
  const next = queue.map((item) => {
    if (!recordMatchesOfflineOwner(item)) return item;
    if (item.status !== 'failed') return item;
    if (ids && !ids.has(item.id)) return item;
    count += 1;
    return { ...item, status: 'pending' as const, last_error: null };
  });
  await storageSet(storageKeys.offlineQueue, next);
  return count;
}

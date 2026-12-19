import { posAPI } from '@/api/pos';
import { useBranchStore } from '@/store/branchStore';
import { coercePendingOrderForSync } from '@/services/offline/coercePendingOrder';
import {
  failPendingOrder,
  getOrdersForSync,
  markOrderSynced,
  markOrdersSyncing,
  quarantinePendingOrder,
  resetOrdersToPending,
  resetSyncingOrdersToPending,
  toApiOfflineOrder,
} from '@/services/offline/posOrders';
import { getOfflineQueue, markOfflineMutationFailed, removeOfflineMutations } from '@/services/offline/queue';
import { apiClient } from '@/api/client';
import { printEngine } from '@/services/printing/printEngine';
import { normalizeApiError } from '@/utils/errors';
import type { OfflinePosOrderRecord } from '@/types/offline';

let syncing = false;
let intervalId: ReturnType<typeof setInterval> | null = null;

export type SyncResult = { pushed: number; errors: string[]; skipped?: boolean };

function getAuthToken(): string | null | undefined {
  // Lazy require avoids syncEngine ↔ posStore/authStore init cycles.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/store/authStore').useAuthStore.getState().token;
}

function getOpenShiftId(): string | null | undefined {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/store/posStore').usePosStore.getState().openShiftId;
}

function getIsOnline(): boolean {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return Boolean(require('@/store/networkStore').useNetworkStore.getState().isOnline);
}

function reportNetworkUnreachable(): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@/store/networkStore').useNetworkStore.getState().reportBackendUnreachable();
}

function isConnectivityOrAuthHold(category?: string): boolean {
  return category === 'auth' || category === 'network';
}

function refreshPosPendingOrders(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    void require('@/store/posStore').usePosStore?.getState?.()?.refreshPendingOrders?.();
  } catch {
    // Store unavailable in isolated Node unit tests.
  }
}

function reloadPosCatalog(): void {
  if (!useBranchStore.getState().activeBranch?.id) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  void require('@/store/posStore').usePosStore.getState().loadCatalog({ silent: true });
}

export function canSync(): { ok: boolean; reason?: string } {
  const token = getAuthToken();
  if (!token) return { ok: false, reason: 'لا يوجد جلسة دخول' };
  return { ok: true };
}

export async function syncOfflineMutations(): Promise<SyncResult> {
  const queue = await getOfflineQueue();
  if (!queue.length) return { pushed: 0, errors: [] };
  const errors: string[] = [];
  const done = new Set<string>();
  for (const item of queue.filter((q) => q.status === 'pending')) {
    try {
      await apiClient.request({
        url: item.url,
        method: item.method,
        data: item.payload,
        headers: {
          ...(item.branch_id ? { 'X-Branch-Id': item.branch_id } : {}),
          'Idempotency-Key': item.idempotency_key || item.client_uuid || item.id,
          'X-Client-UUID': item.client_uuid || item.id,
        },
      });
      done.add(item.id);
    } catch (err) {
      const normalized = normalizeApiError(err);
      errors.push(`${item.url}: ${normalized.message}`);
      if (isConnectivityOrAuthHold(normalized.category)) {
        if (normalized.category === 'network') {
          reportNetworkUnreachable();
        }
        break;
      }
      await markOfflineMutationFailed(item.id, normalized.message);
    }
  }
  if (done.size > 0) {
    await removeOfflineMutations(done);
    void import('@/services/cache/domainInvalidation').then(({ emitDomainInvalidation }) =>
      emitDomainInvalidation('sales', 'vaults', 'inventory', 'shifts', 'customers', 'expenses', 'purchases', 'suppliers'),
    );
  }
  return { pushed: done.size, errors };
}

export async function syncPendingPosOrders(options?: { ignoreBackoff?: boolean }): Promise<SyncResult> {
  const guard = canSync();
  if (!guard.ok) return { pushed: 0, errors: [], skipped: true };

  try {
    await resetSyncingOrdersToPending();

    const rawOrders = await getOrdersForSync({ ignoreBackoff: options?.ignoreBackoff });
    if (!rawOrders.length) return { pushed: 0, errors: [] };

    const errors: string[] = [];
    let pushed = 0;
    const toSend: OfflinePosOrderRecord[] = [];

    for (const raw of rawOrders) {
      const fixed = coercePendingOrderForSync(raw);
      if (!fixed) {
        const id = raw.client_order_id || raw.client_uuid;
        const msg = 'طلب محلي بدون بنود صالحة — تم إيقافه للمراجعة';
        if (id) {
          await quarantinePendingOrder(id, msg, 'invalid_offline_items');
        }
        errors.push(`${id || '—'}: ${msg}`);
        continue;
      }
      const branchId = String(fixed.branch_id || '').trim();
      if (!branchId) {
        const msg = 'طلب بدون فرع — لا يمكن مزامنته بأمان';
        errors.push(`${fixed.client_uuid}: ${msg}`);
        await quarantinePendingOrder(fixed.client_order_id, msg, 'missing_branch_id');
        continue;
      }
      toSend.push(fixed);
    }

    if (!toSend.length) {
      return { pushed: 0, errors };
    }

    const byBranch = new Map<string, OfflinePosOrderRecord[]>();
    for (const order of toSend) {
      const group = byBranch.get(order.branch_id) ?? [];
      group.push(order);
      byBranch.set(order.branch_id, group);
    }

    for (const [branchId, branchOrders] of byBranch.entries()) {
      const clientIds = branchOrders.map((o) => o.client_order_id);
      await markOrdersSyncing(clientIds);

      try {
        const openShiftId = getOpenShiftId();
        const apiOrders = branchOrders.map((order) => toApiOfflineOrder(order, openShiftId));
        const response = await posAPI.pushOfflineOrders(apiOrders, branchId);

        if (response.status !== 'success' || !Array.isArray(response.data)) {
          const msg = response.message || `فشل مزامنة الفرع ${branchId}: استجابة غير صالحة من الخادم`;
          errors.push(msg);
          await resetOrdersToPending(clientIds, msg);
          continue;
        }

        const rows = response.data;
        const done = new Set<string>();
        const failed = new Set<string>();

        for (const row of rows) {
          if (row.status === 'created' || row.status === 'duplicate') {
            done.add(row.client_uuid);
            pushed += 1;
            await markOrderSynced(row.client_uuid, row.sale_id, row.invoice_number ?? null);
          } else if (row.status === 'conflict' || row.status === 'error') {
            const msg = row.message ?? 'فشل مزامنة الطلب';
            const errorCode = row.code ?? (row.status === 'conflict' ? 'conflict' : 'server_rejected');
            errors.push(`${row.client_uuid}: ${msg}`);
            failed.add(row.client_uuid);
            await quarantinePendingOrder(row.client_uuid, msg, errorCode);
          } else if (row.client_uuid) {
            const msg = `استجابة غير متوقعة من الخادم (${row.status ?? 'unknown'})`;
            errors.push(`${row.client_uuid}: ${msg}`);
            failed.add(row.client_uuid);
            await failPendingOrder(row.client_uuid, msg, { scheduleBackoff: true });
          }
        }

        const unhandled = clientIds.filter((id) => !done.has(id) && !failed.has(id));
        if (unhandled.length > 0) {
          const msg = 'لم يُرجع الخادم نتيجة لهذا الطلب';
          errors.push(...unhandled.map((id) => `${id}: ${msg}`));
          await resetOrdersToPending(unhandled, msg);
        }
      } catch (err) {
        const normalized = normalizeApiError(err);
        errors.push(normalized.message);
        if (isConnectivityOrAuthHold(normalized.category)) {
          await resetOrdersToPending(clientIds, normalized.message);
          if (normalized.category === 'network') {
            reportNetworkUnreachable();
          }
          break;
        }
        if (
          normalized.category === 'validation' ||
          normalized.category === 'conflict' ||
          normalized.category === 'client'
        ) {
          // Serialize AsyncStorage queue mutations to avoid lost-update races (DEF-SYNC-001).
          for (const id of clientIds) {
            await quarantinePendingOrder(id, normalized.message, normalized.code ?? normalized.category);
          }
        } else {
          for (const id of clientIds) {
            await failPendingOrder(id, normalized.message, {
              errorCode: normalized.code,
              scheduleBackoff: true,
            });
          }
        }
      }
    }

    refreshPosPendingOrders();

    if (pushed > 0) {
      reloadPosCatalog();
      void import('@/services/cache/domainInvalidation').then(({ emitDomainInvalidation }) =>
        emitDomainInvalidation('sales', 'vaults', 'inventory', 'shifts', 'customers'),
      );
    }

    return { pushed, errors };
  } catch (err) {
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.error('[sync] syncPendingPosOrders failed', err instanceof Error ? err.stack : err);
    }
    const normalized = normalizeApiError(err);
    return { pushed: 0, errors: [normalized.message] };
  }
}

export async function syncAll(options?: { ignoreBackoff?: boolean }): Promise<SyncResult> {
  if (syncing) return { pushed: 0, errors: [], skipped: true };
  if (!getIsOnline()) return { pushed: 0, errors: [], skipped: true };
  const guard = canSync();
  if (!guard.ok) return { pushed: 0, errors: guard.reason ? [guard.reason] : [], skipped: true };

  syncing = true;
  try {
    const { flushPendingTakeawayJournal } = await import('@/services/offline/flushPendingTakeawayJournal');
    const branchId = useBranchStore.getState().activeBranch?.id ?? null;
    const [mutations, pos, takeaway] = await Promise.all([
      syncOfflineMutations(),
      syncPendingPosOrders({ ignoreBackoff: options?.ignoreBackoff }),
      branchId ? flushPendingTakeawayJournal(branchId) : Promise.resolve({ flushed: 0, errors: [], conflicts: 0 }),
    ]);
    void printEngine.processPendingQueue();
    const result = {
      pushed: mutations.pushed + pos.pushed + takeaway.flushed,
      errors: [...mutations.errors, ...pos.errors, ...takeaway.errors],
    };
    // Skip empty success bookkeeping so idle 60s ticks don't rewrite storage.
    if (result.pushed > 0 && result.errors.length === 0) {
      const { recordSyncSuccessAt } = await import('@/hooks/useHeaderOfflineAttention');
      void recordSyncSuccessAt();
    }
    return result;
  } finally {
    syncing = false;
  }
}

export function startSyncInterval(ms = 60_000): () => void {
  stopSyncInterval();
  intervalId = setInterval(() => {
    void syncAll();
  }, ms);
  return stopSyncInterval;
}

export function stopSyncInterval(): void {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

export function isSyncInProgress(): boolean {
  return syncing;
}

import { posAPI } from '@/api/pos';
import { diningAPI } from '@/api/dining';
import { syncAPI } from '@/api/sync';
import { useBranchStore } from '@/store/branchStore';
import { coercePendingOrderForSync } from '@/services/offline/coercePendingOrder';
import {
  failPendingOrder,
  getOrdersForSync,
  getPendingOrders,
  markOrderSynced,
  markOrdersSyncing,
  quarantinePendingOrder,
  removePendingOrders,
  resetOrdersToPending,
  resetSyncingOrdersToPending,
  toApiOfflineOrder,
} from '@/services/offline/posOrders';
import { getOfflineQueue, markOfflineMutationFailed, removeOfflineMutations } from '@/services/offline/queue';
import {
  getTableOpsQueue,
  markTableOpFailed,
  removeFailedTableOpById,
} from '@/services/offline/tableOps';
import { apiClient } from '@/api/client';
import { printEngine } from '@/services/printing/printEngine';
import type { OfflinePosOrderRecord } from '@/types/offline';
import { getCurrentOfflineOwner } from '@/services/offline/offlineOwnership';
import { isOfflineRecordOwnedBy } from '@/utils/offlineOwnership';
import { MOBILE_CLIENT_VERSION, getOrCreateMobilePosDeviceId } from '@/utils/posDeviceId';
import { normalizeApiError } from '@/utils/errors';

let syncing = false;
let intervalId: ReturnType<typeof setInterval> | null = null;
let authQuarantineActive = false;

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

function reloadPosCatalog(): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  void require('@/store/posStore').usePosStore.getState().loadCatalog();
}

export function clearSyncAuthQuarantine(): void {
  authQuarantineActive = false;
}

export function isSyncAuthQuarantined(): boolean {
  return authQuarantineActive;
}

export function canSync(): { ok: boolean; reason?: string } {
  const token = getAuthToken();
  const branch = useBranchStore.getState().activeBranch;
  if (!token) return { ok: false, reason: 'لا يوجد جلسة دخول' };
  if (!branch?.id) return { ok: false, reason: 'يجب اختيار فرع' };
  if (authQuarantineActive) return { ok: false, reason: 'توقفت المزامنة التلقائية لحين إعادة تسجيل الدخول أو تأكيد الصلاحية' };
  return { ok: true };
}

function isAuthOrScopeRejection(err: unknown): boolean {
  const normalized = normalizeApiError(err);
  if (normalized.status === 401) return true;
  if (normalized.status === 403) {
    const rawCode = String(
      (err as { response?: { data?: { code?: unknown; error_code?: unknown } } })?.response?.data?.code ??
        (err as { response?: { data?: { error_code?: unknown } } })?.response?.data?.error_code ??
        '',
    ).toLowerCase();
    return rawCode !== 'plan_feature_disabled';
  }
  return false;
}

function isAmbiguousTransportError(err: unknown): boolean {
  const normalized = normalizeApiError(err);
  if (!normalized.status) return true;
  return normalized.status === 408 || normalized.status === 502 || normalized.status === 503 || normalized.status === 504;
}

async function emitBestEffortAudit(branchId: string, clientUuid: string, event: string, metadata?: Record<string, unknown>): Promise<void> {
  if (!branchId || !clientUuid) return;
  try {
    const deviceId = await getOrCreateMobilePosDeviceId();
    await syncAPI.postPosAuditEvents(
      [
        {
          client_uuid: clientUuid,
          event,
          occurred_at: new Date().toISOString(),
          device_id: deviceId,
          branch_id: branchId,
          metadata,
        },
      ],
      branchId,
    );
  } catch {
    /* audit post is best-effort */
  }
}

export async function publishDeviceHeartbeatBestEffort(branchId?: string | null): Promise<void> {
  const resolvedBranchId = branchId ?? useBranchStore.getState().activeBranch?.id ?? null;
  if (!resolvedBranchId || !getAuthToken()) return;
  try {
    const deviceId = await getOrCreateMobilePosDeviceId();
    const all = await getPendingOrders();
    const branchScoped = all.filter((o) => String(o.branch_id) === String(resolvedBranchId));
    const pendingUuids = branchScoped.filter((o) => o.status === 'pending' || o.status === 'syncing').map((o) => o.client_uuid);
    const failedUuids = branchScoped.filter((o) => o.status === 'failed').map((o) => o.client_uuid);
    await syncAPI.postDeviceHeartbeat({
      device_id: deviceId,
      branch_id: String(resolvedBranchId),
      app_version: MOBILE_CLIENT_VERSION,
      shift_id: getOpenShiftId() ?? undefined,
      pending_client_uuids: pendingUuids,
      failed_client_uuids: failedUuids,
    });
  } catch {
    /* heartbeat is best-effort */
  }
}

export async function syncOfflineTableOps(): Promise<SyncResult> {
  const queue = await getTableOpsQueue();
  const pending = queue.filter((op) => op.status === 'pending');
  if (!pending.length) return { pushed: 0, errors: [] };
  const errors: string[] = [];
  let pushed = 0;

  for (const op of pending) {
    try {
      const payload = (op.payload ?? {}) as Record<string, unknown>;
      const tableId = String(payload.table_id ?? payload.source_table_id ?? '');
      if (!tableId) {
        await markTableOpFailed(op.id, 'معرف الطاولة مفقود في العملية المحلية');
        errors.push(`${op.op_type}: معرف الطاولة مفقود`);
        continue;
      }
      if (op.op_type === 'sync_draft') {
        await diningAPI.syncOrderDraft(tableId, payload.draft as never);
      } else if (op.op_type === 'dispatch_kitchen') {
        await diningAPI.dispatchKitchen(tableId, { client_op_id: op.client_uuid });
      } else if (op.op_type === 'transfer_table' && payload.target_table_id) {
        await diningAPI.transferOrder(tableId, String(payload.target_table_id));
      } else if (op.op_type === 'merge_table' && payload.target_table_id) {
        await diningAPI.mergeOrder(tableId, String(payload.target_table_id));
      } else if (op.op_type === 'release_table') {
        await diningAPI.releaseForPos(tableId);
      } else if (op.op_type === 'settle_table' && payload.settle) {
        await diningAPI.settleOrder(tableId, {
          ...(payload.settle as Record<string, unknown>),
          client_op_id: op.client_uuid,
        });
      } else {
        await apiClient.request({
          url: String(payload.url ?? `/pos/tables/${tableId}/order/draft`),
          method: (String(payload.method ?? 'POST') as 'POST' | 'PUT'),
          data: payload.body ?? payload,
          headers: {
            ...(op.branch_id ? { 'X-Branch-Id': op.branch_id } : {}),
            'Idempotency-Key': op.client_uuid,
          },
        });
      }
      await removeFailedTableOpById(op.id);
      pushed += 1;
    } catch (err) {
      if (isAuthOrScopeRejection(err)) {
        authQuarantineActive = true;
        errors.push('توقفت مزامنة عمليات الطاولات بسبب انتهاء الجلسة أو الصلاحية');
        break;
      }
      const msg = normalizeApiError(err).message;
      errors.push(`${op.op_type}: ${msg}`);
      await markTableOpFailed(op.id, msg);
    }
  }
  return { pushed, errors };
}

export async function syncOfflineMutations(): Promise<SyncResult> {
  const queue = await getOfflineQueue();
  const owner = await getCurrentOfflineOwner();
  const ownedQueue = queue.filter((item) => isOfflineRecordOwnedBy(item, owner));
  if (!ownedQueue.length) return { pushed: 0, errors: [] };
  const errors: string[] = [];
  const done = new Set<string>();
  for (const item of ownedQueue.filter((q) => q.status === 'pending')) {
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
      if (isAuthOrScopeRejection(err)) {
        authQuarantineActive = true;
        errors.push(`${item.url}: تتطلب إعادة مصادقة`);
        break;
      }
      const message = err instanceof Error ? err.message : 'فشل المزامنة';
      errors.push(`${item.url}: ${message}`);
      await markOfflineMutationFailed(item.id, message);
    }
  }
  await removeOfflineMutations(done);
  return { pushed: done.size, errors };
}

export async function syncPendingPosOrders(): Promise<SyncResult> {
  const guard = canSync();
  if (!guard.ok) return { pushed: 0, errors: [], skipped: true };

  try {
    await resetSyncingOrdersToPending();

    const rawOrders = await getOrdersForSync();
    if (!rawOrders.length) return { pushed: 0, errors: [] };

    const errors: string[] = [];
    let pushed = 0;
    const toSend: OfflinePosOrderRecord[] = [];
    const activeBranchId = useBranchStore.getState().activeBranch?.id ?? '';

    for (const raw of rawOrders) {
      const fixed = coercePendingOrderForSync(raw);
      if (!fixed) {
        // ZERO DATA LOSS (OFF-01): NEVER delete uncoercible local financial orders!
        // Quarantine them in `failed` state for supervised operator/support inspection.
        const id = raw.client_order_id || raw.client_uuid;
        const msg = 'طلب محلي غير مكتمل البنود — تم عزله للمراجعة الإشرافية دون حذفه';
        errors.push(`${id || '—'}: ${msg}`);
        if (id) {
          await quarantinePendingOrder(id, {
            code: 'MALFORMED_LOCAL_PAYLOAD',
            allowedActions: ['export_diagnostic'],
            message: msg,
          });
          void emitBestEffortAudit(raw.branch_id || activeBranchId, raw.client_uuid || id, 'quarantined_malformed_payload', {
            local_order_id: raw.local_order_id,
          });
        }
        continue;
      }
      const branchId = String(fixed.branch_id || '').trim();
      if (!branchId) {
        const msg = 'طلب بدون فرع — لا يمكن مزامنته بأمان';
        errors.push(`${fixed.client_uuid}: ${msg}`);
        await quarantinePendingOrder(fixed.client_order_id, {
          code: 'MISSING_BRANCH_SCOPE',
          allowedActions: ['export_diagnostic'],
          message: msg,
        });
        continue;
      }
      toSend.push(fixed);
    }

    if (!toSend.length) {
      return { pushed: 0, errors };
    }

    const deviceId = await getOrCreateMobilePosDeviceId();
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
        const response = await posAPI.pushOfflineOrders(apiOrders, branchId, {
          'X-Device-Id': deviceId,
          'X-Client-Version': MOBILE_CLIENT_VERSION,
        });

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
            const numericSaleId = Number(row.sale_id);
            if (!Number.isFinite(numericSaleId) || numericSaleId <= 0) {
              // OFF-01: Never delete local order unless server proves commit with a positive `sale_id`!
              const msg = 'أكّد الخادم العملية بدون معرف فاتورة (sale_id) — تم الاحتفاظ بالنسخة المحلية للمطابقة';
              errors.push(`${row.client_uuid}: ${msg}`);
              failed.add(row.client_uuid);
              await quarantinePendingOrder(row.client_uuid, {
                code: 'MISSING_SERVER_SALE_ID',
                allowedActions: ['reconcile'],
                message: msg,
              });
              continue;
            }
            done.add(row.client_uuid);
            pushed += 1;
            await markOrderSynced(row.client_uuid, numericSaleId, row.invoice_number ?? null);
          } else if (row.status === 'conflict') {
            const conflictCode = row.code ?? 'SERVER_CONFLICT';
            const sourceOrder = branchOrders.find((o) => o.client_uuid === row.client_uuid);
            if (
              sourceOrder &&
              (conflictCode === 'IDEMPOTENCY_CONFLICT' || conflictCode === 'POS_RECEIPT_IDENTITY_COLLISION')
            ) {
              try {
                const recRes = await syncAPI.reconcileOfflineOrder(
                  row.client_uuid,
                  toApiOfflineOrder(sourceOrder, openShiftId) as unknown as Record<string, unknown>,
                  branchId,
                );
                const recSaleId = Number(recRes.data?.sale_id ?? recRes.sale_id ?? 0);
                if (
                  (recRes.outcome === 'acknowledged' || recRes.data?.economics_match === true) &&
                  Number.isFinite(recSaleId) &&
                  recSaleId > 0
                ) {
                  done.add(row.client_uuid);
                  pushed += 1;
                  await markOrderSynced(row.client_uuid, recSaleId, recRes.data?.invoice_number ?? null);
                  continue;
                }
              } catch {
                /* fall through to quarantine */
              }
            }
            const msg = row.message ?? 'طلب المزامنة يحتاج مراجعة';
            errors.push(`${row.client_uuid}: ${msg}`);
            failed.add(row.client_uuid);
            await quarantinePendingOrder(row.client_uuid, {
              code: conflictCode,
              allowedActions: row.allowed_actions,
              message: msg,
            });
          } else if (row.status === 'error') {
            const msg = row.message ?? 'فشل مزامنة الطلب';
            errors.push(`${row.client_uuid}: ${msg}`);
            failed.add(row.client_uuid);
            if (row.code) {
              await quarantinePendingOrder(row.client_uuid, {
                code: row.code,
                allowedActions: row.allowed_actions ?? [],
                message: msg,
              });
            } else {
              await failPendingOrder(row.client_uuid, msg);
            }
          } else if (row.client_uuid) {
            const msg = `استجابة غير متوقعة من الخادم (${row.status ?? 'unknown'})`;
            errors.push(`${row.client_uuid}: ${msg}`);
            failed.add(row.client_uuid);
            await failPendingOrder(row.client_uuid, msg);
          }
        }

        const unhandled = clientIds.filter((id) => !done.has(id) && !failed.has(id));
        if (unhandled.length > 0) {
          const msg = 'لم يُرجع الخادم نتيجة لهذا الطلب';
          errors.push(...unhandled.map((id) => `${id}: ${msg}`));
          await resetOrdersToPending(unhandled, msg);
        }

        await removePendingOrders(done);
        void publishDeviceHeartbeatBestEffort(branchId);
      } catch (err) {
        if (isAuthOrScopeRejection(err)) {
          // OFF-3: Halt auto-sync immediately on 401/403 without burning retry budgets!
          authQuarantineActive = true;
          const msg = 'تتطلب المزامنة إعادة تسجيل الدخول أو التحقق من صلاحية الفرع (POS_AUTH_REQUIRED)';
          errors.push(msg);
          for (const clientId of clientIds) {
            await quarantinePendingOrder(clientId, {
              code: 'POS_AUTH_REQUIRED',
              allowedActions: [],
              message: msg,
            });
          }
          break;
        }
        if (isAmbiguousTransportError(err)) {
          // Read-only reconcile probe for orders whose commit response may have been lost in transit.
          const openShiftId = getOpenShiftId();
          const reconciledIds = new Set<string>();
          for (const ord of branchOrders) {
            try {
              const recRes = await syncAPI.reconcileOfflineOrder(
                ord.client_uuid,
                toApiOfflineOrder(ord, openShiftId) as unknown as Record<string, unknown>,
                branchId,
              );
              const recSaleId = Number(recRes.data?.sale_id ?? recRes.sale_id ?? 0);
              if (
                (recRes.outcome === 'acknowledged' || recRes.data?.economics_match === true) &&
                Number.isFinite(recSaleId) &&
                recSaleId > 0
              ) {
                reconciledIds.add(ord.client_order_id);
                pushed += 1;
                await markOrderSynced(ord.client_order_id, recSaleId, recRes.data?.invoice_number ?? null);
              }
            } catch {
              /* still offline or unreachable; keep pending */
            }
          }
          if (reconciledIds.size > 0) {
            await removePendingOrders(reconciledIds);
          }
          const remainingIds = clientIds.filter((id) => !reconciledIds.has(id));
          if (remainingIds.length > 0) {
            const message = normalizeApiError(err).message || 'انقطع الاتصال أثناء المزامنة';
            errors.push(message);
            await resetOrdersToPending(remainingIds, message);
          }
          continue;
        }
        const message = normalizeApiError(err).message || 'فشل مزامنة طلبات نقطة البيع';
        errors.push(message);
        await resetOrdersToPending(clientIds, message);
      }
    }

    if (pushed > 0) {
      reloadPosCatalog();
    }

    return { pushed, errors };
  } catch (err) {
    if (__DEV__) {
      console.error('[sync] syncPendingPosOrders failed', err instanceof Error ? err.stack : err);
    }
    const message = err instanceof Error ? err.message : 'فشل مزامنة طلبات نقطة البيع';
    return { pushed: 0, errors: [message] };
  }
}

export async function syncAll(options?: { clearAuthQuarantine?: boolean }): Promise<SyncResult> {
  if (options?.clearAuthQuarantine) {
    authQuarantineActive = false;
  }
  if (syncing) return { pushed: 0, errors: [], skipped: true };
  if (getAuthToken() && !useBranchStore.getState().contextReady) {
    try {
      await useBranchStore
        .getState()
        .loadBranches(useBranchStore.getState().activeBranch?.id ?? null);
    } catch {
      /* apiClient remains fail-closed if branch verification still cannot reach server */
    }
  }
  const guard = canSync();
  if (!guard.ok) return { pushed: 0, errors: guard.reason ? [guard.reason] : [], skipped: true };

  syncing = true;
  try {
    const [mutations, tableOps, pos] = await Promise.all([
      syncOfflineMutations(),
      syncOfflineTableOps(),
      syncPendingPosOrders(),
    ]);
    void printEngine.processPendingQueue();
    const result = {
      pushed: mutations.pushed + tableOps.pushed + pos.pushed,
      errors: [...mutations.errors, ...tableOps.errors, ...pos.errors],
    };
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

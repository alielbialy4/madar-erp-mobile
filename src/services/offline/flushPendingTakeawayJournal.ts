import { pendingTakeawayAPI } from '@/api/pendingTakeaway';
import {
  getPendingTakeawayJournalOrder,
  listPendingTakeawayJournalOrders,
  mapJournalActionToSyncAction,
  markPendingTakeawayJournalOps,
  unsyncedJournalOps,
  type PendingTakeawayJournalOp,
  type PendingTakeawayJournalOrder,
} from './pendingTakeawayJournal';

function toSyncOps(ops: PendingTakeawayJournalOp[]) {
  const mapped: Array<{
    seq: number;
    client_op_id: string;
    action: 'create' | 'update' | 'kitchen_ack' | 'settle' | 'cancel';
    payload: Record<string, unknown>;
  }> = [];
  for (const op of ops) {
    const action = mapJournalActionToSyncAction(op.action);
    if (!action) continue;
    mapped.push({
      seq: op.seq,
      client_op_id: op.clientOpId,
      action,
      payload: { ...op.payload },
    });
  }
  return mapped;
}

async function applySyncResult(
  order: PendingTakeawayJournalOrder,
  pending: PendingTakeawayJournalOp[],
  result: {
    status?: string;
    code?: string;
    message?: string;
    sale_id?: number | null;
    operations?: Array<{
      client_op_id?: string | null;
      status?: string;
      code?: string;
      message?: string;
      sale_id?: number;
      cart_revision?: number;
    }>;
    data?: { id?: number; cart_revision?: number | null };
  },
): Promise<{ ok: boolean; errors: string[]; conflict: boolean }> {
  const errors: string[] = [];
  let conflict = false;
  const saleId = Number(result.sale_id ?? result.data?.id ?? order.saleId ?? 0) || order.saleId;
  const rows = Array.isArray(result.operations) ? result.operations : [];
  const byOpId = new Map(rows.map((row) => [String(row.client_op_id ?? ''), row]));

  for (const op of pending) {
    const row = byOpId.get(op.clientOpId);
    const status = String(row?.status ?? (result.status === 'success' ? 'synced' : 'failed'));
    if (status === 'synced') {
      await markPendingTakeawayJournalOps({
        clientUuid: order.clientUuid,
        clientOpIds: [op.clientOpId],
        syncStatus: 'synced',
        saleId,
        cartRevision: row?.cart_revision ?? result.data?.cart_revision ?? null,
        localStatus: 'SYNCED',
      });
      continue;
    }
    if (status === 'skipped') continue;
    const isConflict = status === 'conflict' || result.status === 'conflict';
    conflict = conflict || isConflict;
    const message = row?.message || result.message || 'offline_takeaway_sync_failed';
    errors.push(message);
    await markPendingTakeawayJournalOps({
      clientUuid: order.clientUuid,
      clientOpIds: [op.clientOpId],
      syncStatus: isConflict ? 'conflict' : 'failed',
      saleId,
      error: message,
      localStatus: isConflict ? 'CONFLICT_NEEDS_REVIEW' : undefined,
    });
  }

  return { ok: errors.length === 0 && !conflict, errors, conflict };
}

export async function flushPendingTakeawayJournalOrder(
  clientUuid: string,
): Promise<{ ok: boolean; errors: string[]; conflict: boolean }> {
  const order = await getPendingTakeawayJournalOrder(clientUuid);
  if (!order) return { ok: true, errors: [], conflict: false };
  const pending = unsyncedJournalOps(order);
  if (pending.length === 0) return { ok: true, errors: [], conflict: false };

  await markPendingTakeawayJournalOps({
    clientUuid,
    clientOpIds: pending.map((op) => op.clientOpId),
    syncStatus: 'syncing',
  });

  try {
    const result = await pendingTakeawayAPI.offlineSync({
      client_uuid: order.clientUuid,
      branch_id: order.branchId,
      shift_id: order.shiftId,
      pos_register_id: order.posRegisterId,
      register_session_id: order.registerSessionId,
      operations: toSyncOps(pending),
    });
    return await applySyncResult(order, pending, result);
  } catch (error) {
    const parsed = (error as { response?: { status?: number; data?: Record<string, unknown> } })?.response;
    const data = parsed?.data;
    if (data && Array.isArray(data.operations)) {
      return applySyncResult(order, pending, data as Parameters<typeof applySyncResult>[2]);
    }
    const message = error instanceof Error ? error.message : 'offline_takeaway_sync_failed';
    await markPendingTakeawayJournalOps({
      clientUuid,
      clientOpIds: pending.map((op) => op.clientOpId),
      syncStatus: 'failed',
      error: message,
    });
    return { ok: false, errors: [message], conflict: false };
  }
}

export async function flushPendingTakeawayJournal(branchId?: string | null): Promise<{
  flushed: number;
  errors: string[];
  conflicts: number;
}> {
  const orders = await listPendingTakeawayJournalOrders(branchId);
  let flushed = 0;
  let conflicts = 0;
  const errors: string[] = [];
  for (const order of orders) {
    if (unsyncedJournalOps(order).length === 0) continue;
    const result = await flushPendingTakeawayJournalOrder(order.clientUuid);
    if (result.ok) flushed += 1;
    if (result.conflict) conflicts += 1;
    errors.push(...result.errors);
  }
  return { flushed, errors, conflicts };
}

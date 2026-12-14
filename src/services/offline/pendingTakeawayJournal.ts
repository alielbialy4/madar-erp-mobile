/**
 * Lean mobile port of web `pendingTakeawayJournal` for offline create/cancel/settle ops.
 * Full kitchen-intent state machine remains web-parity incomplete (CERT-GAP-003 residual).
 */
import { storageGetArray, storageSet } from '@/services/storage/async';
import { storageKeys } from '@/services/storage/keys';
import {
  recordMatchesOfflineOwner,
  stampOfflineOwnerFields,
} from '@/services/offline/offlineOwnership';
import { createUuid } from '@/utils/uuid';
import type { PendingTakeawayDraftPayload } from '@/api/pendingTakeaway';

export type PendingTakeawayJournalAction =
  | 'CREATE_PENDING'
  | 'UPDATE_PENDING'
  | 'SETTLE_PENDING'
  | 'CANCEL_PENDING'
  | 'KITCHEN_PRINT_ACK'
  | 'KITCHEN_PRINT_UNCERTAIN';

export type PendingTakeawayOpSyncStatus = 'pending' | 'syncing' | 'synced' | 'conflict' | 'failed';

export type PendingTakeawayJournalOp = {
  clientOpId: string;
  seq: number;
  action: PendingTakeawayJournalAction;
  payload: Record<string, unknown>;
  syncStatus: PendingTakeawayOpSyncStatus;
  lastError: string | null;
  createdAt: string;
  syncedAt: string | null;
};

export type PendingTakeawayJournalOrder = {
  clientUuid: string;
  branchId: string;
  tenantId: string | null;
  tenant_slug?: string | null;
  user_id?: number | null;
  origin: 'local' | 'server';
  saleId: number | null;
  cartRevision: number | null;
  shiftId: string | null;
  posRegisterId: string | null;
  registerSessionId: string | null;
  localStatus: string;
  nextSeq: number;
  ops: PendingTakeawayJournalOp[];
  updatedAt: string;
  label?: string | null;
  total?: number | null;
};

function isOrder(row: unknown): row is PendingTakeawayJournalOrder {
  if (!row || typeof row !== 'object') return false;
  const rec = row as PendingTakeawayJournalOrder;
  return typeof rec.clientUuid === 'string' && Array.isArray(rec.ops);
}

async function readAll(): Promise<PendingTakeawayJournalOrder[]> {
  return storageGetArray(storageKeys.pendingTakeawayJournal, isOrder);
}

async function writeAll(rows: PendingTakeawayJournalOrder[]): Promise<void> {
  await storageSet(storageKeys.pendingTakeawayJournal, rows);
}

export function mapJournalActionToSyncAction(
  action: PendingTakeawayJournalAction,
): 'create' | 'update' | 'kitchen_ack' | 'settle' | 'cancel' | null {
  switch (action) {
    case 'CREATE_PENDING':
      return 'create';
    case 'UPDATE_PENDING':
      return 'update';
    case 'KITCHEN_PRINT_ACK':
    case 'KITCHEN_PRINT_UNCERTAIN':
      return 'kitchen_ack';
    case 'SETTLE_PENDING':
      return 'settle';
    case 'CANCEL_PENDING':
      return 'cancel';
    default:
      return null;
  }
}

export function unsyncedJournalOps(order: PendingTakeawayJournalOrder): PendingTakeawayJournalOp[] {
  return order.ops.filter((op) => op.syncStatus === 'pending' || op.syncStatus === 'failed');
}

export async function listPendingTakeawayJournalOrders(branchId?: string | null): Promise<PendingTakeawayJournalOrder[]> {
  const rows = (await readAll()).filter((row) =>
    recordMatchesOfflineOwner({
      tenant_slug: row.tenant_slug ?? row.tenantId,
      user_id: row.user_id,
    }),
  );
  if (!branchId) return rows;
  return rows.filter((row) => row.branchId === branchId);
}

export async function getPendingTakeawayJournalOrder(clientUuid: string): Promise<PendingTakeawayJournalOrder | null> {
  const rows = await listPendingTakeawayJournalOrders();
  return rows.find((row) => row.clientUuid === clientUuid) ?? null;
}

export async function ensurePendingTakeawayJournalOrder(input: {
  clientUuid: string;
  branchId: string;
  tenantId?: string | null;
  shiftId?: string | null;
  posRegisterId?: string | null;
  registerSessionId?: string | null;
  origin?: 'local' | 'server';
  saleId?: number | null;
  label?: string | null;
  total?: number | null;
}): Promise<PendingTakeawayJournalOrder> {
  const rows = await readAll();
  const existing = rows.find((row) => row.clientUuid === input.clientUuid);
  if (existing) return existing;
  const owner = stampOfflineOwnerFields({ tenantSlug: input.tenantId ?? null });
  const created: PendingTakeawayJournalOrder = {
    clientUuid: input.clientUuid,
    branchId: input.branchId,
    tenantId: input.tenantId ?? owner.tenant_slug ?? null,
    tenant_slug: owner.tenant_slug,
    user_id: owner.user_id,
    origin: input.origin ?? 'local',
    saleId: input.saleId ?? null,
    cartRevision: null,
    shiftId: input.shiftId ?? null,
    posRegisterId: input.posRegisterId ?? null,
    registerSessionId: input.registerSessionId ?? null,
    localStatus: 'LOCAL_PENDING_UNPAID',
    nextSeq: 1,
    ops: [],
    updatedAt: new Date().toISOString(),
    label: input.label ?? null,
    total: input.total ?? null,
  };
  rows.push(created);
  await writeAll(rows);
  return created;
}

export async function appendPendingTakeawayJournalOp(input: {
  clientUuid: string;
  branchId: string;
  tenantId?: string | null;
  shiftId?: string | null;
  posRegisterId?: string | null;
  registerSessionId?: string | null;
  action: PendingTakeawayJournalAction;
  payload: Record<string, unknown>;
  saleId?: number | null;
  label?: string | null;
  total?: number | null;
  localStatus?: string;
}): Promise<PendingTakeawayJournalOrder> {
  await ensurePendingTakeawayJournalOrder(input);
  const rows = await readAll();
  const idx = rows.findIndex((row) => row.clientUuid === input.clientUuid);
  if (idx < 0) throw new Error('pending_takeaway_journal_missing');
  const order = rows[idx]!;
  const payloadOpId =
    typeof input.payload.client_op_id === 'string' && input.payload.client_op_id.trim()
      ? input.payload.client_op_id.trim()
      : null;
  const op: PendingTakeawayJournalOp = {
    clientOpId: payloadOpId || createUuid(),
    seq: order.nextSeq,
    action: input.action,
    payload: input.payload,
    syncStatus: 'pending',
    lastError: null,
    createdAt: new Date().toISOString(),
    syncedAt: null,
  };
  const next: PendingTakeawayJournalOrder = {
    ...order,
    saleId: input.saleId ?? order.saleId,
    shiftId: input.shiftId ?? order.shiftId,
    posRegisterId: input.posRegisterId ?? order.posRegisterId,
    registerSessionId: input.registerSessionId ?? order.registerSessionId,
    nextSeq: order.nextSeq + 1,
    localStatus: input.localStatus ?? order.localStatus,
    label: input.label ?? order.label,
    total: input.total ?? order.total,
    ops: [...order.ops, op],
    updatedAt: new Date().toISOString(),
  };
  rows[idx] = next;
  await writeAll(rows);
  return next;
}

export async function markPendingTakeawayJournalOps(input: {
  clientUuid: string;
  clientOpIds: string[];
  syncStatus: PendingTakeawayOpSyncStatus;
  saleId?: number | null;
  cartRevision?: number | null;
  error?: string | null;
  localStatus?: string;
}): Promise<void> {
  const rows = await readAll();
  const idx = rows.findIndex((row) => row.clientUuid === input.clientUuid);
  if (idx < 0) return;
  const order = rows[idx]!;
  const ids = new Set(input.clientOpIds);
  const now = new Date().toISOString();
  rows[idx] = {
    ...order,
    saleId: input.saleId ?? order.saleId,
    cartRevision: input.cartRevision ?? order.cartRevision,
    localStatus: input.localStatus ?? order.localStatus,
    updatedAt: now,
    ops: order.ops.map((op) =>
      ids.has(op.clientOpId)
        ? {
            ...op,
            syncStatus: input.syncStatus,
            lastError: input.error ?? (input.syncStatus === 'synced' ? null : op.lastError),
            syncedAt: input.syncStatus === 'synced' ? now : op.syncedAt,
          }
        : op,
    ),
  };
  await writeAll(rows);
}

export async function enqueueOfflinePendingTakeawayCreate(input: {
  branchId: string;
  tenantId?: string | null;
  shiftId?: string | null;
  posRegisterId?: string | null;
  registerSessionId?: string | null;
  draft: PendingTakeawayDraftPayload;
  total?: number | null;
}): Promise<PendingTakeawayJournalOrder> {
  const clientUuid = String(input.draft.client_uuid || createUuid());
  const draft = { ...input.draft, client_uuid: clientUuid };
  return appendPendingTakeawayJournalOp({
    clientUuid,
    branchId: input.branchId,
    tenantId: input.tenantId,
    shiftId: input.shiftId,
    posRegisterId: input.posRegisterId,
    registerSessionId: input.registerSessionId,
    action: 'CREATE_PENDING',
    payload: draft as unknown as Record<string, unknown>,
    total: input.total ?? Number(draft.total ?? 0),
    label: `محلي · ${clientUuid.slice(0, 8)}`,
    localStatus: 'LOCAL_PENDING_UNPAID',
  });
}

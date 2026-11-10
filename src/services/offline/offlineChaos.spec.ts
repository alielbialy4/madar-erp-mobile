/**
 * Offline / chaos fixture invariants (no live network).
 * Run: npx tsx src/services/offline/offlineChaos.spec.ts
 */
import assert from 'node:assert/strict';
import { coercePendingOrderForSync } from './coercePendingOrder';
import type { OfflinePosOrderRecord } from '@/types/offline';
import { mapJournalActionToSyncAction, unsyncedJournalOps } from './pendingTakeawayJournal';
import type { PendingTakeawayJournalOrder } from './pendingTakeawayJournal';

// Empty-cart / corrupt orders must NOT sync (prevents fabricating sales).
const empty: OfflinePosOrderRecord = {
  local_order_id: 'a',
  client_order_id: 'a',
  client_uuid: 'a',
  branch_id: 'b1',
  customer_id: null,
  items: [],
  discounts: { manual: 0 },
  coupon_snapshot: null,
  payment_lines: null,
  totals_snapshot: { subtotal: 0, discount: 0, tax: 0, total: 0, paid: 0 },
  payload: { items: [] },
  status: 'pending',
  error_message: null,
  created_at: new Date().toISOString(),
};
assert.equal(coercePendingOrderForSync(empty), null);

const noUuid = { ...empty, client_uuid: '' };
assert.equal(coercePendingOrderForSync(noUuid as OfflinePosOrderRecord), null);

// Journal kitchen intent must not become a sync op (matches web mapJournalActionToSyncAction).
assert.equal(mapJournalActionToSyncAction('CREATE_PENDING'), 'create');
// @ts-expect-error intentional — KITCHEN_DISPATCH_INTENT not in lean mobile action union
assert.equal(mapJournalActionToSyncAction('KITCHEN_DISPATCH_INTENT' as never), null);

const order: PendingTakeawayJournalOrder = {
  clientUuid: 'c',
  branchId: 'b',
  tenantId: null,
  origin: 'local',
  saleId: null,
  cartRevision: null,
  shiftId: null,
  posRegisterId: null,
  registerSessionId: null,
  localStatus: 'LOCAL_PENDING_UNPAID',
  nextSeq: 2,
  updatedAt: new Date().toISOString(),
  ops: [
    {
      clientOpId: '1',
      seq: 1,
      action: 'CREATE_PENDING',
      payload: {},
      syncStatus: 'syncing',
      lastError: null,
      createdAt: new Date().toISOString(),
      syncedAt: null,
    },
  ],
};
// syncing ops are not re-queued as pending/failed (avoids duplicate CREATE while in-flight).
assert.equal(unsyncedJournalOps(order).length, 0);

console.log('offlineChaos.spec.ts: OK');

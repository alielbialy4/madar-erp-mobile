/**
 * Run: npx tsx src/services/offline/pendingTakeawayJournal.spec.ts
 */
import assert from 'node:assert/strict';
import { mapJournalActionToSyncAction, unsyncedJournalOps } from './pendingTakeawayJournal';
import type { PendingTakeawayJournalOrder } from './pendingTakeawayJournal';

assert.equal(mapJournalActionToSyncAction('CREATE_PENDING'), 'create');
assert.equal(mapJournalActionToSyncAction('UPDATE_PENDING'), 'update');
assert.equal(mapJournalActionToSyncAction('SETTLE_PENDING'), 'settle');
assert.equal(mapJournalActionToSyncAction('CANCEL_PENDING'), 'cancel');
assert.equal(mapJournalActionToSyncAction('KITCHEN_PRINT_ACK'), 'kitchen_ack');
assert.equal(mapJournalActionToSyncAction('KITCHEN_PRINT_UNCERTAIN'), 'kitchen_ack');

const order: PendingTakeawayJournalOrder = {
  clientUuid: 'c1',
  branchId: 'b1',
  tenantId: null,
  origin: 'local',
  saleId: null,
  cartRevision: null,
  shiftId: null,
  posRegisterId: null,
  registerSessionId: null,
  localStatus: 'LOCAL_PENDING_UNPAID',
  nextSeq: 3,
  updatedAt: new Date().toISOString(),
  ops: [
    {
      clientOpId: 'op1',
      seq: 1,
      action: 'CREATE_PENDING',
      payload: { items: [] },
      syncStatus: 'synced',
      lastError: null,
      createdAt: new Date().toISOString(),
      syncedAt: new Date().toISOString(),
    },
    {
      clientOpId: 'op2',
      seq: 2,
      action: 'CANCEL_PENDING',
      payload: {},
      syncStatus: 'pending',
      lastError: null,
      createdAt: new Date().toISOString(),
      syncedAt: null,
    },
  ],
};

const pending = unsyncedJournalOps(order);
assert.equal(pending.length, 1);
assert.equal(pending[0]?.clientOpId, 'op2');

console.log('pendingTakeawayJournal.spec.ts: OK');

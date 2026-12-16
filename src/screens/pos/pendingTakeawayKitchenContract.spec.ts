/**
 * CERT-GAP-018: Pending takeaway kitchen/cancel must send stable client_op_id.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(__dirname, 'PendingTakeawaysSheet.tsx'), 'utf8');

assert.match(src, /dispatchKitchen\(id,\s*\{\s*client_op_id:\s*idempotencyKeyForAttempt\(holder\)/);
assert.match(src, /reprintKitchen\(id,\s*\{\s*client_op_id:\s*idempotencyKeyForAttempt\(holder\)/);
assert.match(src, /client_op_id:\s*idempotencyKeyForAttempt\(cancelOpRef\.current\)/);
assert.match(src, /clientOpId:\s*idempotencyKeyForAttempt\(createOpRef\.current\)/);
assert.doesNotMatch(src, /dispatchKitchen\(id\);/);
assert.doesNotMatch(src, /reprintKitchen\(id\);/);

const orderPanelSrc = readFileSync(
  join(__dirname, '../../components/pos/PosOrderPanel.tsx'),
  'utf8',
);
assert.match(orderPanelSrc, /onPress=\{onOpenPendingTakeaways\}/);

console.log('pendingTakeawayKitchenContract.spec.ts: OK');

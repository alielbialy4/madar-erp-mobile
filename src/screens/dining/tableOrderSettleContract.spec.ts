/**
 * CERT-GAP-016: TableOrderScreen settle must send stable client_op_id + register money context.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(__dirname, 'TableOrderScreen.tsx'), 'utf8');

assert.match(src, /client_op_id:\s*idempotencyKeyForAttempt\(settleOpIdRef\)/);
assert.match(src, /cash_tendered:\s*total/);
assert.match(src, /registerMoneyContextFields\(/);
assert.match(src, /completeIdempotencyAttempt\(settleOpIdRef\)/);
assert.match(src, /resolveIdempotencyAttemptAfterError\(settleOpIdRef/);
assert.doesNotMatch(src, /settleOrder\(tableId,\s*\{\s*price_defining_options_version:\s*1,\s*payment_type:\s*'cash',\s*paid:\s*total\s*\}\)/);

console.log('tableOrderSettleContract.spec.ts: OK');

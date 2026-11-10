/**
 * Waiter settle must post payment_lines / credit like web WaiterSettleDialog.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const screen = readFileSync(resolve(__dirname, 'WaiterPosScreen.tsx'), 'utf8');
const sheet = readFileSync(resolve(__dirname, '../../components/waiter/WaiterSettleSheet.tsx'), 'utf8');
const api = readFileSync(resolve(__dirname, '../../api/waiter.ts'), 'utf8');

assert.match(screen, /WaiterSettleSheet/);
assert.doesNotMatch(screen, /settlePaymentType/);
assert.match(sheet, /payment_lines/);
assert.match(sheet, /paymentSources/);
assert.match(sheet, /payment_type:\s*'credit'/);
assert.match(api, /WaiterSettlePayload/);
assert.match(api, /payment_lines\?:/);

console.log('waiterSettleContract.spec.ts: OK');

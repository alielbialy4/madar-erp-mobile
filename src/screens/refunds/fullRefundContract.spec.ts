/**
 * Full refund must stamp source/register context like web useFullRefund.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const sheet = readFileSync(resolve(__dirname, 'FullRefundSheet.tsx'), 'utf8');
const detail = readFileSync(resolve(__dirname, '../sales/SaleDetailScreen.tsx'), 'utf8');
const api = readFileSync(resolve(__dirname, '../../api/pos.ts'), 'utf8');

assert.match(sheet, /cash_refund_source/);
assert.match(sheet, /refund_financial_account_id/);
assert.match(sheet, /alternative_refund_reason/);
assert.match(sheet, /registerMoneyContextFromSession/);
assert.match(sheet, /refund_blocked_by_driver_cash/);
assert.match(detail, /FullRefundSheet/);
assert.match(api, /refund_financial_account_id\?:/);
assert.doesNotMatch(detail, /setConfirmOpen\(true\).*استرداد كامل/s);

console.log('fullRefundContract.spec.ts: OK');

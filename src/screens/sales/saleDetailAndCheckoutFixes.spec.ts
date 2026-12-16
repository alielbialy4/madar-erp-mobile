/**
 * Regression guards for OMX-DEF-030 (clear stale checkoutMessage on open/complete)
 * and OMX-DEF-031 (FinancialValue numeric string formatting + SaleDetail breakdown).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const posScreen = readFileSync(resolve(__dirname, '../pos/POSScreen.tsx'), 'utf8');
const finValue = readFileSync(resolve(__dirname, '../../components/madar/FinancialValue.tsx'), 'utf8');
const saleDetail = readFileSync(resolve(__dirname, 'SaleDetailScreen.tsx'), 'utf8');

// OMX-DEF-030: checkoutMessage cleared on openCheckout and successful submit
const resetCount = posScreen.match(/setCheckoutMessage\(null\)/g)?.length ?? 0;
assert.ok(resetCount >= 3, `Expected >= 3 setCheckoutMessage(null) resets in POSScreen, got ${resetCount}`);

// OMX-DEF-031: FinancialValue parses numeric strings to clean decimals
assert.match(finValue, /Number\.isFinite\(parsedAmount\)/);

// SaleDetailScreen shows financial breakdown rows
for (const label of ['المجموع الفرعي', 'الخصم', 'الضريبة', 'رسوم الخدمة', 'الإجمالي']) {
  assert.ok(saleDetail.includes(label), `SaleDetailScreen should include breakdown row: ${label}`);
}

// OMX-DEF-045: PartialRefundScreen resets quantities after submit & uses AppSwitch
const partialRefund = readFileSync(resolve(__dirname, '../refunds/PartialRefundScreen.tsx'), 'utf8');
assert.match(partialRefund, /setLines\(\{\}\)/);
assert.match(partialRefund, /AppSwitch/);

// OMX-DEF-046: FullRefundSheet returns refundId & SaleDetail refreshes detailNonce on full refund
const fullRefundSheet = readFileSync(resolve(__dirname, '../refunds/FullRefundSheet.tsx'), 'utf8');
assert.match(fullRefundSheet, /refund_id/);
assert.match(saleDetail, /setDetailNonce\(\(v\) => v \+ 1\)/);

// OMX-DEF-047: RefundsScreen displays refund_number & sale_invoice_number
const refundsScreen = readFileSync(resolve(__dirname, '../refunds/RefundsScreen.tsx'), 'utf8');
assert.match(refundsScreen, /item\.refund_number/);
assert.match(refundsScreen, /item\.sale_invoice_number/);

console.log('saleDetailAndCheckoutFixes.spec.ts: OK');

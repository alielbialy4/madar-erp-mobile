/**
 * Purchase detail payments must stamp client_uuid; returns/create must open create flow.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const detail = readFileSync(resolve(__dirname, 'PurchaseDetailScreen.tsx'), 'utf8');
const createPurchase = readFileSync(resolve(__dirname, 'CreatePurchaseScreen.tsx'), 'utf8');
const createReturn = readFileSync(resolve(__dirname, 'CreatePurchaseReturnScreen.tsx'), 'utf8');
const nav = readFileSync(resolve(__dirname, '../../navigation/sidebarNavMap.ts'), 'utf8');

assert.match(detail, /client_uuid:\s*paymentClientUuidRef/);
assert.match(detail, /financial_account_id:\s*paymentAccountId/);
assert.match(createPurchase, /usePosStore\.getState\(\)\.loadCatalog\(\{\s*silent:\s*true\s*\}\)/);
assert.match(createPurchase, /emitDomainInvalidation\(['"]purchases['"]\)/);
assert.match(createReturn, /PurchaseReturnPurchasePicker/);
assert.match(nav, /'\/purchases\/returns\/create':\s*\{\s*kind:\s*'more',\s*screen:\s*'CreatePurchaseReturn'/);

console.log('purchasePaymentContract.spec.ts: OK');

/**
 * CERT-GAP-028: hold-cart save must stamp promotion_discount + tax like web.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const service = readFileSync(join(__dirname, 'holdCartService.ts'), 'utf8');
assert.match(service, /promotionDiscount\?:/);
assert.match(service, /promotion_discount:\s*promotionDisc/);
assert.match(service, /tax,/);
assert.doesNotMatch(service, /promotion_discount:\s*0/);
assert.doesNotMatch(service, /tax:\s*0,/);

const sheet = readFileSync(join(__dirname, '../../screens/pos/HoldCartsSheet.tsx'), 'utf8');
assert.match(sheet, /promotionDiscount/);
assert.match(sheet, /tax/);

const pos = readFileSync(join(__dirname, '../../screens/pos/POSScreen.tsx'), 'utf8');
assert.match(pos, /promotionDiscount=\{checkoutTotals\.promotionDiscount\}/);
assert.match(pos, /tax=\{checkoutTotals\.tax\}/);

const local = readFileSync(join(__dirname, 'heldCartsLocal.ts'), 'utf8');
assert.match(local, /promotion_discount\?:/);

assert.match(service, /hydrateCartLineFromServerItem/);

console.log('holdCartContracts.spec.ts: OK');

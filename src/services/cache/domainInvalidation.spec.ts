/**
 * Domain Cache Invalidation Bus Spec:
 * Verifies post-mutation automatic refresh signals without polling or global nukes.
 * Run: npx tsx src/services/cache/domainInvalidation.spec.ts
 */
import assert from 'node:assert/strict';
import { emitDomainInvalidation, subscribeDomainInvalidation } from './domainInvalidation';

let salesHits = 0;
let vaultsHits = 0;
let purchasesHits = 0;

const unsubSales = subscribeDomainInvalidation(['sales'], () => {
  salesHits += 1;
});
const unsubVaults = subscribeDomainInvalidation(['vaults', 'expenses'], () => {
  vaultsHits += 1;
});
const unsubPurchases = subscribeDomainInvalidation(['purchases'], () => {
  purchasesHits += 1;
});

emitDomainInvalidation('sales', 'vaults');
assert.equal(salesHits, 1);
assert.equal(vaultsHits, 1);
assert.equal(purchasesHits, 0);

emitDomainInvalidation('expenses');
assert.equal(vaultsHits, 2);

unsubSales();
unsubVaults();
unsubPurchases();

emitDomainInvalidation('sales', 'vaults', 'purchases');
assert.equal(salesHits, 1);
assert.equal(vaultsHits, 2);
assert.equal(purchasesHits, 0);

console.log('domainInvalidation.spec.ts: OK');

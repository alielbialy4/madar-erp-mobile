import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  emitDomainInvalidation,
  subscribeDomainInvalidation,
} from '@/services/cache/domainInvalidation';

let kitchenHits = 0;
let productHits = 0;
const unsubKitchen = subscribeDomainInvalidation(['kitchen', 'printers'], () => {
  kitchenHits += 1;
});
const unsubProducts = subscribeDomainInvalidation(['products'], () => {
  productHits += 1;
});

emitDomainInvalidation('kitchen', 'products');
assert.equal(kitchenHits, 1);
assert.equal(productHits, 1);

unsubKitchen();
emitDomainInvalidation('kitchen', 'products');
assert.equal(kitchenHits, 1);
assert.equal(productHits, 2);
unsubProducts();

const useFocusSrc = readFileSync(resolve(__dirname, 'useFocusReload.ts'), 'utf8');
assert.match(useFocusSrc, /queuedAfterFlightRef/);
assert.match(useFocusSrc, /dirtyRef\.current \|\| elapsed >= minFocusIntervalMs/);

const dashboardSrc = readFileSync(resolve(__dirname, '../screens/dashboard/DashboardScreen.tsx'), 'utf8');
assert.match(dashboardSrc, /permissionsKey/);
assert.match(dashboardSrc, /requestSeqRef/);
assert.match(dashboardSrc, /AppState\.currentState !== 'active'/);

const syncSrc = readFileSync(resolve(__dirname, '../services/sync/syncEngine.ts'), 'utf8');
assert.match(syncSrc, /emitDomainInvalidation\('sales', 'vaults', 'inventory', 'shifts', 'customers', 'expenses', 'purchases', 'suppliers'\)/);

const useListSrc = readFileSync(resolve(__dirname, 'useListResource.ts'), 'utf8');
assert.match(useListSrc, /options\?\.refreshOnFocus !== false/);

const routingSrc = readFileSync(
  resolve(__dirname, '../screens/settings/branches/BranchKitchenRoutingScreen.tsx'),
  'utf8',
);
assert.match(routingSrc, /useFocusReload/);
assert.match(routingSrc, /emitDomainInvalidation\('kitchen'/);

const printersSrc = readFileSync(
  resolve(__dirname, '../screens/settings/branches/BranchKitchenPrintersScreen.tsx'),
  'utf8',
);
assert.match(printersSrc, /useFocusReload/);
assert.match(printersSrc, /emitDomainInvalidation\('kitchen'/);

console.log('useFocusReload.spec.ts: OK');

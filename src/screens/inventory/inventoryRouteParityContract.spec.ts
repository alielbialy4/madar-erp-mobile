/**
 * Inventory web routes must remain mapped with create/post/complete affordances on mobile.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const nav = readFileSync(resolve(__dirname, '../../navigation/sidebarNavMap.ts'), 'utf8');
const hub = readFileSync(resolve(__dirname, 'InventoryScreen.tsx'), 'utf8');
const transfers = readFileSync(resolve(__dirname, '../../api/stockTransfers.ts'), 'utf8');
const adjustments = readFileSync(resolve(__dirname, '../../api/stockAdjustments.ts'), 'utf8');
const counts = readFileSync(resolve(__dirname, '../../api/stockCounts.ts'), 'utf8');
const requisitions = readFileSync(resolve(__dirname, '../../api/requisitions.ts'), 'utf8');
const countDetail = readFileSync(resolve(__dirname, 'StockCountDetailScreen.tsx'), 'utf8');
const transferDetail = readFileSync(resolve(__dirname, 'StockTransferDetailScreen.tsx'), 'utf8');
const adjustmentDetail = readFileSync(resolve(__dirname, 'StockAdjustmentDetailScreen.tsx'), 'utf8');

for (const route of [
  '/inventory',
  '/inventory/balances',
  '/inventory/warehouses',
  '/inventory/movements',
  '/inventory/reorder-rules',
  '/inventory/requisitions',
  '/inventory/stock-counts',
  '/inventory/adjustments',
  '/inventory/adjustments/create',
  '/inventory/transfers',
  '/inventory/transfers/create',
]) {
  assert.match(nav, new RegExp(route.replace(/\//g, '\\/')));
}

assert.match(hub, /Warehouses/);
assert.match(hub, /StockAdjustment/);
assert.match(hub, /StockTransfer/);
assert.match(hub, /StockCountsList/);
assert.match(hub, /RequisitionsList/);
assert.match(transfers, /complete:/);
assert.match(adjustments, /post:/);
assert.match(counts, /post:/);
assert.match(requisitions, /updateStatus:/);
assert.match(countDetail, /stockCountsAPI\.post/);
assert.match(transferDetail, /\.complete\(/);
assert.match(adjustmentDetail, /\.post\(/);

console.log('inventoryRouteParityContract.spec.ts: OK');

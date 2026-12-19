/**
 * Run: npx tsx src/utils/posProductAvailability.spec.ts
 */
import assert from 'node:assert/strict';
import { resolvePosProductAvailability } from './posProductAvailability';

// Stock product: normal availability
const avail = resolvePosProductAvailability(
  { inventory_mode: 'stock_product', branch_available_quantity: 30, min_stock_alert: 5 },
  true,
);
assert.equal(avail.kind, 'available');
assert.equal(avail.tone, 'success');
assert.equal(avail.label, 'متاح: 30');
assert.equal(avail.unavailable, false);
assert.equal(avail.staleOffline, false);

// Stock product: low stock
const low = resolvePosProductAvailability(
  { inventory_mode: 'stock_product', branch_available_quantity: 1, min_stock_alert: 5 },
  true,
);
assert.equal(low.kind, 'low_stock');
assert.equal(low.tone, 'warning');
assert.equal(low.label, 'متاح: 1');
assert.equal(low.secondaryLabel, 'مخزون منخفض');
assert.equal(low.unavailable, false);

// Stock product: zero -> unavailable
const zero = resolvePosProductAvailability(
  { inventory_mode: 'stock_product', branch_available_quantity: 0, min_stock_alert: 5 },
  true,
);
assert.equal(zero.kind, 'out_of_stock');
assert.equal(zero.tone, 'danger');
assert.equal(zero.label, 'غير متاح');
assert.equal(zero.unavailable, true);

// Stock product: missing qty -> unknown (never invents 0 or fake count)
const unknown = resolvePosProductAvailability({ inventory_mode: 'stock_product' }, true);
assert.equal(unknown.kind, 'unknown');
assert.equal(unknown.tone, 'neutral');
assert.equal(unknown.qty, null);
assert.equal(unknown.unavailable, false);

// Recipe product: never marked out of stock
const recipe = resolvePosProductAvailability(
  { inventory_mode: 'recipe_product', branch_available_quantity: 0 },
  true,
);
assert.equal(recipe.kind, 'recipe');
assert.equal(recipe.tone, 'info');
assert.equal(recipe.label, 'وصفة');
assert.equal(recipe.unavailable, false);

// Non-stock-tracked product: never marked unavailable
const nonStock = resolvePosProductAvailability(
  { inventory_mode: 'non_stock', stock_quantity: 0 },
  true,
);
assert.equal(nonStock.kind, 'non_stock');
assert.equal(nonStock.tone, 'neutral');
assert.equal(nonStock.label, 'غير مخزني');
assert.equal(nonStock.unavailable, false);

const legacyNonStock = resolvePosProductAvailability({ track_inventory: false }, true);
assert.equal(legacyNonStock.kind, 'non_stock');
assert.equal(legacyNonStock.unavailable, false);

// Offline staleness surfaced honestly on stock-tracked items
const offlineStock = resolvePosProductAvailability(
  { inventory_mode: 'stock_product', branch_available_quantity: 12, min_stock_alert: 3 },
  false,
);
assert.equal(offlineStock.staleOffline, true);
assert.equal(offlineStock.label, 'متاح: 12 (محلي)');

console.log('posProductAvailability.spec.ts: OK');

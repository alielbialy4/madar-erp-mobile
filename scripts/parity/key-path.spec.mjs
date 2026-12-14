import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeFormKey } from './key-path.mjs';

test('normalizes nested indexed FormData keys to dotted property paths', () => {
  assert.equal(normalizeFormKey('units[${idx}][selling_price]'), 'units.*.selling_price');
  assert.equal(normalizeFormKey('option_groups[${gi}][options][${oi}][name]'), 'option_groups.*.options.*.name');
  assert.equal(normalizeFormKey('units[0][factor_to_base]'), 'units.*.factor_to_base');
});

test('preserves repeating and dynamically keyed fields as wildcards', () => {
  assert.equal(normalizeFormKey('barcodes[]'), 'barcodes.*');
  assert.equal(normalizeFormKey('specs[${key}]'), 'specs.*');
  assert.equal(normalizeFormKey('recipes[*][quantity]'), 'recipes.*.quantity');
  assert.equal(normalizeFormKey('units.*[selling_price]'), 'units.*.selling_price');
});

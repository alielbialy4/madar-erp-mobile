/**
 * Products web routes must stay mapped with form/insights/create affordances.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const nav = readFileSync(resolve(__dirname, '../../navigation/sidebarNavMap.ts'), 'utf8');
const api = readFileSync(resolve(__dirname, '../../api/products.ts'), 'utf8');
const formHook = readFileSync(resolve(__dirname, '../../hooks/useProductForm.ts'), 'utf8');
const insights = readFileSync(resolve(__dirname, 'ProductInsightsScreen.tsx'), 'utf8');
const formScreen = readFileSync(resolve(__dirname, 'ProductFormScreen.tsx'), 'utf8');

assert.match(nav, /'\/products'/);
assert.match(nav, /ProductInsights/);
assert.match(api, /getInsights:/);
assert.match(api, /create:/);
assert.match(api, /update:/);
assert.match(formHook, /barcodes/);
assert.match(formHook, /units/);
assert.match(formHook, /option_groups|optionGroups/);
assert.match(insights, /productsAPI\.getInsights|getInsights/);
assert.match(formScreen, /useProductForm/);

console.log('productsRouteParityContract.spec.ts: OK');

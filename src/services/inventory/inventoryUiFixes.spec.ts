/**
 * Regression guards for OMX-DEF-025 (InventoryProductSearch raw materials)
 * and OMX-DEF-026 (DetailScreenLayout/useAsyncResource stable callback identities).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const searchSource = readFileSync(
  resolve(__dirname, '../../components/inventory/InventoryProductSearch.tsx'),
  'utf8',
);
const detailLayoutSource = readFileSync(
  resolve(__dirname, '../../components/layout/DetailScreenLayout.tsx'),
  'utf8',
);
const asyncResourceSource = readFileSync(
  resolve(__dirname, '../../hooks/useAsyncResource.ts'),
  'utf8',
);

// OMX-DEF-025: inventory screens must search across raw materials and all tracked stock items
assert.match(searchSource, /context:\s*['"]inventory['"]/);

// OMX-DEF-026: reload/refresh must keep stable identity so useFocusEffect does not loop on rerender
assert.match(asyncResourceSource, /const\s+reload\s*=\s*useCallback\(/);
assert.match(asyncResourceSource, /const\s+refresh\s*=\s*useCallback\(/);
assert.doesNotMatch(asyncResourceSource, /reload:\s*\(\)\s*=>/);
assert.doesNotMatch(asyncResourceSource, /refresh:\s*\(\)\s*=>/);

// DetailScreenLayout must isolate inline loader and refresh identities via refs
assert.match(detailLayoutSource, /const\s+loaderRef\s*=\s*useRef\(loader\)/);
assert.match(detailLayoutSource, /const\s+stableLoader\s*=\s*useCallback\(/);
assert.match(detailLayoutSource, /const\s+refreshRef\s*=\s*useRef\(refresh\)/);
assert.match(detailLayoutSource, /void\s+refreshRef\.current\(\)/);

// OMX-DEF-028: StockCountDetail must accept decimals (up to 4 places)
const stockCountDetailSource = readFileSync(
  resolve(__dirname, '../../screens/inventory/StockCountDetailScreen.tsx'),
  'utf8',
);
assert.match(stockCountDetailSource, /keyboardType="decimal-pad"/);

// OMX-DEF-029: Global View inventory forms must pass explicit branch_id selector
for (const file of [
  '../../screens/inventory/ReorderRuleFormScreen.tsx',
  '../../screens/inventory/RequisitionCreateScreen.tsx',
  '../../screens/inventory/ProductionOrdersScreen.tsx',
]) {
  const src = readFileSync(resolve(__dirname, file), 'utf8');
  assert.match(src, /branch_id/, `${file} should pass branch_id when creating in Global View`);
  assert.match(src, /AppSelect/, `${file} should expose branch AppSelect in Global View`);
}

console.log('inventoryUiFixes.spec.ts: OK');

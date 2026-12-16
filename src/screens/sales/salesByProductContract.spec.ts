import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const salesByProductSrc = readFileSync(
  resolve(__dirname, './SalesByProductScreen.tsx'),
  'utf8',
);
const layawaySrc = readFileSync(
  resolve(__dirname, './LayawayScreen.tsx'),
  'utf8',
);
const posApiSrc = readFileSync(
  resolve(__dirname, '../../api/pos.ts'),
  'utf8',
);

assert.match(posApiSrc, /soldItems:.*'\/pos\/sales\/sold-items'/);
assert.match(salesByProductSrc, /salesAPI\.soldItems\(/);
assert.doesNotMatch(salesByProductSrc, /salesAPI\.getAll\(/);
assert.match(salesByProductSrc, /\[activeBranch\?\.id,\s*viewMode,/);
assert.match(salesByProductSrc, /disabled=\{isGlobalView\}/);
assert.match(salesByProductSrc, /item\.status === 'completed' \|\| item\.status === 'partially_refunded'/);

assert.match(layawaySrc, /enabled:\s*hasBranchScope/);
assert.match(layawaySrc, /handleSelectBranch/);

console.log('salesByProductContract.spec.ts: OK');

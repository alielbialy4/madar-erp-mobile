/**
 * CERT-GAP-020: dine-in kitchen dispatch helper contract.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const api = readFileSync(join(__dirname, '../../api/dining.ts'), 'utf8');
const helper = readFileSync(join(__dirname, 'dineInKitchenDispatch.ts'), 'utf8');
const pos = readFileSync(join(__dirname, '../../screens/pos/POSScreen.tsx'), 'utf8');

assert.match(api, /dispatchKitchen:\s*\(tableId/);
assert.match(api, /\/pos\/tables\/\$\{tableId\}\/order\/kitchen/);
assert.match(helper, /client_op_id:\s*clientOpId/);
assert.match(pos, /runDineInServerKitchenDispatch/);

console.log('dineInKitchenDispatch.spec.ts: OK');

/**
 * Dining halls management must expose table create/update APIs like web diningTablesAPI.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const api = readFileSync(resolve(__dirname, '../../api/dining.ts'), 'utf8');
const form = readFileSync(resolve(__dirname, 'DiningTableFormScreen.tsx'), 'utf8');
const screen = readFileSync(resolve(__dirname, 'DiningScreen.tsx'), 'utf8');
const stack = readFileSync(resolve(__dirname, '../../navigation/MoreStack.tsx'), 'utf8');

assert.match(api, /createTable:\s*\(hallId/);
assert.match(api, /\/dining-halls\/\$\{hallId\}\/tables/);
assert.match(api, /updateTable:\s*\(tableId/);
assert.match(api, /put<DiningTable>\(`\/tables\/\$\{tableId\}`/);
assert.match(form, /diningAPI\.createTable/);
assert.match(form, /diningAPI\.updateTable/);
assert.match(screen, /DiningTableForm/);
assert.match(screen, /useFocusEffect/);
assert.match(stack, /DiningTableForm/);

console.log('diningTableManageContract.spec.ts: OK');

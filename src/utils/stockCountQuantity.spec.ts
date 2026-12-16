import assert from 'node:assert/strict';
import { parseStockCountQuantity } from './stockCountQuantity';

assert.deepEqual(parseStockCountQuantity('0'), { ok: true, value: 0 });
assert.deepEqual(parseStockCountQuantity(' 42 '), { ok: true, value: 42 });
assert.deepEqual(parseStockCountQuantity('10.0000'), { ok: true, value: 10 });
assert.deepEqual(parseStockCountQuantity('9.5'), { ok: true, value: 9.5 });
assert.deepEqual(parseStockCountQuantity('0.0001'), { ok: true, value: 0.0001 });
assert.deepEqual(parseStockCountQuantity('1,79'), { ok: true, value: 1.79 });
assert.equal(parseStockCountQuantity('').ok, false);
assert.equal(parseStockCountQuantity('-1').ok, false);
assert.equal(parseStockCountQuantity('1.00001').ok, false);
assert.equal(parseStockCountQuantity('1.2.3').ok, false);
assert.equal(parseStockCountQuantity('2147483648').ok, false);

console.log('stockCountQuantity.spec.ts: OK');

import assert from 'node:assert/strict';
import { extractData } from './data';

assert.deepEqual(extractData({ status: 'success', data: { id: 1, name: 'Ali' } }), { id: 1, name: 'Ali' });
assert.deepEqual(
  extractData({ status: 'success', result: { data: { id: 21, name: 'Emp', base_salary: 5000 } } } as any),
  { id: 21, name: 'Emp', base_salary: 5000 },
);
assert.throws(() => extractData({ status: 'error', message: 'Failed' } as any), /Failed/);

console.log('data.spec.ts: PASS');

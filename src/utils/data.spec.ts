import assert from 'node:assert/strict';
import { extractArray, extractData } from './data';

assert.deepEqual(extractData({ status: 'success', data: { id: 1, name: 'Ali' } }), { id: 1, name: 'Ali' });
assert.deepEqual(
  extractData({ status: 'success', result: { data: { id: 21, name: 'Emp', base_salary: 5000 } } } as any),
  { id: 21, name: 'Emp', base_salary: 5000 },
);
assert.throws(() => extractData({ status: 'error', message: 'Failed' } as any), /Failed/);

assert.deepEqual(
  extractArray({
    status: 'success',
    data: {
      current_page: 1,
      data: [{ id: 1, type: 'incentive' }, { id: 2, type: 'penalty' }],
      total: 2,
    },
  } as any),
  [{ id: 1, type: 'incentive' }, { id: 2, type: 'penalty' }],
);

console.log('data.spec.ts: PASS');

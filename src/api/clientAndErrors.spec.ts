import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeBranchId, StaleContextError } from './context';
import { normalizeApiError } from '../utils/errors';

// 1. normalizeBranchId edge cases
assert.equal(normalizeBranchId(null), null);
assert.equal(normalizeBranchId(undefined), null);
assert.equal(normalizeBranchId(''), null);
assert.equal(normalizeBranchId('  '), null);
assert.equal(normalizeBranchId('all'), null);
assert.equal(normalizeBranchId('null'), null);
assert.equal(normalizeBranchId('undefined'), null);
assert.equal(normalizeBranchId(' 42 '), '42');
assert.equal(normalizeBranchId(7), '7');

// 2. StaleContextError normalization
const stale = normalizeApiError(new StaleContextError());
assert.equal(stale.code, 'STALE_CONTEXT');
assert.equal(stale.isCanceled, true);

// 3. Axios-like error status normalization
const makeAxiosError = (status: number, data: Record<string, unknown>, code?: string) => ({
  isAxiosError: true,
  code,
  message: `Request failed with status code ${status}`,
  response: { status, data },
});

const e400 = normalizeApiError(makeAxiosError(400, { message: 'Bad payload', code: 'BAD_REQUEST' }));
assert.equal(e400.status, 400);
assert.equal(e400.code, 'BAD_REQUEST');

const e401 = normalizeApiError(makeAxiosError(401, { message: 'Unauthenticated' }));
assert.equal(e401.status, 401);

const e403 = normalizeApiError(makeAxiosError(403, { message: 'Forbidden', code: 'NO_PERM' }));
assert.equal(e403.status, 403);
assert.equal(e403.code, 'NO_PERM');

const e404 = normalizeApiError(makeAxiosError(404, { message: 'Not found' }));
assert.equal(e404.status, 404);

const e409 = normalizeApiError(
  makeAxiosError(409, { message: 'Conflict', code: 'table_order_conflict', data: { id: 99 } }),
);
assert.equal(e409.status, 409);
assert.equal(e409.code, 'table_order_conflict');
assert.deepEqual(e409.data, { id: 99 });

const e422 = normalizeApiError(
  makeAxiosError(422, { errors: { name: ['Name is required'] } }),
);
assert.equal(e422.status, 422);
assert.equal(e422.message, 'Name is required');
assert.deepEqual(e422.validation, { name: ['Name is required'] });

const e429 = normalizeApiError(makeAxiosError(429, {}));
assert.equal(e429.status, 429);

const e500 = normalizeApiError(makeAxiosError(500, {}));
assert.equal(e500.status, 500);

const eCanceled = normalizeApiError({ isAxiosError: true, code: 'ERR_CANCELED', message: 'canceled' });
assert.equal(eCanceled.code, 'ERR_CANCELED');
assert.equal(eCanceled.isCanceled, true);

const committedContext = normalizeApiError(Object.assign(new Error('Committed in the prior context'), {
  code: 'COMMITTED_CONTEXT_CHANGED',
  acknowledgement: { data: { sale_id: 555 } },
  transactionId: 555,
}));
assert.equal(committedContext.code, 'COMMITTED_CONTEXT_CHANGED');
assert.equal(committedContext.committed, true);
assert.equal(committedContext.transactionId, 555);
assert.deepEqual(committedContext.data, { data: { sale_id: 555 } });

const unknownMutationContext = normalizeApiError(Object.assign(new Error('The result is uncertain'), {
  code: 'MUTATION_OUTCOME_UNKNOWN',
  acknowledgement: { data: { id: 556 } },
  transactionId: 556,
}));
assert.equal(unknownMutationContext.code, 'MUTATION_OUTCOME_UNKNOWN');
assert.equal(unknownMutationContext.committed, false);
assert.equal(unknownMutationContext.transactionId, 556);

const eTimeout = normalizeApiError({ isAxiosError: true, code: 'ECONNABORTED', message: 'timeout' });
assert.equal(eTimeout.code, 'ECONNABORTED');

// 4. Verify paymentsAPI uses canonical backend paths (not /mcp/...)
const paymentsSrc = readFileSync(join(__dirname, 'payments.ts'), 'utf8');
assert.ok(paymentsSrc.includes("'/invoices/payments/list'"));
assert.ok(paymentsSrc.includes("'/invoices/safe-totals'"));
assert.ok(!paymentsSrc.includes('/mcp/invoices/'));

console.log('clientAndErrors.spec.ts: OK');

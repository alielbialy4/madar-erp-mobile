/**
 * Centralized API Error Normalization & Auth Lifecycle Classification Spec.
 * Run: npx tsx src/utils/apiErrorAndAuthLifecycle.spec.ts
 */
import assert from 'node:assert/strict';
import { normalizeApiError } from './errors';

function fakeAxiosError(opts: {
  status?: number;
  data?: unknown;
  code?: string;
  message?: string;
  name?: string;
}) {
  return {
    isAxiosError: true,
    name: opts.name ?? 'AxiosError',
    message: opts.message ?? `Request failed with status code ${opts.status ?? 'ERR'}`,
    code: opts.code,
    response:
      opts.status !== undefined
        ? {
            status: opts.status,
            data: opts.data,
            headers: {},
            config: {},
            statusText: '',
          }
        : undefined,
  };
}

// 400 Bad Request
const e400 = normalizeApiError(fakeAxiosError({ status: 400, data: { message: 'معامل غير صالح' } }));
assert.equal(e400.status, 400);
assert.equal(e400.category, 'client');
assert.equal(e400.retryable, false);
assert.equal(e400.message, 'معامل غير صالح');

// 401 Unauthorized -> auth category (handled by interceptor, never marked retryable)
const e401 = normalizeApiError(fakeAxiosError({ status: 401, data: { message: 'Unauthenticated.' } }));
assert.equal(e401.status, 401);
assert.equal(e401.category, 'auth');
assert.equal(e401.retryable, false);

// 403 Forbidden -> permission category (MUST NOT be confused with auth expiration)
const e403 = normalizeApiError(fakeAxiosError({ status: 403, data: { message: 'ليس لديك صلاحية' } }));
assert.equal(e403.status, 403);
assert.equal(e403.category, 'permission');
assert.notEqual(e403.category, 'auth');

// 404 Tenant missing + regular 404
const e404Tenant = normalizeApiError(
  fakeAxiosError({ status: 404, data: { message: 'Tenant account was not found.' } }),
);
assert.equal(e404Tenant.status, 404);
assert.equal(e404Tenant.category, 'not_found');
assert.equal(e404Tenant.message, 'حساب المستأجر غير موجود.');

// 408 Request Timeout -> retryable network
const e408 = normalizeApiError(fakeAxiosError({ status: 408, data: '' }));
assert.equal(e408.status, 408);
assert.equal(e408.retryable, true);
assert.equal(e408.category, 'network');

// 409 Conflict -> non-retryable conflict
const e409 = normalizeApiError(
  fakeAxiosError({ status: 409, data: { code: 'table_order_conflict', message: 'تعارض مسودة' } }),
);
assert.equal(e409.status, 409);
assert.equal(e409.category, 'conflict');
assert.equal(e409.code, 'table_order_conflict');
assert.equal(e409.retryable, false);

// 422 Validation Error & register codes
const e422Session = normalizeApiError(
  fakeAxiosError({ status: 422, data: { message: 'register_session_required' } }),
);
assert.equal(e422Session.status, 422);
assert.equal(e422Session.category, 'validation');
assert.ok(e422Session.message.includes('درج'));

// 429 Too Many Requests -> retryable rate_limit
const e429 = normalizeApiError(fakeAxiosError({ status: 429, data: {} }));
assert.equal(e429.status, 429);
assert.equal(e429.category, 'rate_limit');
assert.equal(e429.retryable, true);

// 500, 502 HTML Bad Gateway, 503 empty body, 504 -> never leak HTML tags or raw Axios message
for (const status of [500, 502, 503, 504]) {
  const htmlErr = normalizeApiError(
    fakeAxiosError({
      status,
      data: '<!DOCTYPE html><html><body><h1>502 Bad Gateway</h1></body></html>',
    }),
  );
  assert.equal(htmlErr.status, status);
  assert.equal(htmlErr.category, 'server');
  assert.equal(htmlErr.retryable, true);
  assert.equal(htmlErr.message.includes('<html'), false);
  assert.equal(htmlErr.message.includes('Request failed with status code'), false);

  const emptyErr = normalizeApiError(fakeAxiosError({ status, data: '' }));
  assert.equal(emptyErr.status, status);
  assert.equal(emptyErr.retryable, true);
  assert.equal(emptyErr.message.includes('Request failed with status code'), false);
}

// Network drop / timeout / cancellation
const netDrop = normalizeApiError(fakeAxiosError({ code: 'ERR_NETWORK' }));
assert.equal(netDrop.category, 'network');
assert.equal(netDrop.retryable, true);

const timeoutErr = normalizeApiError(fakeAxiosError({ code: 'ECONNABORTED' }));
assert.equal(timeoutErr.category, 'network');
assert.equal(timeoutErr.retryable, true);
assert.ok(timeoutErr.message.includes('استغرق الاتصال'));

const canceledErr = normalizeApiError(fakeAxiosError({ code: 'ERR_CANCELED', name: 'CanceledError' }));
assert.equal(canceledErr.category, 'canceled');
assert.equal(canceledErr.retryable, true);

console.log('apiErrorAndAuthLifecycle.spec.ts: OK');

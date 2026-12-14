import assert from 'node:assert/strict';
import {
  resolveCachedActiveShiftRecord,
  shouldUseOfflineShiftFallback,
  type CachedActiveShiftRecord,
} from './offlineShiftHydration';

const baseShift = {
  id: 'shift-uuid-1',
  shift_no: 1,
  branch_id: 'branch-a',
  vault_id: 'vault-a',
  opening_cash: 0,
  status: 'open',
} as any;

const cachedRecord: CachedActiveShiftRecord = {
  tenant_slug: 'omega-a-takeaway',
  branch_id: 'branch-a',
  shift: baseShift,
  saved_at: '2026-12-13T23:00:00Z',
};

// 1. Offline or transport error allows cached shift fallback; HTTP 4xx/401 does not
assert.equal(shouldUseOfflineShiftFallback(false, undefined), true);
assert.equal(shouldUseOfflineShiftFallback(true, undefined), true);
assert.equal(shouldUseOfflineShiftFallback(true, 401), false);
assert.equal(shouldUseOfflineShiftFallback(true, 403), false);
assert.equal(shouldUseOfflineShiftFallback(true, 422), false);

// 2. Exact tenant + branch match restores cached active shift across offline restart
assert.equal(
  resolveCachedActiveShiftRecord({
    record: cachedRecord,
    branchId: 'branch-a',
    tenantSlug: 'omega-a-takeaway',
  })?.id,
  'shift-uuid-1',
);

// 3. Cross-branch or cross-tenant never leaks cached shift
assert.equal(
  resolveCachedActiveShiftRecord({
    record: cachedRecord,
    branchId: 'branch-b',
    tenantSlug: 'omega-a-takeaway',
  }),
  null,
);
assert.equal(
  resolveCachedActiveShiftRecord({
    record: cachedRecord,
    branchId: 'branch-a',
    tenantSlug: 'omega-b-dinein',
  }),
  null,
);

// 4. Fallback to cached catalog open_shift works only for matching branch
assert.equal(
  resolveCachedActiveShiftRecord({
    record: null,
    catalogMeta: { branch_id: 'branch-a', catalog: { open_shift: baseShift } as any },
    branchId: 'branch-a',
    tenantSlug: 'omega-a-takeaway',
  })?.id,
  'shift-uuid-1',
);
assert.equal(
  resolveCachedActiveShiftRecord({
    record: null,
    catalogMeta: { branch_id: 'branch-a', catalog: { open_shift: baseShift } as any },
    branchId: 'branch-b',
    tenantSlug: 'omega-a-takeaway',
  }),
  null,
);

console.log('offlineShiftHydration.spec: OK');

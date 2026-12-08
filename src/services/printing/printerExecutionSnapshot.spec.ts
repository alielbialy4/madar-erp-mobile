import assert from 'node:assert/strict';
import { assertPrinterExecutionSnapshotCurrent } from './printerExecutionSnapshot';

const owner = { tenant_slug: 'tenant-a', device_id: 'device-a', user_id: 17 };
const profile = {
  owner: { tenant_slug: owner.tenant_slug, device_id: owner.device_id },
  _execution_user_id: owner.user_id,
  _execution_branch_id: 'branch-1',
  _execution_global_view: false,
};

assert.doesNotThrow(() => assertPrinterExecutionSnapshotCurrent(profile, owner, { branch_id: 'branch-1', global_view: false }));
assert.throws(() => assertPrinterExecutionSnapshotCurrent(profile, { ...owner, user_id: 18 }, { branch_id: 'branch-1', global_view: false }), /تغيّر/);
assert.throws(() => assertPrinterExecutionSnapshotCurrent(profile, owner, { branch_id: 'branch-2', global_view: false }), /تغيّر/);
assert.throws(() => assertPrinterExecutionSnapshotCurrent(profile, owner, { branch_id: null, global_view: true }), /تغيّر/);
assert.throws(() => assertPrinterExecutionSnapshotCurrent(profile, { ...owner, tenant_slug: 'tenant-b' }, { branch_id: 'branch-1', global_view: false }), /تغيّر/);

console.log('printerExecutionSnapshot.spec.ts: OK');

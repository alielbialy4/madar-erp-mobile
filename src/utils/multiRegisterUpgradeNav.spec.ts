import assert from 'node:assert/strict';
import { webLinkToNav, sidebarActionKey } from '@/navigation/sidebarNavMap';

const upgrade = webLinkToNav('/branches/br-9/multi-register-upgrade', 'فرع ترقية');
assert.ok(upgrade);
assert.equal(upgrade!.kind, 'more');
if (upgrade!.kind === 'more') {
  assert.equal(upgrade.screen, 'BranchMultiRegisterUpgrade');
  assert.equal((upgrade.params as { branchId?: string }).branchId, 'br-9');
  assert.ok(sidebarActionKey(upgrade).includes('BranchMultiRegisterUpgrade'));
}

const cutover = webLinkToNav('/branches/br-9/register-cutover', 'فرع قطع');
assert.ok(cutover);
assert.equal(cutover!.kind, 'more');
if (cutover!.kind === 'more') {
  assert.equal(cutover.screen, 'BranchMultiRegisterCutover');
  assert.equal((cutover.params as { branchId?: string }).branchId, 'br-9');
}

console.log('multiRegisterUpgradeNav.spec.ts: OK');

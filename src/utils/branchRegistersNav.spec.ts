import assert from 'node:assert/strict';
import { webLinkToNav, sidebarActionKey } from '@/navigation/sidebarNavMap';

const registers = webLinkToNav('/branches/br-1/registers', 'فرع تجريبي');
assert.ok(registers);
assert.equal(registers!.kind, 'more');
if (registers!.kind === 'more') {
  assert.equal(registers.screen, 'BranchRegisters');
  assert.equal((registers.params as { branchId?: string }).branchId, 'br-1');
}

const archive = webLinkToNav('/vaults/archive');
assert.ok(archive);
assert.equal(archive!.kind, 'more');
if (archive!.kind === 'more') {
  assert.equal(archive.screen, 'FinancialAccounts');
}

const session = webLinkToNav('/register-sessions/sess-9');
assert.ok(session);
assert.equal(session!.kind, 'more');
if (session!.kind === 'more') {
  assert.equal(session.screen, 'RegisterSessionDetail');
  assert.equal((session.params as { id?: string }).id, 'sess-9');
  assert.ok(sidebarActionKey(session).includes('RegisterSessionDetail'));
}

const vaultDetail = webLinkToNav('/vaults/transactions/tx-1');
assert.ok(vaultDetail);
assert.equal(vaultDetail!.kind, 'more');
if (vaultDetail!.kind === 'more') {
  assert.equal(vaultDetail.screen, 'VaultTransactionDetail');
  assert.equal((vaultDetail.params as { id?: string }).id, 'tx-1');
}

console.log('branchRegistersNav.spec.ts: OK');

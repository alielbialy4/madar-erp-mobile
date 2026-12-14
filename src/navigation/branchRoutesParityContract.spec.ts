import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const navMap = readFileSync(join(__dirname, 'sidebarNavMap.ts'), 'utf8');

assert.ok(navMap.includes('registersMatch'));
assert.ok(navMap.includes('upgradeMatch'));
assert.ok(navMap.includes('cutoverMatch'));
assert.ok(navMap.includes('branchDetail'));
assert.ok(navMap.includes("screen: 'BranchDetail'"));
assert.ok(navMap.includes("screen: 'BranchRegisters'"));
assert.ok(navMap.includes("screen: 'BranchMultiRegisterUpgrade'"));
assert.ok(navMap.includes("screen: 'BranchMultiRegisterCutover'"));

console.log('branchRoutesParityContract.spec.ts: ok');

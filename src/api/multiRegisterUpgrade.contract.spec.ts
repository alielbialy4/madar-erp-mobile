/**
 * Static contract mirror for multi-register upgrade/cutover vs approved web clients.
 * Run: npx tsx src/api/multiRegisterUpgrade.contract.spec.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../..');
const branchesManage = readFileSync(resolve(root, 'src/api/branchesManage.ts'), 'utf8');
const posRegisters = readFileSync(resolve(root, 'src/api/posRegisters.ts'), 'utf8');

assert.match(branchesManage, /\/branches\/\$\{id\}\/multi-register-upgrade\/preflight/);
assert.match(branchesManage, /\/branches\/\$\{id\}\/multi-register-upgrade`/);
assert.match(branchesManage, /adopt-legacy-vault/);
assert.match(branchesManage, /reclassify-empty-legacy-vault/);
assert.match(posRegisters, /\/multi-register\/readiness/);
assert.match(posRegisters, /\/multi-register\/transitions/);
assert.match(posRegisters, /\/multi-register\/transition/);
assert.match(posRegisters, /to_mode:/);
assert.match(posRegisters, /getMultiRegisterReadiness:[\s\S]*?branchHeaders\(branchId\)/);
assert.match(posRegisters, /getMultiRegisterTransitions:[\s\S]*?branchHeaders\(branchId\)/);
assert.match(posRegisters, /transitionMultiRegisterMode:[\s\S]*?branchHeaders\(branchId\)/);
assert.doesNotMatch(posRegisters, /target_mode:/);

console.log('multiRegisterUpgrade.contract.spec.ts: OK');

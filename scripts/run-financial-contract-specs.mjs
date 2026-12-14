#!/usr/bin/env node
/**
 * Fixture-only financial / parity contract suite (no live tenant writes).
 * Exit non-zero if any spec fails.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const specs = [
  'src/utils/shiftOpenPayload.spec.ts',
  'src/utils/couponFormPayload.spec.ts',
  'src/utils/employeeFormPayload.spec.ts',
  'src/utils/adversarialMoney.spec.ts',
  'src/utils/salePayloadContracts.spec.ts',
  'src/screens/customers/customerWalletContract.spec.ts',
  'src/screens/vaults/vaultMovementContract.spec.ts',
  'src/screens/purchases/purchasePaymentContract.spec.ts',
  'src/utils/supplierPaymentPayload.spec.ts',
  'src/utils/driverSettlementPayload.spec.ts',
  'src/utils/buildDriverSettlementMoneyContext.spec.ts',
  'src/screens/delivery/driverSettlementCreateContract.spec.ts',
  'src/screens/refunds/fullRefundContract.spec.ts',
  'src/screens/dining/waiterSettleContract.spec.ts',
  'src/screens/dining/tableOrderSettleContract.spec.ts',
  'src/screens/pos/closeRegisterSessionContract.spec.ts',
  'src/services/pos/holdCartContracts.spec.ts',
  'src/navigation/branchRoutesParityContract.spec.ts',
  'src/screens/employees/employeesRouteParityContract.spec.ts',
];

let failed = 0;
const results = [];

for (const rel of specs) {
  const abs = join(root, rel);
  const run = spawnSync('npx', ['tsx', abs], { cwd: root, encoding: 'utf8' });
  const ok = run.status === 0;
  if (!ok) failed += 1;
  results.push({
    rel,
    ok,
    status: run.status,
    stderr: (run.stderr || '').trim().slice(0, 400),
    stdout: (run.stdout || '').trim().slice(-200),
  });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${rel}`);
  if (!ok && run.stderr) console.error(run.stderr);
}

console.log('\n--- summary ---');
console.log(`passed=${results.filter((r) => r.ok).length} failed=${failed} total=${results.length}`);
process.exit(failed ? 1 : 0);

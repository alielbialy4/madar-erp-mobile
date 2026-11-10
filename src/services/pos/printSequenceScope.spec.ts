/**
 * CERT-GAP-024: kitchen print-sequence scope helpers must exist and key by register when opt-in.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { kitchenPrintSequenceMapKey } from '@/utils/printSequencePolicy';

assert.equal(
  kitchenPrintSequenceMapKey('b1', 'manual_start', { registerId: 'r1' }),
  'b1:register:r1',
);
assert.equal(kitchenPrintSequenceMapKey('b1', 'branch_continuous', { registerId: 'r1' }), 'b1');

const gate = readFileSync(join(__dirname, '../../screens/pos/RegisterSessionGateSheet.tsx'), 'utf8');
assert.match(gate, /seedLocalKitchenPrintSequence/);

console.log('printSequenceScope.spec.ts: OK');

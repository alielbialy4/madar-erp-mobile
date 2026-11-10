/**
 * CERT-GAP-024/027: kitchen print-sequence scope seed + allocateNextPrintSequence consumers.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  computeNextPrintSequence,
  kitchenPrintSequenceMapKey,
} from '@/utils/printSequencePolicy';

assert.equal(
  kitchenPrintSequenceMapKey('b1', 'manual_start', { registerId: 'r1' }),
  'b1:register:r1',
);
assert.equal(kitchenPrintSequenceMapKey('b1', 'branch_continuous', { registerId: 'r1' }), 'b1');

assert.equal(computeNextPrintSequence(0, null, null), 1);
assert.equal(computeNextPrintSequence(4, 5, null), 5);
assert.equal(computeNextPrintSequence(5, 5, null), 1);
assert.equal(computeNextPrintSequence(9, 10, 7), 10);
assert.equal(computeNextPrintSequence(10, 10, 7), 7);

const gate = readFileSync(join(__dirname, '../../screens/pos/RegisterSessionGateSheet.tsx'), 'utf8');
assert.match(gate, /seedLocalKitchenPrintSequence/);

const scopeSrc = readFileSync(join(__dirname, 'printSequenceScope.ts'), 'utf8');
assert.match(scopeSrc, /export async function allocateNextPrintSequence/);
assert.match(scopeSrc, /export async function syncPrintSequenceScope/);
assert.match(scopeSrc, /computeNextPrintSequence/);

const posStore = readFileSync(join(__dirname, '../../store/posStore.ts'), 'utf8');
assert.match(posStore, /allocateNextPrintSequence/);
assert.match(posStore, /print_sequence:\s*printSeqLocal/);
assert.match(posStore, /syncPrintSequenceScope/);

const kitchen = readFileSync(join(__dirname, 'posKitchenPrint.ts'), 'utf8');
assert.match(kitchen, /allocateNextPrintSequence/);
assert.doesNotMatch(kitchen, /POS-\$\{Date\.now\(\)\}/);

const offline = readFileSync(join(__dirname, '../offline/offlineCheckout.ts'), 'utf8');
assert.match(offline, /payload\.print_sequence/);

console.log('printSequenceScope.spec.ts: OK');

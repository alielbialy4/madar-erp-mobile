/**
 * CERT-GAP-022: Register session open must support cashier assignment when permitted.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sheet = readFileSync(join(__dirname, 'RegisterSessionGateSheet.tsx'), 'utf8');
const api = readFileSync(join(__dirname, '../../api/posRegisters.ts'), 'utf8');

assert.match(api, /cashier_user_id\?: number/);
assert.match(sheet, /open_register_session_for_others/);
assert.match(sheet, /cashier_user_id:\s*Number\(cashierUserId\)/);
assert.match(sheet, /settingsAPI\.getUsers/);

console.log('registerSessionCashierAssign.spec.ts: OK');

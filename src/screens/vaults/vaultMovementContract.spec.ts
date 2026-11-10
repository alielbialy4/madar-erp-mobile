/**
 * Vault movements must stamp classification + idempotency and support transfer like web.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const api = readFileSync(resolve(__dirname, '../../api/vaults.ts'), 'utf8');
const screen = readFileSync(resolve(__dirname, 'VaultsScreen.tsx'), 'utf8');

assert.match(api, /deposit:\s*\(vaultId/);
assert.match(api, /withdraw:\s*\(vaultId/);
assert.match(api, /transfer:\s*\(payload/);
assert.match(api, /idempotency_key/);
assert.match(api, /classification/);
assert.match(screen, /vaultsAPI\.deposit/);
assert.match(screen, /vaultsAPI\.withdraw/);
assert.match(screen, /vaultsAPI\.transfer/);
assert.match(screen, /customer_collection/);
assert.match(screen, /operating_expense/);
assert.doesNotMatch(screen, /post\(endpoint/);

console.log('vaultMovementContract.spec.ts: OK');

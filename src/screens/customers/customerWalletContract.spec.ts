/**
 * Customer wallet deposit/withdraw must stamp financial_account_id + client_uuid like web.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const api = readFileSync(resolve(__dirname, '../../api/wallet.ts'), 'utf8');
const detail = readFileSync(resolve(__dirname, 'CustomerDetailScreen.tsx'), 'utf8');
const nav = readFileSync(resolve(__dirname, '../../navigation/sidebarNavMap.ts'), 'utf8');

assert.match(api, /financial_account_id:\s*string/);
assert.match(api, /client_uuid:\s*string/);
assert.match(detail, /financial_account_id:\s*paymentSource\.id/);
assert.match(detail, /client_uuid:\s*walletClientUuidRef/);
assert.match(detail, /customer_wallet_deposit/);
assert.match(detail, /customer_wallet_withdrawal/);
assert.match(detail, /RegisterDrawerSessionPicker/);
assert.match(nav, /CustomerDetail/);

console.log('customerWalletContract.spec.ts: OK');

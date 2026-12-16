import assert from 'node:assert/strict';
import ar from '../../i18n/locales/ar.json';
import en from '../../i18n/locales/en.json';
import type { VaultTransaction } from '../../api/vaults';
import {
  vaultTransactionAccountLabel,
  vaultTransactionBadgeTone,
  vaultTransactionNote,
  vaultTransactionReferenceLabel,
  vaultTransactionTimestamp,
  vaultTransactionTitle,
  vaultTransactionTypeLabel,
} from './vaultTransactionFormat';

const makeT = (dict: Record<string, string>) => (key: string) => dict[key] ?? key;
const tAr = makeT(ar as Record<string, string>);
const tEn = makeT(en as Record<string, string>);

const transferInRow: VaultTransaction = {
  id: '01a277b6-9d50-7f4b-b120-a7af14c954dc',
  type: 'transfer_in',
  direction: 'in',
  amount: '10000.5000',
  vault_name: 'خزينة المعادي الرئيسية',
  financial_account_name: 'خزينة المعادي الرئيسية',
  branch_name: 'الفرع الرئيسي - المعادي',
  creator_name: 'Tariq Al-Mansoor',
  note: 'Float BR-MAIN',
  reference_type: 'financial_account_transfer',
  reference_id: '42890f54-65c1-4d5b-a509-652ee603cbaf',
  reference: {
    type: 'financial_account_transfer',
    id: '42890f54-65c1-4d5b-a509-652ee603cbaf',
    transfer_group_id: '42890f54-65c1-4d5b-a509-652ee603cbaf',
  },
  created_at: '2026-12-15T01:30:00Z',
};

const cibExternalDeposit: VaultTransaction = {
  id: '01a277b6-5510-7628-9adc-6ea98918af6b',
  type: 'external_deposit',
  direction: 'in',
  amount: '50000.0000',
  vault_name: null,
  financial_account_name: 'الحساب البنكي الرئيسي CIB',
  branch_name: 'الفرع الرئيسي - المعادي',
  creator_name: 'Tariq Al-Mansoor',
  note: 'OMEGA X Working Capital',
  reference_type: 'App\\Models\\FinancialAccount',
  reference_id: '01a277a6-0df1-73d2-a454-32107717ca10',
  created_at: '2026-12-15T01:20:00Z',
};

assert.equal(vaultTransactionTypeLabel('external_withdrawal', tAr, true), 'سحب خارجي');
assert.equal(vaultTransactionTypeLabel('external_withdrawal', tEn, false), 'External withdrawal');
assert.equal(vaultTransactionTypeLabel('transfer_in', tAr, true), 'تحويل وارد');
assert.equal(vaultTransactionAccountLabel(transferInRow, true), 'خزينة المعادي الرئيسية');
assert.equal(vaultTransactionAccountLabel(cibExternalDeposit, true), 'الحساب البنكي الرئيسي CIB');
assert.equal(vaultTransactionNote(transferInRow), 'Float BR-MAIN');
assert.equal(vaultTransactionTitle(cibExternalDeposit, tAr, true), 'OMEGA X Working Capital');
assert.equal(vaultTransactionTimestamp(cibExternalDeposit), '2026-12-15T01:20:00Z');
assert.equal(vaultTransactionBadgeTone(transferInRow.type, transferInRow.direction), 'success');
assert.equal(vaultTransactionBadgeTone('external_withdrawal', 'out'), 'warning');

const transferRefAr = vaultTransactionReferenceLabel(transferInRow, true);
assert.doesNotMatch(transferRefAr, /\[object Object\]/);
assert.match(transferRefAr, /تحويل حساب مالي #42890f54/);

const cibRefEn = vaultTransactionReferenceLabel(cibExternalDeposit, false);
assert.match(cibRefEn, /Financial account #01a277a6/);

console.log('vaultTransactionFormat.spec.ts: OK');

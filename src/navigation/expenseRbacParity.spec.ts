/**
 * DEF-C10-001 regression contract: expense/vault RBAC separation on Mobile.
 * Run: npx tsx src/navigation/expenseRbacParity.spec.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildMobileSidebarMenu, type MobileSidebarMenuItem } from './buildSidebarMenu';

function flattenLinks(items: MobileSidebarMenuItem[]): string[] {
  const links: string[] = [];
  for (const item of items) {
    if (item.link) links.push(item.link);
    if (item.subItems) links.push(...flattenLinks(item.subItems));
  }
  return links;
}

// 1. Waiter / delivery / sales-only user (process_sales + open_shift) MUST NOT see /expenses or /vaults
const waiterLinks = flattenLinks(
  buildMobileSidebarMenu(
    false,
    (perm) => ['process_sales', 'open_shift', 'manage_dining'].includes(perm),
    'branch',
    () => true,
  ),
);
assert.equal(waiterLinks.includes('/expenses'), false, 'waiter must not see /expenses');
assert.equal(waiterLinks.includes('/vaults'), false, 'waiter must not see /vaults');
assert.equal(waiterLinks.includes('/financial-accounts'), false, 'waiter must not see /financial-accounts');

// 2. Cashier with record_register_expense (alongside process_sales + open_shift) sees /expenses only, not vaults
const cashierLinks = flattenLinks(
  buildMobileSidebarMenu(
    false,
    (perm) => ['process_sales', 'open_shift', 'record_register_expense'].includes(perm),
    'branch',
    () => true,
  ),
);
assert.equal(cashierLinks.includes('/expenses'), true, 'cashier with record_register_expense sees /expenses');
assert.equal(cashierLinks.includes('/vaults'), false, 'cashier must not see /vaults');
assert.equal(cashierLinks.includes('/financial-accounts'), false, 'cashier must not see /financial-accounts');

// 3. Separated expense creator/viewer/payer permissions expose /expenses
for (const perm of ['view_expenses', 'create_expenses', 'pay_expense', 'manage_expenses', 'approve_expenses']) {
  const links = flattenLinks(
    buildMobileSidebarMenu(false, (p) => p === perm, 'branch', () => true),
  );
  assert.equal(links.includes('/expenses'), true, `${perm} must expose /expenses`);
}

// 4. Screen & balance redaction guards remain intact
const expensesScreen = readFileSync(resolve(__dirname, '../screens/expenses/ExpensesScreen.tsx'), 'utf8');
assert.equal(expensesScreen.includes("'process_sales'"), false, 'ExpensesScreen must not use process_sales');
assert.match(expensesScreen, /record_register_expense/);

const expenseCreateScreen = readFileSync(resolve(__dirname, '../screens/expenses/ExpenseCreateScreen.tsx'), 'utf8');
assert.match(expenseCreateScreen, /canPayTreasury/);
assert.match(expenseCreateScreen, /record_register_expense/);

const expenseDetailScreen = readFileSync(resolve(__dirname, '../screens/expenses/ExpenseDetailScreen.tsx'), 'utf8');
assert.match(expenseDetailScreen, /pay_expense/);

const vaultsScreen = readFileSync(resolve(__dirname, '../screens/vaults/VaultsScreen.tsx'), 'utf8');
assert.match(vaultsScreen, /view_account_balances/);
assert.match(vaultsScreen, /canViewBalances && item\.balance != null \? Number\(item\.balance\) : '—'/);

console.log('expenseRbacParity.spec.ts: OK');

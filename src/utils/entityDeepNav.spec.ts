import assert from 'node:assert/strict';
import { webLinkToNav } from '@/navigation/sidebarNavMap';

assert.equal(webLinkToNav('/login'), undefined);
assert.equal(webLinkToNav('/logout'), undefined);

const branch = webLinkToNav('/branches/br-2');
assert.ok(branch);
assert.equal(branch!.kind, 'more');
if (branch!.kind === 'more') {
  assert.equal(branch.screen, 'BranchDetail');
  assert.equal((branch.params as { id?: string }).id, 'br-2');
}

const customer = webLinkToNav('/customers/9', 'عميل');
assert.ok(customer);
assert.equal(customer!.kind, 'more');
if (customer!.kind === 'more') {
  assert.equal(customer.screen, 'CustomerDetail');
  assert.equal((customer.params as { id?: number }).id, 9);
}

const sale = webLinkToNav('/sales/88');
assert.ok(sale);
assert.equal(sale!.kind, 'sales');
if (sale!.kind === 'sales') {
  assert.equal(sale.screen, 'SaleDetail');
  assert.equal((sale.params as { id?: number }).id, 88);
}

const purchase = webLinkToNav('/purchases/12');
assert.ok(purchase);
assert.equal(purchase!.kind, 'more');
if (purchase!.kind === 'more') {
  assert.equal(purchase.screen, 'PurchaseDetail');
}

const editPurchase = webLinkToNav('/purchases/edit/12');
assert.ok(editPurchase);
assert.equal(editPurchase!.kind, 'more');
if (editPurchase!.kind === 'more') {
  assert.equal(editPurchase.screen, 'EditPurchase');
}

const adjCreate = webLinkToNav('/inventory/adjustments/create');
assert.ok(adjCreate);
assert.equal(adjCreate!.kind, 'more');
if (adjCreate!.kind === 'more') {
  assert.equal(adjCreate.screen, 'StockAdjustment');
}

const trCreate = webLinkToNav('/inventory/transfers/create');
assert.ok(trCreate);
assert.equal(trCreate!.kind, 'more');
if (trCreate!.kind === 'more') {
  assert.equal(trCreate.screen, 'StockTransfer');
}

const statement = webLinkToNav('/purchases/suppliers/33/statement');
assert.ok(statement);
assert.equal(statement!.kind, 'more');
if (statement!.kind === 'more') {
  assert.equal(statement.screen, 'SupplierStatement');
}

console.log('entityDeepNav.spec.ts: OK');

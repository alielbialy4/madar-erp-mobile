import assert from 'node:assert/strict';
import { webLinkToNav } from '@/navigation/sidebarNavMap';

const marketingHub = webLinkToNav('/marketing');
assert.ok(marketingHub);
assert.equal(marketingHub!.kind, 'more');
if (marketingHub!.kind === 'more') {
  assert.equal(marketingHub.screen, 'Promotions');
}

const supplierReport = webLinkToNav('/report/55', 'مورد');
assert.ok(supplierReport);
assert.equal(supplierReport!.kind, 'more');
if (supplierReport!.kind === 'more') {
  assert.equal(supplierReport.screen, 'SupplierReport');
  assert.equal((supplierReport.params as { id?: string }).id, '55');
}

const couponCreate = webLinkToNav('/marketing/coupons/create');
assert.ok(couponCreate);
assert.equal(couponCreate!.kind, 'more');
if (couponCreate!.kind === 'more') {
  assert.equal(couponCreate.screen, 'CouponForm');
}

const couponEdit = webLinkToNav('/marketing/coupons/c-1/edit');
assert.ok(couponEdit);
assert.equal(couponEdit!.kind, 'more');
if (couponEdit!.kind === 'more') {
  assert.equal(couponEdit.screen, 'CouponForm');
  assert.equal((couponEdit.params as { id?: string }).id, 'c-1');
}

const promoCreate = webLinkToNav('/marketing/promotions/create');
assert.ok(promoCreate);
assert.equal(promoCreate!.kind, 'more');
if (promoCreate!.kind === 'more') {
  assert.equal(promoCreate.screen, 'PromotionForm');
}

const insights = webLinkToNav('/products/42/insights', 'منتج');
assert.ok(insights);
assert.equal(insights!.kind, 'products');
if (insights!.kind === 'products') {
  assert.equal(insights.screen, 'ProductInsights');
  assert.equal((insights.params as { id?: number }).id, 42);
}

console.log('marketingDeepNav.spec.ts: OK');

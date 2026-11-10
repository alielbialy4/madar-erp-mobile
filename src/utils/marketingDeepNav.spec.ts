import assert from 'node:assert/strict';
import { webLinkToNav } from '@/navigation/sidebarNavMap';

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

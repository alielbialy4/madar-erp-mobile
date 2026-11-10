import assert from 'node:assert/strict';
import {
  PENDING_TAKEAWAY_CHANNEL_BLOCKED_AR,
  buildPendingTakeawayDraftFromCart,
  pendingTakeawaySaleToCart,
} from './pendingTakeawayCart';

const draft = buildPendingTakeawayDraftFromCart({
  cart: [
    { product_id: 1, product_name: 'A', quantity: 2, unit_price: 10, discount: 0 },
    { product_id: 2, product_name: 'B', quantity: 1, unit_price: 5, discount: 1 },
  ],
  customer: { id: 9, name: 'عميل' },
  manualDiscount: 2,
  appliedCoupon: null,
  promotionDiscount: 1,
  tax: 0,
  serviceCharge: 0,
  clientUuid: 'uuid-1',
  clientOpId: 'op-1',
});

assert.equal(draft.payload.client_uuid, 'uuid-1');
assert.equal(draft.payload.client_op_id, 'op-1');
assert.equal(draft.payload.items.length, 2);
assert.equal(draft.payload.customer_id, 9);
assert.equal(draft.payload.promotion_discount, 1);
assert.ok(draft.payload.total > 0);

const restored = pendingTakeawaySaleToCart({
  id: 44,
  discount: 5,
  promotion_discount: 1,
  coupon_discount: 1,
  cart_discount: 3,
  notes: 'اختبار',
  customer: { id: 9, name: 'عميل' },
  items: [
    { product_id: 1, product_name: 'A', quantity: 2, unit_price: 10, discount: 0 },
  ],
});
assert.equal(restored.lines.length, 1);
assert.equal(restored.manualDiscount, 3);
assert.equal(restored.customer?.id, 9);
assert.equal(restored.notes, 'اختبار');
assert.ok(PENDING_TAKEAWAY_CHANNEL_BLOCKED_AR.includes('قنوات'));

const optionDraft = buildPendingTakeawayDraftFromCart({
  cart: [
    {
      product_id: 3,
      product_name: 'Burger',
      quantity: 1,
      unit_price: 150,
      discount: 0,
      selected_options: [
        {
          product_option_group_id: 4,
          group_title: 'Extras',
          pricing_type: 'per_option',
          price_behavior: 'additive',
          options: [{ product_option_id: 41, name: 'Cheese', option_price: 20, applied_price: 20 }],
        },
      ],
    },
  ],
  customer: null,
  manualDiscount: 0,
  appliedCoupon: null,
  clientUuid: 'uuid-opt',
});
assert.equal(optionDraft.payload.items[0].unit_price, 170);
assert.ok(optionDraft.payload.items[0].client_cart_line_id);

console.log('pendingTakeawayCart.spec.ts: OK');

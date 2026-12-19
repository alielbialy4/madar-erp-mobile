/**
 * Run: npx tsx src/components/printing/kitchenTicketFormat.spec.ts
 */
import assert from 'node:assert/strict';
import {
  resolveKitchenItemModifierLines,
  resolveKitchenOrderRef,
  resolveKitchenOrderType,
  resolveKitchenPurposeBanner,
} from './kitchenTicketFormat';
import { kitchenPrintLabels } from '@/constants/printLabels';

// Cashier typo fixed
assert.equal(kitchenPrintLabels.cashier, 'الكاشير');

// Order ref prefers print_sequence, falls back to order_label
assert.equal(
  resolveKitchenOrderRef({ order_label: 'POS-9', print_sequence: 42, items: [] }),
  '42',
);
assert.equal(
  resolveKitchenOrderRef({ order_label: '17', items: [] }),
  '17',
);

// Localized order types — never raw English enums
assert.equal(resolveKitchenOrderType({ order_label: '1', order_type: 'dine_in', items: [] }), 'صالة');
assert.equal(resolveKitchenOrderType({ order_label: '1', order_type: 'takeaway', items: [] }), 'تيك أواي');
assert.equal(resolveKitchenOrderType({ order_label: '1', order_type: 'delivery', items: [] }), 'توصيل');
assert.equal(
  resolveKitchenOrderType({ order_label: '1', table_name: 'T2', items: [] }),
  'صالة',
);

// Purpose banners
assert.equal(resolveKitchenPurposeBanner({ order_label: '1', is_reprint: true, items: [] }), 'إعادة طباعة');
assert.equal(resolveKitchenPurposeBanner({ order_label: '1', ticket_purpose: 'cancel', items: [] }), 'إلغاء طلب');
assert.equal(resolveKitchenPurposeBanner({ order_label: '1', ticket_purpose: 'add_items', items: [] }), 'إضافة أصناف');
assert.equal(resolveKitchenPurposeBanner({ order_label: '1', items: [] }), null);

// DEF-PRINT-004: No duplicate modifiers when both options and modifiers exist
const deduped = resolveKitchenItemModifierLines({
  name: 'برجر أوميجا كلاسيك',
  quantity: 1,
  modifiers: ['جبن إضافي', 'بصل مكرمل'],
  options: [
    {
      group_title: 'إضافات البرجر',
      options: [
        { name: 'جبن إضافي', applied_price: 20 },
        { name: 'بصل مكرمل', applied_price: 20 },
      ],
    },
  ],
});
assert.deepEqual(deduped, ['إضافات البرجر: جبن إضافي', 'إضافات البرجر: بصل مكرمل']);

// Preserves genuine repeated modifier entries when present in options
const repeated = resolveKitchenItemModifierLines({
  name: 'برجر أوميجا كلاسيك',
  quantity: 1,
  options: [
    {
      group_title: 'إضافات',
      options: [{ name: 'جبن إضافي' }, { name: 'جبن إضافي' }],
    },
  ],
});
assert.deepEqual(repeated, ['إضافات: جبن إضافي', 'إضافات: جبن إضافي']);

// Falls back to modifiers when options absent
const fallback = resolveKitchenItemModifierLines({
  name: 'مندي لحم',
  quantity: 2,
  modifiers: ['حار', 'بدون مكسرات'],
});
assert.deepEqual(fallback, ['حار', 'بدون مكسرات']);

console.log('kitchenTicketFormat.spec.ts: OK');

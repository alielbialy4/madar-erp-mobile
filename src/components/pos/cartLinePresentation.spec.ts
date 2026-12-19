/**
 * Run: npx tsx src/components/pos/cartLinePresentation.spec.ts
 */
import assert from 'node:assert/strict';
import {
  effectiveCartLineUnitPrice,
  formatCartLineDetails,
  formatCartOrderCountSummary,
} from './cartLinePresentation';
import type { CartLine } from '@/utils/cartLine';

// DEF-POS-UI-001: Price-defining option (base unit_price = 0, variant/option = 220)
const mandiLine: CartLine = {
  product_id: 1,
  product_name: 'مندي لحم أوميجا',
  unit_price: 0,
  quantity: 1,
  discount: 0,
  selected_options: [
    {
      group_id: 10,
      group_title: 'الحجم',
      price_behavior: 'defines_base_price',
      pricing_type: 'per_option',
      options: [{ id: 101, name: 'نفر فردي', option_price: 220, applied_price: 220 }],
    },
  ],
};
assert.equal(effectiveCartLineUnitPrice(mandiLine), 220);

// Base price + modifiers (150 + 20 + 20 = 190)
const burgerLine: CartLine = {
  product_id: 8,
  product_name: 'برجر أوميجا كلاسيك',
  unit_price: 150,
  quantity: 2,
  discount: 0,
  selected_options: [
    {
      group_id: 20,
      group_title: 'إضافات البرجر',
      pricing_type: 'per_option',
      options: [
        { id: 201, name: 'جبن إضافي', option_price: 20, applied_price: 20 },
        { id: 202, name: 'بصل مكرمل', option_price: 20, applied_price: 20 },
      ],
    },
  ],
};
assert.equal(effectiveCartLineUnitPrice(burgerLine), 190);
assert.deepEqual(formatCartLineDetails(burgerLine), ['إضافات البرجر: جبن إضافي، بصل مكرمل']);

// Order counts distinguish distinct lines vs total qty
assert.deepEqual(formatCartOrderCountSummary([]), { lineCount: 0, totalQty: 0, label: 'فارغة' });
assert.deepEqual(formatCartOrderCountSummary([{ quantity: 1 }, { quantity: 2 }]), {
  lineCount: 2,
  totalQty: 3,
  label: '2 أصناف · 3 قطع',
});
assert.deepEqual(formatCartOrderCountSummary([{ quantity: 1 }, { quantity: 1 }]), {
  lineCount: 2,
  totalQty: 2,
  label: '2 قطع',
});

console.log('cartLinePresentation.spec.ts: OK');

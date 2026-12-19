import assert from 'node:assert/strict';
import { resolvePosProductAvailability } from '@/utils/posProductAvailability';
import {
  computePosGridColumns,
  formatPosCardAvailability,
  resolvePosCardAction,
} from './posProductCardModel';

// 1. Arabic RTL availability card labels
assert.deepEqual(
  formatPosCardAvailability(
    resolvePosProductAvailability({ inventory_mode: 'stock_product', branch_available_quantity: 25, min_stock_alert: 5 }, true),
    true,
  ),
  { tone: 'success', label: 'متاح 25' },
);

assert.deepEqual(
  formatPosCardAvailability(
    resolvePosProductAvailability({ inventory_mode: 'stock_product', branch_available_quantity: 2, min_stock_alert: 5 }, true),
    true,
  ),
  { tone: 'warning', label: 'باقي 2' },
);

assert.deepEqual(
  formatPosCardAvailability(
    resolvePosProductAvailability({ inventory_mode: 'stock_product', branch_available_quantity: 1.5, min_stock_alert: 5 }, true),
    true,
  ),
  { tone: 'warning', label: 'باقي 1.5' },
);

assert.deepEqual(
  formatPosCardAvailability(
    resolvePosProductAvailability({ inventory_mode: 'stock_product', branch_available_quantity: 0 }, true),
    true,
  ),
  { tone: 'danger', label: 'غير متاح' },
);

assert.deepEqual(
  formatPosCardAvailability(
    resolvePosProductAvailability({ inventory_mode: 'recipe_product', branch_available_quantity: 0 }, true),
    true,
  ),
  { tone: 'info', label: 'وصفة' },
);

assert.deepEqual(
  formatPosCardAvailability(
    resolvePosProductAvailability({ inventory_mode: 'non_stock' }, true),
    true,
  ),
  { tone: 'neutral', label: 'غير مخزني' },
);

assert.deepEqual(
  formatPosCardAvailability(
    resolvePosProductAvailability({ inventory_mode: 'stock_product', branch_available_quantity: 12 }, false),
    true,
  ),
  { tone: 'success', label: 'متاح 12 · محلي' },
);

// 2. English LTR availability card labels
assert.deepEqual(
  formatPosCardAvailability(
    resolvePosProductAvailability({ inventory_mode: 'stock_product', branch_available_quantity: 19, min_stock_alert: 3 }, true),
    false,
  ),
  { tone: 'success', label: 'In stock 19' },
);
assert.deepEqual(
  formatPosCardAvailability(
    resolvePosProductAvailability({ inventory_mode: 'stock_product', branch_available_quantity: 2, min_stock_alert: 3 }, true),
    false,
  ),
  { tone: 'warning', label: '2 left' },
);

// 3. Action indicators (simple vs variant vs modifier)
assert.deepEqual(resolvePosCardAction({ variants: [], option_groups: [] }, true), {
  kind: 'add',
  label: '+',
});
assert.deepEqual(
  resolvePosCardAction({ variants: [{ id: 'v1', name: 'كبير', price: 120 } as never], option_groups: [] }, true),
  { kind: 'variant', label: 'اختيار الحجم' },
);
assert.deepEqual(
  resolvePosCardAction(
    { variants: [], option_groups: [{ id: 'g1', name: 'إضافات', options: [{ id: 'o1', name: 'جبن' }] } as never] },
    true,
  ),
  { kind: 'modifier', label: 'خيارات' },
);
assert.deepEqual(
  resolvePosCardAction({ variants: [{ id: 'v1', name: 'Large', price: 120 } as never], option_groups: [] }, false),
  { kind: 'variant', label: 'Select size' },
);

// 4. Responsive column counts based on available catalog width
assert.equal(computePosGridColumns(360, false), 2);
assert.equal(computePosGridColumns(420, false), 2);
assert.equal(computePosGridColumns(600, false), 3);
assert.equal(computePosGridColumns(500, true), 2);
assert.equal(computePosGridColumns(620, true), 3);
assert.equal(computePosGridColumns(880, true), 4); // Samsung Tab A7 landscape available catalog width
assert.equal(computePosGridColumns(1240, true), 5); // Wide desktop / Expo Web

console.log('posProductCardModel.spec.ts: OK');

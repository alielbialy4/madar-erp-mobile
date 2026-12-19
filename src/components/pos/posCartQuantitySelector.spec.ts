import assert from 'node:assert/strict';
import type { CartLine } from '@/utils/cartLine';
import {
  formatSelectedQtyBadge,
  getCartProductQuantityMap,
  selectCartProductQuantity,
} from './posCartQuantitySelector';

function mockLine(productId: number, quantity: number, variantId?: string): CartLine {
  return {
    product_id: productId,
    name: `Product ${productId}`,
    quantity,
    unit_price: 10,
    discount: 0,
    variant_id: variantId ?? null,
    selected_options: [],
  } as unknown as CartLine;
}

// 1. Aggregates variants & modifiers of the same product cleanly
const cart1: CartLine[] = [
  mockLine(10, 1, 'small'),
  mockLine(10, 2, 'large'),
  mockLine(20, 1),
];
const map1 = getCartProductQuantityMap(cart1);
assert.equal(map1[10], 3);
assert.equal(map1[20], 1);
assert.equal(selectCartProductQuantity(cart1, 10), 3);
assert.equal(selectCartProductQuantity(cart1, 999), 0);

// 2. WeakMap returns exact same reference for repeated lookups on same cart reference (O(1) cached)
const map1Again = getCartProductQuantityMap(cart1);
assert.strictEqual(map1, map1Again);

// 3. New cart reference recomputes cleanly without leaking old quantities
const cart2: CartLine[] = [mockLine(20, 2)];
const map2 = getCartProductQuantityMap(cart2);
assert.notStrictEqual(map1, map2);
assert.equal(selectCartProductQuantity(cart2, 10), 0);
assert.equal(selectCartProductQuantity(cart2, 20), 2);

// 4. Fractional quantities aggregate cleanly without IEEE-754 noise
const fractionalCart: CartLine[] = [mockLine(7, 0.1), mockLine(7, 0.2), mockLine(8, 1.5)];
assert.equal(selectCartProductQuantity(fractionalCart, 7), 0.3);
assert.equal(selectCartProductQuantity(fractionalCart, 8), 1.5);

// 5. Compact navy badge formatter
assert.equal(formatSelectedQtyBadge(0), null);
assert.equal(formatSelectedQtyBadge(-1), null);
assert.equal(formatSelectedQtyBadge(1), '1×');
assert.equal(formatSelectedQtyBadge(12), '12×');
assert.equal(formatSelectedQtyBadge(1.5), '1.5×');
assert.equal(formatSelectedQtyBadge(0.25), '0.25×');
assert.equal(formatSelectedQtyBadge(2.0), '2×');

console.log('posCartQuantitySelector.spec.ts: OK');

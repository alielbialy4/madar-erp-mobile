import type { CartLine } from '@/utils/cartLine';

const cartQuantityMapCache = new WeakMap<readonly CartLine[], Record<number, number>>();

function roundQuantity(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Computes and caches aggregate cart quantity per product_id in a WeakMap keyed by
 * the immutable Zustand `cart` array reference.
 *
 * Complexity:
 * - O(cart.length) ONCE per cart state transition.
 * - O(1) lookup for every PosProductCard selector across catalogs of any size.
 */
export function getCartProductQuantityMap(cart: readonly CartLine[]): Record<number, number> {
  const cached = cartQuantityMapCache.get(cart);
  if (cached) return cached;

  const map: Record<number, number> = {};
  for (let i = 0; i < cart.length; i += 1) {
    const line = cart[i];
    const pid = Number(line.product_id);
    const qty = Number(line.quantity ?? 0);
    if (!Number.isFinite(pid) || !Number.isFinite(qty) || qty <= 0) continue;
    map[pid] = roundQuantity((map[pid] ?? 0) + qty);
  }
  cartQuantityMapCache.set(cart, map);
  return map;
}

export function selectCartProductQuantity(cart: readonly CartLine[], productId: number): number {
  return getCartProductQuantityMap(cart)[productId] ?? 0;
}

/**
 * Formats selected quantity for the compact navy corner badge (e.g. `1×`, `3×`, `1.5×`).
 * Returns null when quantity is zero or invalid.
 */
export function formatSelectedQtyBadge(qty: number): string | null {
  if (!Number.isFinite(qty) || qty <= 0) return null;
  const normalized = roundQuantity(qty);
  const text = Number.isInteger(normalized)
    ? String(normalized)
    : normalized.toFixed(3).replace(/\.?0+$/, '');
  return `${text}×`;
}

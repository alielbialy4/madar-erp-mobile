import type { Product } from '@/types/api';

export type PosAvailabilityKind =
  | 'available'
  | 'low_stock'
  | 'out_of_stock'
  | 'recipe'
  | 'non_stock'
  | 'unknown';

export type PosAvailabilityTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export type PosProductAvailability = {
  kind: PosAvailabilityKind;
  tone: PosAvailabilityTone;
  label: string;
  secondaryLabel?: string | null;
  qty: number | null;
  unavailable: boolean;
  staleOffline: boolean;
};

/**
 * Authoritative POS product availability classification matching Web ERP semantics:
 * - non_stock (`inventory_mode === 'non_stock'` or `track_inventory === false`): never unavailable.
 * - recipe_product (`inventory_mode === 'recipe_product'`): never marked out of stock on card.
 * - stock_product: reads `branch_available_quantity ?? available_quantity ?? stock_quantity`.
 *   Never invents a numeric figure when quantity is missing (`unknown`).
 */
export function resolvePosProductAvailability(
  product: Pick<
    Product,
    | 'inventory_mode'
    | 'track_inventory'
    | 'branch_available_quantity'
    | 'available_quantity'
    | 'stock_quantity'
    | 'min_stock_alert'
  >,
  isOnline = true,
): PosProductAvailability {
  const mode =
    product.inventory_mode ??
    (product.track_inventory === false ? 'non_stock' : 'stock_product');

  if (mode === 'non_stock') {
    return {
      kind: 'non_stock',
      tone: 'neutral',
      label: 'غير مخزني',
      qty: null,
      unavailable: false,
      staleOffline: false,
    };
  }

  if (mode === 'recipe_product') {
    return {
      kind: 'recipe',
      tone: 'info',
      label: 'وصفة',
      qty: null,
      unavailable: false,
      staleOffline: false,
    };
  }

  const raw =
    product.branch_available_quantity ??
    product.available_quantity ??
    product.stock_quantity;

  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return {
      kind: 'unknown',
      tone: 'neutral',
      label: 'المخزون غير مؤكد',
      qty: null,
      unavailable: false,
      staleOffline: !isOnline,
    };
  }

  const qty = Number(raw);
  if (!Number.isFinite(qty)) {
    return {
      kind: 'unknown',
      tone: 'neutral',
      label: 'المخزون غير مؤكد',
      qty: null,
      unavailable: false,
      staleOffline: !isOnline,
    };
  }

  const staleOffline = !isOnline;
  const offlineSuffix = staleOffline ? ' (محلي)' : '';

  if (qty <= 0) {
    return {
      kind: 'out_of_stock',
      tone: 'danger',
      label: `غير متاح${offlineSuffix}`,
      qty: 0,
      unavailable: true,
      staleOffline,
    };
  }

  const minAlert = Number(product.min_stock_alert ?? 0);
  const formattedQty = Number.isInteger(qty) ? String(qty) : qty.toFixed(2).replace(/\.?0+$/, '');

  if (Number.isFinite(minAlert) && minAlert > 0 && qty <= minAlert) {
    return {
      kind: 'low_stock',
      tone: 'warning',
      label: `متاح: ${formattedQty}${offlineSuffix}`,
      secondaryLabel: 'مخزون منخفض',
      qty,
      unavailable: false,
      staleOffline,
    };
  }

  return {
    kind: 'available',
    tone: 'success',
    label: `متاح: ${formattedQty}${offlineSuffix}`,
    qty,
    unavailable: false,
    staleOffline,
  };
}

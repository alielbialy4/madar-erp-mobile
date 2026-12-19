import type { CartLine } from '@/utils/cartLine';
import { lineUnitPriceWithOptions } from '@/utils/cartPricing';

/**
 * Authoritative effective unit price for a cart line, including price-defining variants/options
 * and modifier deltas (fixes DEF-POS-UI-001 where base `unit_price` showed `0 ج.م`).
 */
export function effectiveCartLineUnitPrice(line: CartLine): number {
  return lineUnitPriceWithOptions(line);
}

/**
 * Distinguishes distinct cart lines (`lineCount`) from aggregate unit quantity (`totalQty`).
 */
export function formatCartOrderCountSummary(cart: Pick<CartLine, 'quantity'>[]): {
  lineCount: number;
  totalQty: number;
  label: string;
} {
  const lineCount = cart.length;
  const totalQty = cart.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
  if (lineCount === 0) {
    return { lineCount: 0, totalQty: 0, label: 'فارغة' };
  }
  const lineWord = lineCount === 1 ? 'صنف' : 'أصناف';
  const qtyWord = totalQty === 1 ? 'قطعة' : 'قطع';
  return {
    lineCount,
    totalQty,
    label:
      lineCount === totalQty
        ? `${totalQty} ${qtyWord}`
        : `${lineCount} ${lineWord} · ${totalQty} ${qtyWord}`,
  };
}

/**
 * Formats selected variant/modifiers into clean, non-truncated subtitle parts.
 */
export function formatCartLineDetails(item: CartLine): string[] {
  const details: string[] = [];
  if (item.variant_name?.trim()) {
    details.push(item.variant_name.trim());
  }
  for (const group of item.selected_options ?? []) {
    const names = (group.options ?? [])
      .map((o) => o.name?.trim())
      .filter((n): n is string => Boolean(n));
    if (names.length === 0) continue;
    const prefix = group.group_title?.trim();
    details.push(prefix ? `${prefix}: ${names.join('، ')}` : names.join('، '));
  }
  return details;
}

import type { Product } from '@/types/api';
import type {
  PosAvailabilityTone,
  PosProductAvailability,
} from '@/utils/posProductAvailability';

export type PosCardAvailabilityBadge = {
  label: string;
  tone: PosAvailabilityTone;
};

export type PosCardActionKind = 'add' | 'variant' | 'modifier';

export type PosCardActionDescriptor = {
  kind: PosCardActionKind;
  label: string;
};

function formatStockQty(qty: number | null): string | null {
  if (qty == null || !Number.isFinite(qty)) return null;
  const rounded = Math.round(qty * 100) / 100;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/\.?0+$/, '');
}

/**
 * Formats authoritative PosProductAvailability into concise, scannable card badge copy
 * (e.g. `متاح 19`, `باقي 2`, `غير متاح`, `وصفة`, `غير مخزني`) with full RTL/LTR support.
 * Never fabricates quantities or mutates stock authorization rules.
 */
export function formatPosCardAvailability(
  availability: PosProductAvailability,
  rtl = true,
): PosCardAvailabilityBadge {
  const qtyText = formatStockQty(availability.qty);
  const offlineSuffix = availability.staleOffline ? (rtl ? ' · محلي' : ' · local') : '';

  switch (availability.kind) {
    case 'available':
      return {
        tone: 'success',
        label: rtl
          ? `${qtyText != null ? `متاح ${qtyText}` : 'متاح'}${offlineSuffix}`
          : `${qtyText != null ? `In stock ${qtyText}` : 'In stock'}${offlineSuffix}`,
      };
    case 'low_stock':
      return {
        tone: 'warning',
        label: rtl
          ? `${qtyText != null ? `باقي ${qtyText}` : 'مخزون منخفض'}${offlineSuffix}`
          : `${qtyText != null ? `${qtyText} left` : 'Low stock'}${offlineSuffix}`,
      };
    case 'out_of_stock':
      return {
        tone: 'danger',
        label: rtl ? `غير متاح${offlineSuffix}` : `Out of stock${offlineSuffix}`,
      };
    case 'recipe':
      return {
        tone: 'info',
        label: rtl ? 'وصفة' : 'Recipe',
      };
    case 'non_stock':
      return {
        tone: 'neutral',
        label: rtl ? 'غير مخزني' : 'Non-stock',
      };
    default:
      return {
        tone: 'neutral',
        label: rtl ? 'غير مؤكد' : 'Unverified',
      };
  }
}

/**
 * Determines the bottom-end interaction indicator on a product card.
 */
export function resolvePosCardAction(
  product: Pick<Product, 'variants' | 'option_groups'>,
  rtl = true,
): PosCardActionDescriptor {
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    return {
      kind: 'variant',
      label: rtl ? 'اختيار الحجم' : 'Select size',
    };
  }
  const hasOptions = Boolean(
    product.option_groups?.some((group) => Array.isArray(group.options) && group.options.length > 0),
  );
  if (hasOptions) {
    return {
      kind: 'modifier',
      label: rtl ? 'خيارات' : 'Options',
    };
  }
  return {
    kind: 'add',
    label: '+',
  };
}

/**
 * Computes optimal POS product grid column count from the ACTUAL available catalog width
 * (after subtracting the cart panel on tablets).
 * Targets 4 readable columns (~195-225dp per card) on landscape tablets without sacrificing readability.
 */
export function computePosGridColumns(containerWidth: number, tablet: boolean): number {
  if (!tablet) {
    if (containerWidth >= 580) return 3;
    return 2;
  }
  if (containerWidth >= 1180) return 5;
  if (containerWidth >= 740) return 4;
  if (containerWidth >= 520) return 3;
  return 2;
}

import type { Product } from '@/types/api';

export type ProductScanMatch = {
  product: Product;
  unitId: number | null;
  unitName: string | null;
  variant: { id: string; name?: string | null } | null;
};

export type ProductScanResolution =
  | { status: 'not_found' }
  | { status: 'ambiguous' }
  | ({ status: 'matched' } & ProductScanMatch);

/**
 * Mirrors Web `resolveProductScanMatch` (`src/pages/POS/posUtils.ts:587-614`) +
 * variant barcode/SKU resolution. Ambiguous codes across multiple products/units/variants
 * never silently pick the first result.
 */
export function resolveProductScanMatch(products: Product[], code: string): ProductScanResolution {
  const trimmed = code.trim();
  const normalized = trimmed.toLowerCase();
  if (!normalized) return { status: 'not_found' };

  const candidates = new Map<string, ProductScanMatch>();
  const add = (
    product: Product,
    unitId: number | null,
    unitName: string | null,
    variant: { id: string; name?: string | null } | null = null,
  ) => {
    candidates.set(`${product.id}:${unitId ?? 'base'}:${variant?.id ?? 'base'}`, {
      product,
      unitId,
      unitName,
      variant,
    });
  };

  for (const product of products) {
    const baseUnit = product.units?.find((u) => u.is_base) ?? product.units?.[0] ?? null;
    const baseUnitId = baseUnit ? Number(baseUnit.id) : null;

    const extraBarcodes = (product.barcodes ?? []).map((b) =>
      b && typeof b === 'object' ? String((b as { barcode?: unknown }).barcode ?? '') : String(b ?? ''),
    );
    const productBarcodeMatches = [product.barcode, ...extraBarcodes]
      .filter((barcode): barcode is string => typeof barcode === 'string' && barcode.trim().length > 0)
      .some((barcode) => barcode.trim().toLowerCase() === normalized);
    if (productBarcodeMatches) {
      add(product, baseUnitId, null, null);
    }

    for (const unit of product.units ?? []) {
      if (unit.barcode && String(unit.barcode).trim().toLowerCase() === normalized) {
        add(product, Number(unit.id), unit.name ?? null, null);
      }
    }

    for (const v of product.variants ?? []) {
      const vBarcode = String((v as { barcode?: unknown }).barcode ?? '').trim().toLowerCase();
      const vSku = String(v.sku ?? '').trim().toLowerCase();
      if ((vBarcode && vBarcode === normalized) || (vSku && vSku === normalized)) {
        add(product, baseUnitId, null, { id: String(v.id), name: v.name ?? v.sku ?? null });
      }
    }
  }

  if (candidates.size === 0 && /^\d+$/.test(trimmed)) {
    const product = products.find((candidate) => String(candidate.id) === trimmed);
    if (product) {
      const baseUnit = product.units?.find((u) => u.is_base) ?? product.units?.[0] ?? null;
      add(product, baseUnit ? Number(baseUnit.id) : null, null, null);
    }
  }

  if (candidates.size === 0) return { status: 'not_found' };
  if (candidates.size > 1) return { status: 'ambiguous' };
  const match = Array.from(candidates.values())[0]!;
  return { status: 'matched', ...match };
}

/** Web `findProductByScan` — exact barcode / id match for scanner wedges. */
export function findProductByScan(products: Product[], code: string): Product | undefined {
  const result = resolveProductScanMatch(products, code);
  return result.status === 'matched' ? result.product : undefined;
}

/** Web POSSearchBar Enter gate for wedge scanners. */
export function looksLikeBarcodeScan(code: string): boolean {
  const trimmed = code.trim();
  return trimmed.length >= 8 && /^\d+$/.test(trimmed);
}

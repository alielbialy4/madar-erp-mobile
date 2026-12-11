/** Branch JSON `max_pos_manual_discount_percent`. Missing/null = unlimited. 0 = no manual discount. */

export const MAX_POS_MANUAL_DISCOUNT_PERCENT_KEY = 'max_pos_manual_discount_percent' as const;

export function roundMoney2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function normalizeMaxPosManualDiscountPercent(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(100, roundMoney2(n));
}

export function maxManualDiscountAmount(eligibleBase: number, capPercent: number | null): number | null {
  if (capPercent === null) return null;
  if (!Number.isFinite(eligibleBase) || eligibleBase <= 0) return 0;
  if (capPercent <= 0) return 0;
  return roundMoney2((eligibleBase * Math.min(100, capPercent)) / 100);
}

export function remainingInvoiceManualDiscount(input: {
  eligibleBase: number;
  capPercent: number | null;
  lineManualDiscount: number;
}): number | null {
  const max = maxManualDiscountAmount(input.eligibleBase, input.capPercent);
  if (max === null) return null;
  return Math.max(0, roundMoney2(max - Math.max(0, input.lineManualDiscount)));
}

export function combinedManualDiscountExceedsCap(input: {
  eligibleBase: number;
  capPercent: number | null;
  lineManualDiscount: number;
  invoiceManualDiscount: number;
}): boolean {
  const max = maxManualDiscountAmount(input.eligibleBase, input.capPercent);
  if (max === null) return false;
  const combined = roundMoney2(Math.max(0, input.lineManualDiscount) + Math.max(0, input.invoiceManualDiscount));
  if (input.capPercent !== null && input.capPercent <= 0) return combined > 0;
  return combined > max + 1e-9;
}

export type ParsedStockCountQuantity =
  | { ok: true; value: number }
  | { ok: false; value: 0; error: string };

const MAX_STOCK_COUNT_QUANTITY = 2147483647;

export function parseStockCountQuantity(raw: string | number): ParsedStockCountQuantity {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { ok: false, value: 0, error: 'أدخل الكمية المعدودة.' };
  const normalized = trimmed.replace(',', '.');
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized)) {
    return { ok: false, value: 0, error: 'الكمية يجب أن تكون رقمًا غير سالب (حتى 4 خانات عشرية).' };
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed > MAX_STOCK_COUNT_QUANTITY) {
    return { ok: false, value: 0, error: 'الكمية أكبر من الحد المسموح.' };
  }
  return { ok: true, value: parsed };
}

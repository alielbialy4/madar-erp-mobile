export type ParsedStockCountQuantity =
  | { ok: true; value: number }
  | { ok: false; value: 0; error: string };

export function parseStockCountQuantity(
  raw: string | number,
  options?: { allowDecimal?: boolean },
): ParsedStockCountQuantity {
  const value = String(raw ?? '').trim();
  if (!value) return { ok: false, value: 0, error: 'أدخل الكمية المعدودة.' };
  if (options?.allowDecimal) {
    if (!/^\d+(?:\.\d{1,4})?$/.test(value)) {
      return { ok: false, value: 0, error: 'الكمية يجب أن تكون رقمًا غير سالب (حتى 4 خانات عشرية).' };
    }
    const parsedDec = Math.round(Number(value) * 10000) / 10000;
    if (!Number.isFinite(parsedDec) || parsedDec < 0 || parsedDec > 2147483647) {
      return { ok: false, value: 0, error: 'الكمية أكبر من الحد المسموح.' };
    }
    return { ok: true, value: parsedDec };
  }
  if (!/^\d+(?:\.0+)?$/.test(value)) {
    return { ok: false, value: 0, error: 'الكمية يجب أن تكون عددًا صحيحًا غير سالب.' };
  }
  const parsed = Math.trunc(Number(value));
  if (!Number.isSafeInteger(parsed) || parsed > 2147483647) {
    return { ok: false, value: 0, error: 'الكمية أكبر من الحد المسموح.' };
  }
  return { ok: true, value: parsed };
}

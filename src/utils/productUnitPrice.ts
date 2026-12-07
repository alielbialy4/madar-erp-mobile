export function isValidOptionalUnitSellingPrice(value: number | string | null | undefined): boolean {
  if (value == null || value === '') return true;
  const text = String(value).trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text)) return false;
  const amount = Number(text);
  return Number.isFinite(amount) && amount >= 0;
}

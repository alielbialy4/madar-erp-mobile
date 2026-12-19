const moneyFormatter = new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 2 });
const numberFormatter = new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 4 });
const dateOnlyFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});
const dateTimeFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function defaultCurrencyLabel(): string {
  if (typeof document !== 'undefined' && document.documentElement?.getAttribute('lang')?.startsWith('en')) {
    return 'EGP';
  }
  return 'ج.م';
}

export function money(value: unknown, currency = defaultCurrencyLabel()): string {
  const numberValue = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 0;
  if (!Number.isFinite(numberValue)) return `0 ${currency}`;
  return `${moneyFormatter.format(numberValue)} ${currency}`;
}

export function numberText(value: unknown): string {
  const numberValue = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 0;
  if (!Number.isFinite(numberValue)) return '0';
  // maxFractionDigits without minimum strips trailing zeros (44.0000 → 44).
  return numberFormatter.format(numberValue);
}

export function dateText(value?: string | null): string {
  if (!value) return '—';
  const trimmed = value.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const localDate = new Date(
      Number(dateOnlyMatch[1]),
      Number(dateOnlyMatch[2]) - 1,
      Number(dateOnlyMatch[3]),
    );
    return dateOnlyFormatter.format(localDate);
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return String(value);
  return dateTimeFormatter.format(date);
}

export function asText(value: unknown, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value);
}

export function initials(name?: string | null): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'م';
  return parts.slice(0, 2).map((part) => part[0]).join('');
}

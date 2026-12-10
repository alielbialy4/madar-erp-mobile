import i18n from '@/i18n';

function defaultCurrencyLabel(): string {
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  return lang.startsWith('ar') ? 'ج.م' : 'EGP';
}

export function money(value: unknown, currency?: string): string {
  const resolvedCurrency = currency ?? defaultCurrencyLabel();
  const numberValue = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 0;
  if (!Number.isFinite(numberValue)) return `0 ${resolvedCurrency}`;
  return `${numberValue.toLocaleString('ar-EG-u-nu-latn', { maximumFractionDigits: 2 })} ${resolvedCurrency}`;
}

export function numberText(value: unknown): string {
  const numberValue = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 0;
  if (!Number.isFinite(numberValue)) return '0';
  // maxFractionDigits without minimum strips trailing zeros (44.0000 → 44).
  return numberValue.toLocaleString('ar-EG-u-nu-latn', { maximumFractionDigits: 4 });
}

export function dateText(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('ar-EG-u-nu-latn', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function asText(value: unknown, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      const joined = value.map((v) => asText(v, '')).filter(Boolean).join('، ');
      return joined || fallback;
    }
    const obj = value as Record<string, unknown>;
    for (const k of ['label', 'name', 'title', 'hour', 'reference_no', 'invoice_number', 'code', 'value', 'id']) {
      const v = obj[k];
      if (v !== null && v !== undefined && v !== '' && typeof v !== 'object') return String(v);
    }
    return fallback;
  }
  return String(value);
}

export function initials(name?: string | null): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'م';
  return parts.slice(0, 2).map((part) => part[0]).join('');
}

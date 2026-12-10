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

function activeDateLocale(): string {
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  if (lang.startsWith('fr')) return 'fr-FR';
  if (lang.startsWith('en')) return 'en-US';
  return 'ar-EG-u-nu-latn';
}

const PURE_YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Laravel `date` casts serialize local midnight as UTC ISO (e.g. T00Z, or Egypt/Riyadh T21/T22/T23:00:00.000000Z). */
const DATE_CAST_UTC_RE = /^(\d{4}-\d{2}-\d{2})[T ](00|21|22|23):00:00(?:\.\d+)?Z?$/i;

export function apiDateToYmd(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  const plain = PURE_YMD_RE.exec(trimmed);
  if (plain) return plain[0];
  const cast = DATE_CAST_UTC_RE.exec(trimmed);
  if (cast) {
    const hour = Number(cast[2]);
    if (hour === 0) return cast[1];
    const utc = new Date(trimmed.endsWith('Z') || trimmed.endsWith('z') ? trimmed : `${trimmed.replace(' ', 'T')}Z`);
    if (!Number.isNaN(utc.getTime())) {
      const offsetHours = 24 - hour;
      const local = new Date(utc.getTime() + offsetHours * 3_600_000);
      return local.toISOString().slice(0, 10);
    }
  }
  return null;
}

export function dateText(value?: string | null): string {
  if (!value) return '—';
  const trimmed = String(value).trim();
  const locale = activeDateLocale();
  const ymd = apiDateToYmd(trimmed);
  if (ymd) {
    const [year, month, day] = ymd.split('-').map(Number);
    const localDate = new Date(year, month - 1, day);
    if (!Number.isNaN(localDate.getTime())) {
      return localDate.toLocaleDateString(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(locale, {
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

import i18n from '@/i18n';
import { env } from '@/config/env';

const DEFAULT_APP_TIMEZONE = env.timezone || 'Africa/Cairo';
let runtimeAppTimezone: string = DEFAULT_APP_TIMEZONE;

export function setAppTimezone(tz?: string | null): void {
  if (!tz) return;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    runtimeAppTimezone = tz;
  } catch {
    // Ignore invalid IANA timezone identifiers
  }
}

export function getAppTimezone(): string {
  return runtimeAppTimezone;
}

export function normalizeCurrencyLabel(currency?: string | null): string {
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const isAr = lang.startsWith('ar');
  const trimmed = currency?.trim();
  if (!trimmed) return isAr ? 'ج.م' : 'EGP';
  if (trimmed === 'ج.م' || trimmed.toUpperCase() === 'EGP') {
    return isAr ? 'ج.م' : 'EGP';
  }
  if (trimmed === 'ر.س' || trimmed.toUpperCase() === 'SAR') {
    return isAr ? 'ر.س' : 'SAR';
  }
  return trimmed;
}

export function moneyNumberText(value: unknown): string {
  const numberValue = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 0;
  if (!Number.isFinite(numberValue)) return '0';
  const hasFraction = Math.abs(Math.round(numberValue * 100) % 100) > 0;
  return numberValue.toLocaleString('ar-EG-u-nu-latn', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

export function money(value: unknown, currency?: string): string {
  const resolvedCurrency = normalizeCurrencyLabel(currency);
  return `${moneyNumberText(value)} ${resolvedCurrency}`;
}

export function numberText(value: unknown): string {
  const numberValue = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 0;
  if (!Number.isFinite(numberValue)) return '0';
  // Clean 4-decimal IEEE-754 / DB drift (e.g. 333.9999 → 334, 106.7999 → 106.8) while preserving 3-decimal weights (0.125).
  const cleaned = Math.round(numberValue * 1000) / 1000;
  const normalized = Object.is(cleaned, -0) ? 0 : cleaned;
  return normalized.toLocaleString('ar-EG-u-nu-latn', { maximumFractionDigits: 3 });
}

function activeDateLocale(): string {
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  if (lang.startsWith('fr')) return 'fr-FR';
  if (lang.startsWith('en')) return 'en-US';
  return 'ar-EG-u-nu-latn';
}

const PURE_YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
/**
 * Calendar dates serialized at local midnight with an explicit timezone offset
 * (e.g. PHP `Carbon::toIso8601String()` -> `"2026-12-01T00:00:00+03:00"`).
 * The leading `YYYY-MM-DD` is already the authoritative local calendar date.
 */
const LOCAL_MIDNIGHT_OFFSET_RE = /^(\d{4}-\d{2}-\d{2})[T ]00:00:00(?:\.\d+)?[+-]\d{2}:?\d{2}$/;
/**
 * Laravel `date` casts serialize local midnight as UTC ISO (e.g. T00Z/+00:00, or Egypt/Riyadh T21/T22/T23:00:00Z).
 * Used ONLY by `apiDateToYmd` / `calendarDateText` for known calendar-date columns so real transaction timestamps
 * at 00:00 / 21:00 / 22:00 / 23:00 never lose their time component in `dateText`.
 */
const DATE_CAST_UTC_RE = /^(\d{4}-\d{2}-\d{2})[T ](00|21|22|23):00:00(?:\.\d+)?(?:Z|[+-]00:?00)?$/i;
/** Timezone-free wall-clock datetime strings returned by some endpoints (e.g. `2026-12-10 14:35:00`). */
const WALL_CLOCK_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/;

export function apiDateToYmd(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  const plain = PURE_YMD_RE.exec(trimmed);
  if (plain) return plain[0];
  const localMidnight = LOCAL_MIDNIGHT_OFFSET_RE.exec(trimmed);
  if (localMidnight) return localMidnight[1];
  const cast = DATE_CAST_UTC_RE.exec(trimmed);
  if (cast) {
    const hour = Number(cast[2]);
    if (hour === 0) return cast[1];
    const normalizedIso = /[+-]00:?00$/i.test(trimmed)
      ? trimmed.replace(/[+-]00:?00$/i, 'Z')
      : trimmed.endsWith('Z') || trimmed.endsWith('z')
        ? trimmed
        : `${trimmed.replace(' ', 'T')}Z`;
    const utc = new Date(normalizedIso);
    if (!Number.isNaN(utc.getTime())) {
      const offsetHours = 24 - hour;
      const local = new Date(utc.getTime() + offsetHours * 3_600_000);
      return local.toISOString().slice(0, 10);
    }
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: getAppTimezone(),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(parsed);
  }
  return null;
}

/**
 * Formats a pure business calendar date (`expense_date`, `purchase_date`, `due_date`, `start_date`,
 * `end_date`, `expires_at`, `hire_date`, etc.) as a calendar date WITHOUT a time of day, restoring
 * Laravel UTC-shifted `date` casts (`2026-12-09T21:00:00.000000Z` -> `10 Dec 2026`).
 */
export function calendarDateText(value?: string | null): string {
  if (!value) return '—';
  const ymd = apiDateToYmd(value);
  if (!ymd) return String(value);
  const [year, month, day] = ymd.split('-').map(Number);
  const noonUtc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (Number.isNaN(noonUtc.getTime())) return String(value);
  return new Intl.DateTimeFormat(activeDateLocale(), {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(noonUtc);
}

/**
 * Formats transaction timestamps (`created_at`, `opened_at`, `closed_at`, `occurred_at`, `paid_at`,
 * `sale_date`, `settled_at`, etc.) WITH date and `hour:minute` preserved in the active app timezone.
 * Only bare `YYYY-MM-DD` strings (which carry no time component at all) omit the time portion.
 */
export function dateText(value?: string | null): string {
  if (!value) return '—';
  const trimmed = String(value).trim();
  const locale = activeDateLocale();

  if (PURE_YMD_RE.test(trimmed)) {
    return calendarDateText(trimmed);
  }

  const wallMatch = WALL_CLOCK_DATETIME_RE.exec(trimmed);
  if (wallMatch) {
    const [, y, m, d, hh, mm, ss] = wallMatch;
    const wallUtc = new Date(
      Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss ?? 0)),
    );
    if (!Number.isNaN(wallUtc.getTime())) {
      return new Intl.DateTimeFormat(locale, {
        timeZone: 'UTC',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(wallUtc);
    }
  }

  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(locale, {
    timeZone: getAppTimezone(),
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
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

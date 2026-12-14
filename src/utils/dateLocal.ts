import { env } from '@/config/env';
import { getAppTimezone } from './format';

/**
 * Location-agnostic Plain Calendar Date utilities (YYYY-MM-DD).
 * Never round-trips calendar dates through UTC instants (eliminates timezone off-by-one drift).
 */

export type PlainYmd = {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
};

export type DateRangePresetId =
  | 'today'
  | 'yesterday'
  | 'last7Days'
  | 'last30Days'
  | 'thisWeek'
  | 'thisMonth'
  | 'lastMonth';

export type DateRangePreset = {
  id: DateRangePresetId;
  label: string;
  from: string;
  to: string;
};

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function formatPlainYmd({ year, month, day }: PlainYmd): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dateToLocalDateString(date: Date): string {
  return formatPlainYmd({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  });
}

export function todayLocalDateString(): string {
  const tz = getAppTimezone() || env.timezone || 'Africa/Cairo';
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted;
  } catch {
    // Fallback to device local wall-clock
  }
  return dateToLocalDateString(new Date());
}

export function dateDaysAgoLocal(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return dateToLocalDateString(d);
}

export function dateDaysFromNowLocal(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return dateToLocalDateString(d);
}

const LOCAL_MIDNIGHT_OFFSET_RE = /^(\d{4}-\d{2}-\d{2})[T ]00:00:00(?:\.\d+)?[+-]\d{2}:?\d{2}$/;
const DATE_CAST_UTC_RE = /^(\d{4}-\d{2}-\d{2})[T ](00|21|22|23):00:00(?:\.\d+)?(?:Z|[+-]00:?00)?$/i;

/**
 * Normalizes any API/input date string ("2026-12-10", "2026-12-01T00:00:00+03:00",
 * "2026-12-09T21:00:00.000000Z" Laravel date-cast, "2026-12-10T00:00:00.000000Z")
 * into a strict valid YYYY-MM-DD calendar string, or "" when empty/invalid.
 */
export function normalizeYmd(value?: string | null): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  const localMidnight = LOCAL_MIDNIGHT_OFFSET_RE.exec(trimmed);
  if (localMidnight) return localMidnight[1];
  const castMatch = DATE_CAST_UTC_RE.exec(trimmed);
  if (castMatch) {
    const hour = Number(castMatch[2]);
    if (hour === 0) return castMatch[1];
    if (hour > 0) {
      const normalizedIso = /[+-]00:?00$/i.test(trimmed)
        ? trimmed.replace(/[+-]00:?00$/i, 'Z')
        : trimmed.endsWith('Z') || trimmed.endsWith('z')
          ? trimmed
          : `${trimmed.replace(' ', 'T')}Z`;
      const utc = new Date(normalizedIso);
      if (!Number.isNaN(utc.getTime())) {
        const restored = new Date(utc.getTime() + (24 - hour) * 3_600_000);
        return restored.toISOString().slice(0, 10);
      }
    }
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return '';
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) return '';
  return formatPlainYmd({ year, month, day });
}

export function parsePlainYmd(value?: string | null): PlainYmd | null {
  const norm = normalizeYmd(value);
  if (!norm) return null;
  const [y, m, d] = norm.split('-').map(Number);
  return { year: y, month: m, day: d };
}

/** Parse YYYY-MM-DD (or ISO timestamp prefix) to local midnight Date. Empty/invalid → today. */
export function parseIsoDateLocal(value?: string | null): Date {
  const parsed = parsePlainYmd(value);
  if (parsed) return new Date(parsed.year, parsed.month - 1, parsed.day);
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function addMonthsPlain(year: number, month: number, delta: number): { year: number; month: number } {
  const total = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

export function normalizeDateRange(from?: string | null, to?: string | null): { from: string; to: string } {
  const f = normalizeYmd(from);
  const t = normalizeYmd(to);
  if (f && t && f > t) return { from: t, to: f };
  return { from: f, to: t };
}

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_FR = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

const MONTHS_SHORT_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTHS_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_SHORT_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const WEEKDAYS_AR = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const WEEKDAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAYS_FR = ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'];

export function getMonthName(month: number, lang = 'ar', short = false): string {
  const idx = Math.max(0, Math.min(11, month - 1));
  const code = lang.slice(0, 2).toLowerCase();
  if (code === 'en') return short ? MONTHS_SHORT_EN[idx] : MONTHS_EN[idx];
  if (code === 'fr') return short ? MONTHS_SHORT_FR[idx] : MONTHS_FR[idx];
  return short ? MONTHS_SHORT_AR[idx] : MONTHS_AR[idx];
}

export function getWeekdayLabels(lang = 'ar'): string[] {
  const code = lang.slice(0, 2).toLowerCase();
  if (code === 'en') return WEEKDAYS_EN;
  if (code === 'fr') return WEEKDAYS_FR;
  return WEEKDAYS_AR;
}

export function formatCalendarDateLabel(value?: string | null, lang = 'ar'): string {
  const p = parsePlainYmd(value);
  if (!p) return '';
  return `${p.day} ${getMonthName(p.month, lang, true)} ${p.year}`;
}

export function getDateRangePresets(lang = 'ar'): DateRangePreset[] {
  const code = lang.slice(0, 2).toLowerCase();
  const now = new Date();
  const today = dateToLocalDateString(now);

  const yestDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterday = dateToLocalDateString(yestDate);

  const d7 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const last7 = dateToLocalDateString(d7);

  const d30 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
  const last30 = dateToLocalDateString(d30);

  // Saturday start (6) for MENA restaurant week, matching businessWeek
  const dow = now.getDay();
  const diffToSat = (dow + 1) % 7;
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToSat);
  const thisWeekFrom = dateToLocalDateString(weekStart);

  const thisMonthFrom = formatPlainYmd({ year: now.getFullYear(), month: now.getMonth() + 1, day: 1 });

  const prevM = addMonthsPlain(now.getFullYear(), now.getMonth() + 1, -1);
  const lastMonthFrom = formatPlainYmd({ year: prevM.year, month: prevM.month, day: 1 });
  const lastMonthTo = formatPlainYmd({
    year: prevM.year,
    month: prevM.month,
    day: daysInMonth(prevM.year, prevM.month),
  });

  const labels =
    code === 'en'
      ? {
          today: 'Today',
          yesterday: 'Yesterday',
          last7Days: 'Last 7 days',
          last30Days: 'Last 30 days',
          thisWeek: 'This week',
          thisMonth: 'This month',
          lastMonth: 'Last month',
        }
      : code === 'fr'
        ? {
            today: 'Aujourd’hui',
            yesterday: 'Hier',
            last7Days: '7 derniers jours',
            last30Days: '30 derniers jours',
            thisWeek: 'Cette semaine',
            thisMonth: 'Ce mois-ci',
            lastMonth: 'Le mois dernier',
          }
        : {
            today: 'اليوم',
            yesterday: 'أمس',
            last7Days: 'آخر 7 أيام',
            last30Days: 'آخر 30 يومًا',
            thisWeek: 'هذا الأسبوع',
            thisMonth: 'هذا الشهر',
            lastMonth: 'الشهر الماضي',
          };

  return [
    { id: 'today', label: labels.today, from: today, to: today },
    { id: 'yesterday', label: labels.yesterday, from: yesterday, to: yesterday },
    { id: 'last7Days', label: labels.last7Days, from: last7, to: today },
    { id: 'last30Days', label: labels.last30Days, from: last30, to: today },
    { id: 'thisWeek', label: labels.thisWeek, from: thisWeekFrom, to: today },
    { id: 'thisMonth', label: labels.thisMonth, from: thisMonthFrom, to: today },
    { id: 'lastMonth', label: labels.lastMonth, from: lastMonthFrom, to: lastMonthTo },
  ];
}

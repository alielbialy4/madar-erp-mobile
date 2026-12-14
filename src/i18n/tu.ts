import { i18n } from '@/i18n';
import ar from '@/i18n/locales/ar.json';
import en from '@/i18n/locales/en.json';

const enCatalog = en as Record<string, string>;

let arabicToKey: Map<string, string> | null = null;

function hasArabic(value: string): boolean {
  return /[\u0600-\u06FF]/.test(value);
}

function normalizeArabicLabel(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670]/g, '') // tashkeel
    .replace(/[إأآا]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\s\.…؟!,:;]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Higher is better — prefer real web keys with proper EN over mobile.scan / Arabic keys. */
function scoreKey(key: string): number {
  let score = 0;
  if (/^(nav|auth|header|dashboard|settings|common|labels|ui)\./.test(key)) score += 120;
  if (/^[A-Za-z]/.test(key) && !key.startsWith('mobile.')) score += 60;
  if (key.startsWith('mobile.scan.')) score -= 90;
  if (key.startsWith('mobile.')) score -= 20;
  if (hasArabic(key)) score -= 140;
  const enValue = enCatalog[key];
  if (typeof enValue === 'string' && enValue.trim()) {
    score += hasArabic(enValue) ? -70 : 50;
  }
  score -= Math.min(key.length, 80) * 0.02;
  return score;
}

function buildArabicIndex(): Map<string, string> {
  const map = new Map<string, string>();
  const candidates = new Map<string, string[]>();

  const add = (lookup: string, key: string) => {
    if (!lookup) return;
    const list = candidates.get(lookup) ?? [];
    list.push(key);
    candidates.set(lookup, list);
  };

  for (const [key, value] of Object.entries(ar as Record<string, string>)) {
    if (typeof value !== 'string' || !value.trim()) continue;
    if (!hasArabic(value)) continue;
    add(value.trim(), key);
    add(normalizeArabicLabel(value), key);
  }

  for (const [value, keys] of candidates) {
    const ranked = [...keys].sort((a, b) => scoreKey(b) - scoreKey(a));
    map.set(value, ranked[0]!);
  }
  return map;
}

function activeLang(): string {
  return (i18n.language || 'ar').split('-')[0] || 'ar';
}

function translatedValue(key: string): string {
  const out = i18n.t(key, { defaultValue: '' });
  return typeof out === 'string' ? out : String(out ?? '');
}

/** True when this key yields a usable string for the active language. */
function keyWorksForLang(key: string): boolean {
  const lang = activeLang();
  const value = translatedValue(key);
  if (!value || value === key) return false;
  if (lang !== 'ar' && hasArabic(value)) return false;
  return true;
}

function resolveKey(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  if (!arabicToKey) arabicToKey = buildArabicIndex();

  const fromIndex =
    arabicToKey.get(text) ?? arabicToKey.get(normalizeArabicLabel(text)) ?? null;

  // Arabic-as-key entries often still hold Arabic in EN/FR — don't prefer them blindly.
  if (i18n.exists(text) && keyWorksForLang(text)) {
    return text;
  }

  if (fromIndex && keyWorksForLang(fromIndex)) {
    return fromIndex;
  }

  if (fromIndex) return fromIndex;
  if (i18n.exists(text)) return text;
  return null;
}

/**
 * Translate a UI string like the web: prefer i18n keys; also resolve
 * hardcoded Arabic that already exists in the shared locale dictionary,
 * including common affixes ("+ ...", "... (N)", "N ...", "... · ...").
 */
function translateAtom(input: string, options?: Record<string, unknown>): string {
  const key = resolveKey(input);
  if (!key) return input;
  const leadingWs = input.match(/^\s+/)?.[0] ?? '';
  const trailingWs = input.match(/\s+$/)?.[0] ?? '';
  const wrap = (val: string) => `${leadingWs}${val.trim()}${trailingWs}`;

  const out = i18n.t(key, options);
  if (typeof out !== 'string') return wrap(String(out ?? input));
  // Last resort: if EN/FR still Arabic, keep looking via normalized reverse index only once.
  if (activeLang() !== 'ar' && hasArabic(out) && hasArabic(input)) {
    if (!arabicToKey) arabicToKey = buildArabicIndex();
    const alt = arabicToKey.get(normalizeArabicLabel(input));
    if (alt && alt !== key && keyWorksForLang(alt)) {
      const altOut = i18n.t(alt, options);
      if (typeof altOut === 'string' && !hasArabic(altOut)) return wrap(altOut);
    }
  }
  return wrap(out);
}

function translateSingleSegment(segment: string, options?: Record<string, unknown>): string {
  const direct = translateAtom(segment, options);
  if (activeLang() === 'ar' || !hasArabic(direct)) return direct;

  const trimmed = segment.trim();
  if (!trimmed) return segment;

  // "+ قاعة جديدة" -> "+ New hall"
  const plusMatch = trimmed.match(/^\+\s+(.+)$/);
  if (plusMatch) {
    const inner = translateSingleSegment(plusMatch[1]!, options);
    if (inner !== plusMatch[1]) return `+ ${inner}`;
  }

  // "الطاولة *" -> "Table *"
  const starMatch = trimmed.match(/^(.+?)\s*\*$/);
  if (starMatch) {
    const inner = translateSingleSegment(starMatch[1]!, options);
    if (inner !== starMatch[1]) return `${inner} *`;
  }

  // "الكل (0)" or "تصفية متقدمة (2)" -> "All (0)"
  const parenCount = trimmed.match(/^(.+?)\s*\((\d+)\)$/);
  if (parenCount) {
    const inner = translateSingleSegment(parenCount[1]!, options);
    if (inner !== parenCount[1]) return `${inner} (${parenCount[2]})`;
  }

  // "7 فواتير ظاهرة" or "21 منتج في القائمة" -> "7 visible invoices"
  const leadCount = trimmed.match(/^([\d.,]+)\s+(.+)$/);
  if (leadCount) {
    const inner = translateSingleSegment(leadCount[2]!, options);
    if (inner !== leadCount[2]) return `${leadCount[1]} ${inner}`;
  }

  // "الأدوار: مدير" -> "Roles: Manager"
  const colonMatch = trimmed.match(/^([^:：]+)[:：]\s*(.+)$/);
  if (colonMatch) {
    const lhs = translateAtom(colonMatch[1]!.trim(), options);
    const rhs = translateSingleSegment(colonMatch[2]!.trim(), options);
    if (lhs !== colonMatch[1]!.trim() || rhs !== colonMatch[2]!.trim()) {
      return `${lhs}: ${rhs}`;
    }
  }

  return direct;
}

export function tu(input: string, options?: Record<string, unknown>): string {
  if (!input) return input;
  const direct = translateSingleSegment(input, options);
  if (activeLang() === 'ar' || !hasArabic(direct)) return direct;

  if (input.includes(' · ')) {
    const parts = input.split(' · ').map((part) => translateSingleSegment(part, options));
    if (parts.some((p, i) => p !== input.split(' · ')[i])) {
      return parts.join(' · ');
    }
  }

  if (input.includes(' • ')) {
    const parts = input.split(' • ').map((part) => translateSingleSegment(part, options));
    if (parts.some((p, i) => p !== input.split(' • ')[i])) {
      return parts.join(' • ');
    }
  }

  return direct;
}

/** Drop cached reverse index after locale packs hot-reload in dev. */
export function resetTuCache(): void {
  arabicToKey = null;
}

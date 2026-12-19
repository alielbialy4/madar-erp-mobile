import i18n from '@/i18n';

let arabicToKey: Map<string, string> | null = null;
let arCatalogCache: Record<string, string> | null = null;
let enCatalogCache: Record<string, string> | null = null;

function getArCatalog(): Record<string, string> {
  if (!arCatalogCache) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    arCatalogCache = require('@/i18n/locales/ar.json') as Record<string, string>;
  }
  return arCatalogCache;
}

function getEnCatalog(): Record<string, string> {
  if (!enCatalogCache) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    enCatalogCache = require('@/i18n/locales/en.json') as Record<string, string>;
  }
  return enCatalogCache;
}

function hasArabic(value: string): boolean {
  return /[\u0600-\u06FF]/.test(value);
}

/** True for strings that look like dotted/underscored i18n keys (e.g. `header.syncNow`). */
function looksLikeI18nKey(value: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)+$/.test(value);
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
function scoreKey(key: string, enCatalog: Record<string, string>): number {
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
  const arCatalog = getArCatalog();
  const enCatalog = getEnCatalog();

  const add = (lookup: string, key: string) => {
    if (!lookup) return;
    const list = candidates.get(lookup) ?? [];
    list.push(key);
    candidates.set(lookup, list);
  };

  for (const [key, value] of Object.entries(arCatalog)) {
    if (typeof value !== 'string' || !value.trim()) continue;
    if (!hasArabic(value)) continue;
    add(value.trim(), key);
    add(normalizeArabicLabel(value), key);
  }

  for (const [value, keys] of candidates) {
    const ranked = [...keys].sort((a, b) => scoreKey(b, enCatalog) - scoreKey(a, enCatalog));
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

function resolveKey(input: string, lang: string): string | null {
  const text = input.trim();
  if (!text) return null;

  // PERF-005: In Arabic mode, NEVER construct the 11,695-key reverse Arabic index.
  // Only direct i18n keys exist to translate in Arabic mode.
  if (lang === 'ar') {
    if (i18n.exists(text)) return text;
    return null;
  }

  // Non-Arabic modes: direct i18n keys first; only build reverse Arabic index
  // when the input actually contains Arabic characters to reverse-lookup.
  if (i18n.exists(text) && keyWorksForLang(text)) {
    return text;
  }

  if (!hasArabic(text)) {
    return i18n.exists(text) ? text : null;
  }

  if (!arabicToKey) arabicToKey = buildArabicIndex();

  const fromIndex =
    arabicToKey.get(text) ?? arabicToKey.get(normalizeArabicLabel(text)) ?? null;

  if (fromIndex && keyWorksForLang(fromIndex)) {
    return fromIndex;
  }

  if (fromIndex) return fromIndex;
  if (i18n.exists(text)) return text;
  return null;
}

/**
 * Translate a UI string like the web: prefer i18n keys; also resolve
 * hardcoded Arabic that already exists in the shared locale dictionary.
 */
export function tu(input: string, options?: Record<string, unknown>): string {
  if (!input) return input;
  const lang = activeLang();
  const hasOpts = Boolean(options && Object.keys(options).length > 0);

  // PERF-005: O(1) fast path for Arabic literals, numbers, codes (e.g. "56", "BR-MAIN"),
  // and punctuation — avoids regex/reverse-index stall completely in Arabic mode.
  if (lang === 'ar' && !hasOpts) {
    const trimmed = input.trim();
    if (!trimmed || hasArabic(trimmed) || !looksLikeI18nKey(trimmed)) {
      return input;
    }
  } else if (!hasOpts) {
    // Even in EN/FR, pure numbers/punctuation/symbols need zero dictionary lookup.
    if (!/[A-Za-z\u0600-\u06FF]/.test(input)) {
      return input;
    }
  }

  const lead = input.match(/^\s*/)?.[0] ?? '';
  const trail = input.match(/\s*$/)?.[0] ?? '';
  const key = resolveKey(input, lang);
  if (!key) return input;
  let out = i18n.t(key, options);
  if (typeof out !== 'string') return String(out ?? input);
  // Last resort: if EN/FR still Arabic, keep looking via normalized reverse index only once.
  if (lang !== 'ar' && hasArabic(out) && hasArabic(input)) {
    if (!arabicToKey) arabicToKey = buildArabicIndex();
    const alt = arabicToKey.get(normalizeArabicLabel(input));
    if (alt && alt !== key && keyWorksForLang(alt)) {
      const altOut = i18n.t(alt, options);
      if (typeof altOut === 'string' && !hasArabic(altOut)) out = altOut;
    }
  }
  return `${lead}${out}${trail}`;
}

/** Drop cached reverse index after locale packs hot-reload in dev. */
export function resetTuCache(): void {
  arabicToKey = null;
}

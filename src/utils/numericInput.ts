/**
 * Shared localized numeric input normalization & sanitization.
 *
 * Converts Arabic-Indic (٠-٩), Extended Arabic-Indic (۰-۹), and Arabic/European
 * decimal separators (٫ ,) into canonical ASCII digits/dot while preserving valid
 * intermediate typing states ("", "0.", ".5", "12.") without cursor jumping.
 */

const ARABIC_INDIC_ZERO = 0x0660;
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0;

export function normalizeNumericDigits(raw: string): string {
  if (!raw) return '';
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code >= ARABIC_INDIC_ZERO && code <= ARABIC_INDIC_ZERO + 9) {
      out += String(code - ARABIC_INDIC_ZERO);
    } else if (code >= EXTENDED_ARABIC_INDIC_ZERO && code <= EXTENDED_ARABIC_INDIC_ZERO + 9) {
      out += String(code - EXTENDED_ARABIC_INDIC_ZERO);
    } else if (raw[i] === '\u066B' || raw[i] === ',') {
      out += '.';
    } else if (raw[i] === '\u066C') {
      // Arabic thousands separator — ignore during input
    } else {
      out += raw[i];
    }
  }
  return out;
}

export type SanitizeNumericOptions = {
  allowDecimal?: boolean;
  allowNegative?: boolean;
  maxDecimals?: number;
};

/**
 * Sanitizes raw text for controlled numeric inputs while keeping intermediate typing intact.
 * Examples:
 *  - "٠٫٥" -> "0.5"
 *  - "0." -> "0."
 *  - ".5" -> ".5"
 *  - "12.3.4" -> "12.34"
 *  - "" -> ""
 */
export function sanitizeNumericText(raw: string, options: SanitizeNumericOptions = {}): string {
  const { allowDecimal = true, allowNegative = false, maxDecimals } = options;
  const normalized = normalizeNumericDigits(raw);
  let result = '';
  let seenDot = false;
  let decimalsCount = 0;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch >= '0' && ch <= '9') {
      if (seenDot && maxDecimals !== undefined && decimalsCount >= maxDecimals) {
        continue;
      }
      result += ch;
      if (seenDot) decimalsCount += 1;
    } else if (ch === '.' && allowDecimal && !seenDot) {
      seenDot = true;
      result += '.';
    } else if (ch === '-' && allowNegative && result.length === 0) {
      result += '-';
    }
  }

  return result;
}

export function isIntermediateNumericText(sanitized: string): boolean {
  return sanitized === '' || sanitized === '.' || sanitized === '-' || sanitized === '-.' || sanitized.endsWith('.');
}

export function parseLocalizedNumber(raw: string): number | null {
  const sanitized = sanitizeNumericText(raw, { allowDecimal: true, allowNegative: true });
  if (!sanitized || sanitized === '.' || sanitized === '-' || sanitized === '-.') {
    return null;
  }
  const num = Number(sanitized);
  return Number.isFinite(num) ? num : null;
}

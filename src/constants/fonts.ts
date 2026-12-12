import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';

/**
 * MADAR Unified Typography System — 100% Tajawal across all UI prose, controls,
 * financial amounts, KPIs, and numeric metrics.
 */
export const fonts = {
  light: 'Tajawal_300Light',
  regular: 'Tajawal_400Regular',
  medium: 'Tajawal_500Medium',
  bold: 'Tajawal_700Bold',
  extraBold: 'Tajawal_800ExtraBold',
  black: 'Tajawal_900Black',
  numericRegular: 'Tajawal_400Regular',
  numericMedium: 'Tajawal_500Medium',
  numericSemiBold: 'Tajawal_700Bold',
  numericBold: 'Tajawal_700Bold',
} as const;

export type FontWeightKey = keyof typeof fonts;

const NAMED_WEIGHTS: Record<string, number> = {
  light: 300,
  normal: 400,
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
  black: 900,
};

const TAJAWAL_FAMILIES = new Set<string>([
  fonts.light,
  fonts.regular,
  fonts.medium,
  fonts.bold,
  fonts.extraBold,
  fonts.black,
]);

function parseWeight(fontWeight?: string | number): number | undefined {
  if (fontWeight == null) return undefined;
  if (typeof fontWeight === 'number') return fontWeight;
  const named = NAMED_WEIGHTS[fontWeight.toLowerCase()];
  if (named != null) return named;
  const parsed = parseInt(fontWeight, 10);
  return Number.isNaN(parsed) ? undefined : parsed;
}

export function fontFamilyForWeight(fontWeight?: string | number, numeric = false): string {
  const w = parseWeight(fontWeight);
  if (w == null) return numeric ? fonts.bold : fonts.medium;
  if (w >= 900) return fonts.black;
  if (w >= 800) return fonts.extraBold;
  if (w >= 700) return fonts.bold;
  if (numeric && w >= 600) return fonts.bold;
  if (w >= 500) return fonts.medium;
  if (w <= 300) return fonts.light;
  return fonts.regular;
}

export function appFont(weight: FontWeightKey = 'medium') {
  return { fontFamily: fonts[weight] };
}

function resolveFontFamily(flat: TextStyle | undefined, fallback: string): string {
  if (!flat) return fallback;
  const { fontWeight, fontFamily } = flat;
  if (typeof fontFamily === 'string' && TAJAWAL_FAMILIES.has(fontFamily) && fontWeight == null) {
    return fontFamily;
  }
  if (fontWeight != null) {
    // If caller already specified an explicit heavier Tajawal family (e.g. extraBold) with a matching weight, keep it
    const byWeight = fontFamilyForWeight(fontWeight, false);
    if (typeof fontFamily === 'string' && TAJAWAL_FAMILIES.has(fontFamily)) {
      return fontFamily === fonts.extraBold || fontFamily === fonts.black ? fontFamily : byWeight;
    }
    return byWeight;
  }
  if (typeof fontFamily === 'string' && TAJAWAL_FAMILIES.has(fontFamily)) {
    return fontFamily;
  }
  return fallback;
}

export function resolveTajawalStyle(style?: StyleProp<TextStyle>, fallback: string = fonts.regular): TextStyle {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  if (!flat) return { fontFamily: fallback };

  const { fontWeight: _fw, fontFamily: _ff, ...rest } = flat;
  return {
    ...rest,
    fontFamily: resolveFontFamily(flat, fallback),
  };
}

export function resolveTajawalFontOnly(style?: StyleProp<TextStyle>, fallback: string = fonts.regular): TextStyle {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  if (!flat) return { fontFamily: fallback };

  const { fontWeight: _fw, fontFamily: _ff, textAlign: _ta, writingDirection: _wd, ...rest } = flat;
  return {
    ...rest,
    fontFamily: resolveFontFamily(flat, fallback),
  };
}

import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';

/**
 * MADAR SIGNATURE Typography Pairing:
 * - Arabic & UI Prose: Tajawal (matches MADAR Web brand identity)
 * - Financial Amounts & Tabular Metrics: Inter (true OpenType `tnum` tabular figures)
 */
export const fonts = {
  regular: 'Tajawal_400Regular',
  medium: 'Tajawal_500Medium',
  bold: 'Tajawal_700Bold',
  extraBold: 'Tajawal_800ExtraBold',
  black: 'Tajawal_900Black',
  numericRegular: 'Inter_400Regular',
  numericMedium: 'Inter_500Medium',
  numericSemiBold: 'Inter_600SemiBold',
  numericBold: 'Inter_700Bold',
} as const;

export type FontWeightKey = keyof typeof fonts;

const NAMED_WEIGHTS: Record<string, number> = {
  normal: 400,
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
  black: 900,
};

const INTER_FAMILIES = new Set<string>([
  fonts.numericRegular,
  fonts.numericMedium,
  fonts.numericSemiBold,
  fonts.numericBold,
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
  if (numeric) {
    if (w == null) return fonts.numericSemiBold;
    if (w >= 700) return fonts.numericBold;
    if (w >= 600) return fonts.numericSemiBold;
    if (w >= 500) return fonts.numericMedium;
    return fonts.numericRegular;
  }
  if (w == null) return fonts.medium;
  if (w >= 900) return fonts.black;
  if (w >= 800) return fonts.extraBold;
  if (w >= 700) return fonts.bold;
  if (w >= 500) return fonts.medium;
  return fonts.regular;
}

export function appFont(weight: FontWeightKey = 'medium') {
  return { fontFamily: fonts[weight] };
}

function resolveFontFamily(flat: TextStyle | undefined, fallback: string): string {
  if (!flat) return fallback;
  const { fontWeight, fontFamily } = flat;
  const isInterRequested =
    (typeof fontFamily === 'string' && INTER_FAMILIES.has(fontFamily)) || INTER_FAMILIES.has(fallback);
  if (isInterRequested) {
    return fontWeight != null ? fontFamilyForWeight(fontWeight, true) : (fontFamily ?? fallback);
  }
  if (fontWeight != null) return fontFamilyForWeight(fontWeight, false);
  return fontFamily ?? fallback;
}

export function resolveTajawalStyle(style?: StyleProp<TextStyle>, fallback: string = fonts.regular): TextStyle {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  if (!flat) return { fontFamily: fallback };

  const { fontWeight, fontFamily, ...rest } = flat;
  return {
    ...rest,
    fontFamily: resolveFontFamily(flat, fallback),
  };
}

export function resolveTajawalFontOnly(style?: StyleProp<TextStyle>, fallback: string = fonts.regular): TextStyle {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  if (!flat) return { fontFamily: fallback };

  const { fontWeight, fontFamily, textAlign: _ta, writingDirection: _wd, ...rest } = flat;
  return {
    ...rest,
    fontFamily: resolveFontFamily(flat, fallback),
  };
}

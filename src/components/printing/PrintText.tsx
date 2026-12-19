import { designColors } from '@/constants/colors';
import { fonts } from '@/constants/fonts';
import React from 'react';
import { StyleSheet, Text as RNText, TextProps, TextStyle } from 'react-native';
import { appWritingDirection, textAlignStart, textLtr } from '@/constants/layout';

type PrintTextProps = TextProps & {
  numeric?: boolean;
};

function resolveThermalTajawalFont(weight?: TextStyle['fontWeight'], explicitFamily?: string): string {
  if (explicitFamily && explicitFamily.startsWith('Tajawal_')) return explicitFamily;
  const w = weight == null ? '500' : String(weight);
  if (w === '900') return fonts.black;
  if (w === '800') return fonts.extraBold;
  if (w === '700' || w === '600' || w === 'bold') return fonts.bold;
  // Minimum 500 Medium on 203dpi thermal printheads so Arabic strokes never drop out during mono thresholding.
  return fonts.medium;
}

/** Thermal print text — offline bundled Tajawal, pure black ink, no system-font fallback. */
export function PrintText({ style, numeric, ...props }: PrintTextProps) {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const fontFamily = resolveThermalTajawalFont(flat?.fontWeight, flat?.fontFamily);
  const { fontWeight: _discardWeight, fontFamily: _discardFamily, ...restFlat } = flat ?? {};

  const trailingStyle: TextStyle | undefined = (() => {
    if (numeric) return flat?.textAlign == null ? textLtr : undefined;
    if (flat?.textAlign === 'center') return undefined;
    if (flat?.textAlign === 'left' || flat?.textAlign === 'right') return undefined;
    return textAlignStart;
  })();

  return (
    <RNText
      {...props}
      style={[
        {
          color: designColors.black,
          includeFontPadding: false,
        },
        restFlat,
        {
          color: designColors.black,
          fontFamily,
          writingDirection: flat?.writingDirection ?? (numeric ? 'ltr' : appWritingDirection),
          ...(numeric ? { fontVariant: ['tabular-nums' as const] } : null),
        },
        trailingStyle,
      ]}
    />
  );
}

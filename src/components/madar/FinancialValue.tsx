import React from 'react';
import { StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { normalizeCurrencyLabel } from '@/utils/format';
import { textLtr, flexRow } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { textStyle } from '@/constants/textStyles';
import { spacing } from '@/constants/spacing';

export type FinancialValueLevel = 'hero' | 'large' | 'value' | 'inline' | 'mini';

export type FinancialValueProps = {
  amount: string | number | null | undefined;
  currency?: string;
  level?: FinancialValueLevel;
  tone?: 'default' | 'positive' | 'negative' | 'muted' | 'accent';
  inverse?: boolean;
  align?: 'start' | 'end' | 'center';
  prefix?: string;
  showSign?: boolean;
  unavailableLabel?: string;
  style?: ViewStyle;
};

const LEVEL_PRESET: Record<FinancialValueLevel, 'heroMetric' | 'largeFinancial' | 'financialValue' | 'rowPrimary' | 'metadata'> = {
  hero: 'heroMetric',
  large: 'largeFinancial',
  value: 'financialValue',
  inline: 'rowPrimary',
  mini: 'metadata',
};

export function FinancialValue({
  amount,
  currency,
  level = 'value',
  tone = 'default',
  inverse = false,
  align = 'end',
  prefix,
  showSign = false,
  unavailableLabel = '—',
  style,
}: FinancialValueProps) {
  const c = useColors();
  const s = useSurface();
  const { width } = useWindowDimensions();

  const isUnavailable =
    amount == null ||
    (typeof amount === 'string' && amount.trim() === '') ||
    (typeof amount === 'number' && !Number.isFinite(amount));

  const parsed =
    !isUnavailable && typeof amount === 'number'
      ? amount
      : !isUnavailable && typeof amount === 'string' && /^-?\d+(?:\.\d+)?$/.test(amount.trim())
        ? Number(amount.trim())
        : NaN;

  const autoTone =
    tone !== 'default'
      ? tone
      : showSign && Number.isFinite(parsed)
        ? parsed > 0
          ? 'positive'
          : parsed < 0
            ? 'negative'
            : 'default'
        : 'default';

  const color = isUnavailable
    ? (inverse ? c.surfaceSignatureMuted : s.textMuted)
    : autoTone === 'positive'
      ? inverse ? c.onDarkSuccess : s.inflow
      : autoTone === 'negative'
        ? inverse ? c.onDarkDanger : s.outflow
        : autoTone === 'muted'
          ? (inverse ? c.surfaceSignatureMuted : s.textMuted)
          : autoTone === 'accent'
            ? (inverse ? c.surfaceNavyAccent : s.iconAccent)
            : inverse
              ? c.surfaceSignatureFg
              : s.text;

  const signPrefix =
    prefix !== undefined
      ? prefix
      : Number.isFinite(parsed) && parsed < 0
        ? '-'
        : showSign && Number.isFinite(parsed) && parsed > 0
          ? '+'
          : undefined;

  const numericForFormat = Number.isFinite(parsed) ? Math.abs(parsed) : parsed;
  const hasFraction = Number.isFinite(numericForFormat) && Math.abs(Math.round(numericForFormat * 100) % 100) > 0;
  const display = isUnavailable
    ? unavailableLabel
    : Number.isFinite(numericForFormat)
      ? numericForFormat.toLocaleString('en-US', {
          minimumFractionDigits: hasFraction ? 2 : 0,
          maximumFractionDigits: 2,
        })
      : String(amount);
  const signedDisplay =
    !isUnavailable && signPrefix ? `\u2066${signPrefix}${display}\u2069` : !isUnavailable ? `\u2066${display}\u2069` : display;

  const normalizedCurrency = !isUnavailable && currency ? normalizeCurrencyLabel(currency) : undefined;

  const currencySize =
    level === 'hero' ? typography.sectionTitle
      : level === 'large' ? typography.controlLabel
        : level === 'value' ? typography.metadata
          : typography.caption;

  const basePreset = textStyle(LEVEL_PRESET[level]);
  const compactValueStyle =
    level === 'hero' && (width < 375 || display.length >= 9)
      ? { fontSize: width < 350 ? 25 : 28, lineHeight: width < 350 ? 31 : 34 }
      : level === 'value' && display.length >= 9
        ? { fontSize: 17, lineHeight: 22 }
        : level === 'large' && display.length >= 10
          ? { fontSize: 21, lineHeight: 26 }
          : undefined;

  return (
    <View
      style={[
        styles.row,
        align === 'start' && styles.start,
        align === 'center' && styles.center,
        style,
      ]}
    >
      <View style={styles.valuePair}>
        <View style={styles.numberGroup}>
          <AppText
            numeric
            translate={false}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.68}
            style={[basePreset, compactValueStyle, textLtr, { color, flexShrink: 1 }]}
          >
            {signedDisplay}
          </AppText>
        </View>
        {normalizedCurrency ? (
          <AppText
            translate={false}
            style={{
              ...textLtr,
              color: inverse
                ? c.surfaceSignatureMuted
                : autoTone === 'muted'
                  ? s.textMuted
                  : s.textSecondary,
              fontSize: currencySize,
              fontFamily: fonts.bold,
              flexShrink: 0,
            }}
          >
            {normalizedCurrency}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    ...flexRow,
    alignItems: 'baseline',
    justifyContent: 'flex-end',
    flexShrink: 1,
  },
  valuePair: {
    flexDirection: 'row',
    writingDirection: 'ltr',
    alignItems: 'baseline',
    gap: spacing.xs + 2,
    flexShrink: 1,
    minWidth: 0,
  },
  numberGroup: {
    ...flexRow,
    alignItems: 'baseline',
    gap: 2,
    flexShrink: 1,
    minWidth: 0,
  },
  start: { justifyContent: 'flex-start' },
  center: { justifyContent: 'center' },
});

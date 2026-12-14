import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { FinancialValue } from './FinancialValue';
import { useColors } from '@/hooks/useColors';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { textStyle } from '@/constants/textStyles';

export type MetricBlockLevel = 'A' | 'B' | 'C' | 'D';

export type MetricBlockProps = {
  label: string;
  value: string | number;
  currency?: string;
  hint?: string;
  delta?: string;
  deltaUp?: boolean;
  level?: MetricBlockLevel;
  /** Semantic cue only — never full-card tint unless hero is true */
  tone?: 'neutral' | 'positive' | 'negative' | 'warning' | 'info';
  /** Solid Deep Royal Navy hero card with white typography (MADAR Signature Editorial 2.0) */
  hero?: boolean;
  style?: ViewStyle;
};

export function MetricBlock({
  label,
  value,
  currency,
  hint,
  delta,
  deltaUp,
  level = 'B',
  tone = 'neutral',
  hero = false,
  style,
}: MetricBlockProps) {
  const c = useColors();
  const cue =
    tone === 'positive' ? c.success
      : tone === 'negative' ? c.danger
        : tone === 'warning' ? c.warning
          : tone === 'info' ? c.info
            : c.primary;

  const financialLevel = level === 'A' ? 'hero' : level === 'B' ? 'large' : level === 'C' ? 'value' : 'mini';
  const isCompact = level === 'C' || level === 'D';

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: hero ? c.heroNavy : c.surface,
          borderColor: hero ? c.elevatedNavy : c.border,
          padding: isCompact ? spacing.md : spacing.lg,
          minHeight: level === 'A' ? 124 : level === 'B' ? 100 : level === 'C' ? 74 : 58,
        },
        style,
      ]}
    >
      <View style={styles.labelRow}>
        <View style={[styles.cue, { backgroundColor: hero ? c.primary : cue }]} />
        <AppText style={[textStyle('controlLabel'), { color: hero ? c.iceSilver : c.textMuted, flex: 1 }]} numberOfLines={2}>
          {label}
        </AppText>
        {delta ? (
          <View
            style={[
              styles.deltaPill,
              {
                backgroundColor: hero
                  ? c.elevatedNavy
                  : deltaUp !== false
                    ? c.softSuccess
                    : c.softDanger,
              },
            ]}
          >
            <AppText
              numeric
              translate={false}
              style={{
                ...textStart,
                fontSize: typography.caption,
                fontFamily: fonts.bold,
                fontWeight: '700',
                color: hero ? c.onPrimary : deltaUp !== false ? c.success : c.danger,
              }}
            >
              {delta}
            </AppText>
          </View>
        ) : null}
      </View>
      <FinancialValue
        amount={value}
        currency={currency}
        level={financialLevel}
        align="start"
        tone={hero ? 'inverse' : tone === 'positive' ? 'positive' : tone === 'negative' ? 'negative' : 'default'}
      />
      {hint ? (
        <AppText style={[textStyle('metadata'), { color: hero ? c.iceSilver : c.textCaption }]} numberOfLines={1}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderRadius: radius.xl,
    borderWidth: 1,
    gap: spacing.sm,
  },
  labelRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  cue: {
    width: 3,
    height: 14,
    borderRadius: 2,
  },
  deltaPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
});

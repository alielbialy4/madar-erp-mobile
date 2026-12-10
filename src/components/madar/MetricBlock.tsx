import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText } from '@/components/ui/AppText';
import { FinancialValue } from './FinancialValue';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type MetricBlockLevel = 'A' | 'B' | 'C' | 'D';

export type MetricBlockProps = {
  label: string;
  value: string | number;
  currency?: string;
  hint?: string;
  delta?: string;
  deltaUp?: boolean;
  level?: MetricBlockLevel;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning' | 'info';
  icon?: keyof typeof MaterialIcons.glyphMap;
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
  icon,
  style,
}: MetricBlockProps) {
  const c = useColors();
  const cue =
    tone === 'positive'
      ? c.success
      : tone === 'negative'
        ? c.danger
        : tone === 'warning'
          ? c.warning
          : tone === 'info'
            ? c.info
            : c.accent;
  const softBg =
    tone === 'positive'
      ? c.softSuccess
      : tone === 'negative'
        ? c.softDanger
        : tone === 'warning'
          ? c.softWarning
          : tone === 'info'
            ? c.softInfo
            : c.softPrimary;
  const softBorder =
    tone === 'positive'
      ? c.softSuccessBorder
      : tone === 'negative'
        ? c.softDangerBorder
        : tone === 'warning'
          ? c.softWarningBorder
          : tone === 'info'
            ? c.softInfoBorder
            : c.softPrimaryBorder;

  const financialLevel = level === 'A' ? 'hero' : level === 'B' ? 'large' : level === 'C' ? 'value' : 'mini';
  const isCompact = level === 'C' || level === 'D';

  return (
    <View
      style={[
        styles.root,
        elevation(c, 'sm'),
        {
          backgroundColor: c.surface,
          borderColor: c.borderSubtle,
          padding: isCompact ? spacing.md : spacing.lg,
          minHeight: level === 'A' ? 118 : level === 'B' ? 96 : level === 'C' ? 74 : 58,
        },
        style,
      ]}
    >
      <View style={styles.labelRow}>
        <View style={[styles.cue, { backgroundColor: cue }]} />
        <AppText style={[styles.label, { color: c.textMuted }]} numberOfLines={2}>
          {label}
        </AppText>
        {delta ? (
          <View
            style={[
              styles.deltaPill,
              {
                backgroundColor: deltaUp !== false ? c.softSuccess : c.softDanger,
                borderColor: deltaUp !== false ? c.softSuccessBorder : c.softDangerBorder,
              },
            ]}
          >
            <MaterialIcons
              name={deltaUp !== false ? 'trending-up' : 'trending-down'}
              size={12}
              color={deltaUp !== false ? c.success : c.danger}
            />
            <AppText
              numeric
              translate={false}
              style={{
                fontSize: 11,
                fontFamily: fonts.bold,
                color: deltaUp !== false ? c.success : c.danger,
              }}
            >
              {delta}
            </AppText>
          </View>
        ) : icon ? (
          <View style={[styles.iconWell, { backgroundColor: softBg, borderColor: softBorder }]}>
            <MaterialIcons name={icon} size={16} color={cue} />
          </View>
        ) : null}
      </View>

      <FinancialValue
        amount={value}
        currency={currency}
        level={financialLevel}
        align="start"
        tone={tone === 'positive' ? 'positive' : tone === 'negative' ? 'negative' : 'default'}
      />

      {hint ? (
        <AppText style={[styles.hint, { color: c.textCaption }]} numberOfLines={1}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderRadius: radius.card,
    borderWidth: 1,
    gap: spacing.xs + 2,
    justifyContent: 'space-between',
  },
  labelRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  cue: {
    width: 3,
    height: 14,
    borderRadius: 2,
    flexShrink: 0,
  },
  label: {
    ...textStart,
    flex: 1,
    fontSize: typography.metadata,
    fontFamily: fonts.bold,
    letterSpacing: 0.2,
  },
  deltaPill: {
    ...flexRow,
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  iconWell: {
    width: 30,
    height: 30,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  hint: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
});

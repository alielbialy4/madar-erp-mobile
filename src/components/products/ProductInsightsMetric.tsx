import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { FinancialValue } from '@/components/madar';
import { elevation } from '@/constants/elevation';
import { flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { Text } from '@/components/ui/AppText';

export type MetricKind = 'qty' | 'money' | 'percent' | 'date' | 'text' | 'count';

type Tone = 'default' | 'success' | 'warning' | 'danger' | 'info';

type Props = {
  label: string;
  value: string;
  kind: MetricKind;
  tone?: Tone;
  /** Secondary line — e.g. total amount under quantity */
  subValue?: string;
  subKind?: MetricKind;
  compact?: boolean;
};

const UNIT_LABELS: Record<MetricKind, string | null> = {
  qty: 'وحدة',
  money: 'ج.م',
  percent: '%',
  date: null,
  text: null,
  count: null,
};

function toneColor(c: AppColors, tone: Tone): string {
  switch (tone) {
    case 'success':
      return c.success;
    case 'warning':
      return c.warning;
    case 'danger':
      return c.danger;
    case 'info':
      return c.info;
    default:
      return c.text;
  }
}

function cueColor(c: AppColors, tone: Tone): string {
  switch (tone) {
    case 'success':
      return c.success;
    case 'warning':
      return c.warning;
    case 'danger':
      return c.danger;
    case 'info':
      return c.info;
    default:
      return c.accent;
  }
}

export function ProductInsightsMetric({
  label,
  value,
  kind,
  tone = 'default',
  subValue,
  subKind,
  compact,
}: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c, compact), [c, compact]);
  const valueColor = toneColor(c, tone);
  const unit = UNIT_LABELS[kind];
  const numericCandidate = Number(String(value).replace(/,/g, '').trim());
  const isPureMoneyNumber = kind === 'money' && value.trim() !== '' && Number.isFinite(numericCandidate);

  return (
    <View style={[styles.card, elevation(c, 'sm')]}>
      <View style={styles.labelRow}>
        <View style={[styles.cue, { backgroundColor: cueColor(c, tone) }]} />
        <Text style={styles.label} numberOfLines={2}>{label}</Text>
      </View>

      {kind === 'money' ? (
        <FinancialValue
          amount={isPureMoneyNumber ? numericCandidate : value}
          currency="ج.م"
          level={compact ? 'value' : 'large'}
          align="start"
          tone={tone === 'success' ? 'positive' : tone === 'danger' ? 'negative' : 'default'}
        />
      ) : (
        <View style={styles.valueRow}>
          <Text
            numeric={kind === 'qty' || kind === 'percent' || kind === 'count'}
            style={[styles.value, { color: valueColor }]}
          >
            {value}
          </Text>
          {unit ? <Text style={styles.unitLabel}>{unit}</Text> : null}
        </View>
      )}

      {subValue ? (
        <View style={styles.subRow}>
          <Text style={styles.subLabel}>{subKind === 'money' ? 'الإجمالي' : 'ملاحظة'}</Text>
          <Text numeric={subKind === 'money'} style={styles.subValue}>{subValue}</Text>
        </View>
      ) : null}
    </View>
  );
}

function createStyles(c: ReturnType<typeof useColors>, compact?: boolean) {
  return StyleSheet.create({
    card: {
      gap: 6,
      padding: compact ? spacing.md : spacing.lg,
      borderRadius: radius.card,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      minWidth: 0,
      justifyContent: 'space-between',
    },
    labelRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs + 2,
    },
    cue: {
      width: 3,
      height: 13,
      borderRadius: 2,
      flexShrink: 0,
    },
    label: {
      ...textStart,
      flex: 1,
      fontSize: typography.metadata,
      fontFamily: fonts.bold,
      color: c.textMuted,
    },
    valueRow: {
      ...flexRow,
      alignItems: 'baseline',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    value: {
      ...textStart,
      fontSize: compact ? typography.body + 1 : 21,
      fontFamily: fonts.extraBold,
      lineHeight: compact ? 24 : 28,
    },
    unitLabel: {
      fontSize: typography.caption,
      fontFamily: fonts.bold,
      color: c.textMuted,
    },
    subRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.xxs,
      paddingTop: spacing.xs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.borderSubtle,
    },
    subLabel: {
      fontSize: typography.micro,
      fontFamily: fonts.medium,
      color: c.textCaption,
    },
    subValue: {
      fontSize: typography.small,
      fontFamily: fonts.bold,
      color: c.success,
    },
  });
}

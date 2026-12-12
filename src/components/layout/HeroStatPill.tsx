import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { useSurface, type SurfaceTokens } from '@/providers/SurfaceContext';

type Tone = 'default' | 'success' | 'warning' | 'danger';

type Props = {
  label: string;
  value: string | number;
  tone?: Tone;
  compact?: boolean;
};

export function HeroStatPill({ label, value, tone = 'default', compact }: Props) {
  const s = useSurface();
  const styles = useMemo(() => createStyles(s, tone, compact), [s, tone, compact]);

  return (
    <View style={styles.pill}>
      <AppText numeric style={styles.value}>{value}</AppText>
      <AppText style={styles.label}>{label}</AppText>
    </View>
  );
}

function toneColor(s: SurfaceTokens, tone: Tone): string {
  switch (tone) {
    case 'success':
      return s.success;
    case 'warning':
      return s.warning;
    case 'danger':
      return s.danger;
    default:
      return s.text;
  }
}

function createStyles(s: SurfaceTokens, tone: Tone, compact?: boolean) {
  return StyleSheet.create({
    pill: {
      ...flexRow,
      alignItems: 'center',
      gap: 6,
      minHeight: compact ? 36 : 42,
      paddingHorizontal: compact ? spacing.md : spacing.lg,
      paddingVertical: compact ? spacing.xs : spacing.sm,
      borderStartWidth: StyleSheet.hairlineWidth,
      borderStartColor: s.divider,
    },
    value: {
      ...textLtr,
      fontSize: compact ? 13 : 14,
      fontFamily: fonts.bold,
      color: toneColor(s, tone),
    },
    label: {
      ...textStart,
      fontSize: compact ? 10 : typography.tiny,
      fontFamily: fonts.regular,
      color: s.textSecondary,
    },
  });
}

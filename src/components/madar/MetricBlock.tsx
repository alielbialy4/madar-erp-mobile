import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { FinancialValue } from './FinancialValue';
import { useColorScheme, useColors } from '@/hooks/useColors';
import {
  SurfaceProvider,
  resolveSurfaceTokens,
  useSurfaceTier,
  type SurfaceTier,
} from '@/providers/SurfaceContext';
import { elevation } from '@/constants/elevation';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type MetricBlockLevel = 'A' | 'B' | 'C' | 'D';

export type MetricBlockSurface = 'navy' | 'signature' | 'navyElevated' | 'light';

export type MetricBlockProps = {
  label: string;
  value: string | number;
  currency?: string;
  hint?: string;
  delta?: string;
  deltaUp?: boolean;
  level?: MetricBlockLevel;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning' | 'info';
  surface?: MetricBlockSurface;
  icon?: string;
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
  surface,
  icon,
  style,
}: MetricBlockProps) {
  const c = useColors();
  const scheme = useColorScheme();
  useSurfaceTier();
  const resolvedTier: SurfaceTier = surface ?? 'light';
  const s = resolveSurfaceTokens(c, scheme, resolvedTier);

  const cue =
    tone === 'positive'
      ? s.success
      : tone === 'negative'
        ? s.danger
        : tone === 'warning'
          ? s.warning
          : tone === 'info'
            ? s.info
            : s.iconAccent;
  const softBg =
    tone === 'positive'
      ? s.softSuccessBg
      : tone === 'negative'
        ? s.softDangerBg
        : tone === 'warning'
          ? s.softWarningBg
          : tone === 'info'
            ? s.softInfoBg
            : s.nestedBg;
  const softBorder =
    tone === 'positive'
      ? s.softSuccessBorder
      : tone === 'negative'
        ? s.softDangerBorder
        : tone === 'warning'
          ? s.softWarningBorder
          : tone === 'info'
            ? s.softInfoBorder
            : s.border;

  const financialLevel = level === 'A' ? 'hero' : level === 'B' ? 'large' : level === 'C' ? 'value' : 'mini';
  const isCompact = level === 'C' || level === 'D';

  return (
    <SurfaceProvider tier={resolvedTier}>
      <View
        style={[
          styles.root,
          elevation(c, resolvedTier === 'light' ? 'sm' : 'md'),
          {
            backgroundColor: s.bg,
            borderColor: s.border,
            padding: isCompact ? spacing.md : spacing.lg,
            minHeight: level === 'A' ? 118 : level === 'B' ? 96 : level === 'C' ? 74 : 58,
          },
          style,
        ]}
      >
        <View style={styles.labelRow}>
          <View style={[styles.cue, { backgroundColor: cue }]} />
          <AppText style={[styles.label, { color: s.textSecondary }]} numberOfLines={3}>
            {label}
          </AppText>
          {delta ? (
            <View
              style={[
                styles.deltaPill,
                {
                  backgroundColor: deltaUp !== false ? s.softSuccessBg : s.softDangerBg,
                  borderColor: deltaUp !== false ? s.softSuccessBorder : s.softDangerBorder,
                },
              ]}
            >
              <AppIcon
                name={deltaUp !== false ? 'trending-up' : 'trending-down'}
                size={12}
                color={deltaUp !== false ? s.softSuccessFg : s.softDangerFg}
                weight="bold"
              />
              <AppText
                numeric
                translate={false}
                style={{
                  fontSize: 11,
                  fontFamily: fonts.bold,
                  color: deltaUp !== false ? s.softSuccessFg : s.softDangerFg,
                }}
              >
                {delta}
              </AppText>
            </View>
          ) : icon ? (
            <View style={[styles.iconWell, { backgroundColor: softBg, borderColor: softBorder }]}>
              <AppIcon name={icon} size={16} color={cue} weight="duotone" />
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
          <AppText style={[styles.hint, { color: s.textMuted }]} numberOfLines={4}>
            {hint}
          </AppText>
        ) : null}
      </View>
    </SurfaceProvider>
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

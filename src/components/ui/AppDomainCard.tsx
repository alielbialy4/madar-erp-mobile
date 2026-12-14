import React, { useMemo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import type MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { useSurface, type SurfaceTokens } from '@/providers/SurfaceContext';
import { AppText } from './AppText';
import { AppBadge } from './AppBadge';
import { AppIcon } from './AppIcon';
import { PressableScale } from './PressableScale';
import { chevronForwardIcon } from '@/utils/rtl';

type Variant = 'list' | 'compact' | 'metric';

type Props = {
  title: string;
  subtitle?: string;
  meta?: string;
  metric?: string;
  metricLabel?: string;
  leadingIcon?: keyof typeof MaterialIcons.glyphMap | string;
  leading?: React.ReactNode;
  badgeLabel?: string;
  badgeTone?: 'default' | 'success' | 'warning' | 'danger' | 'info';
  variant?: Variant;
  onPress?: () => void;
  style?: ViewStyle;
};

export function AppDomainCard({
  title,
  subtitle,
  meta,
  metric,
  metricLabel,
  leadingIcon,
  leading,
  badgeLabel,
  badgeTone,
  variant = 'list',
  onPress,
  style,
}: Props) {
  const c = useColors();
  const s = useSurface();
  const styles = useMemo(
    () =>
      StyleSheet.create({
        card: {
          borderRadius: 0,
          borderBottomWidth: 1,
          borderBottomColor: s.divider,
          backgroundColor: s.isDark ? s.bg : c.surface,
          paddingHorizontal: spacing.lg,
          paddingVertical: variant === 'compact' ? spacing.sm + 2 : spacing.md + 2,
          gap: spacing.sm,
        },
        row: { ...flexRow, alignItems: 'center', gap: spacing.md },
        iconWrap: {
          width: 38,
          height: 38,
          borderRadius: radius.control,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: s.isDark ? s.actionSecondaryBg : c.selectedSurface,
          borderWidth: 1,
          borderColor: s.isDark ? s.actionSecondaryBorder : c.softPrimaryBorder,
        },
        body: { flex: 1, gap: 2, minWidth: 0 },
        title: {
          ...textStart,
          color: s.text,
          fontSize: variant === 'compact' ? typography.body : typography.rowPrimary,
          lineHeight: 22,
          fontFamily: fonts.bold,
          fontWeight: '700',
        },
        subtitle: { ...textStart, color: s.textSecondary, fontSize: typography.rowSecondary, lineHeight: 19 },
        meta: { ...textStart, color: s.textMuted, fontSize: typography.metadata, lineHeight: 18 },
        metricRow: { ...flexRow, alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
        metricValue: {
          color: s.text,
          fontSize: variant === 'metric' ? typography.financialValue : typography.rowPrimary,
          fontFamily: fonts.numericBold,
          fontWeight: '700',
          fontVariant: ['tabular-nums'],
        },
        metricLabel: { ...textStart, color: s.textMuted, fontSize: typography.tiny },
        trailing: { alignItems: 'flex-end', gap: spacing.xs, flexShrink: 0 },
      }),
    [c.selectedSurface, c.softPrimaryBorder, c.surface, s, variant],
  );

  const inner = (
    <View style={[styles.card, style]}>
      <View style={styles.row}>
        {leading ??
          (leadingIcon ? (
            <View style={styles.iconWrap}>
              <AppIcon name={String(leadingIcon)} size={variant === 'compact' ? 18 : 20} color={c.accent} weight="duotone" />
            </View>
          ) : null)}
        <View style={styles.body}>
          <AppText style={styles.title} numberOfLines={2}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </AppText>
          ) : null}
          {meta ? (
            <AppText style={styles.meta} numberOfLines={1}>
              {meta}
            </AppText>
          ) : null}
        </View>
        <View style={styles.trailing}>
          {metric ? (
            <AppText numeric style={styles.metricValue}>
              {metric}
            </AppText>
          ) : null}
          {badgeLabel ? <AppBadge label={badgeLabel} tone={badgeTone} /> : null}
          {onPress ? <AppIcon name={chevronForwardIcon()} size={16} color={c.textCaption} weight="bold" /> : null}
        </View>
      </View>
      {metricLabel ? (
        <View style={styles.metricRow}>
          <AppText style={styles.metricLabel}>{metricLabel}</AppText>
        </View>
      ) : null}
    </View>
  );

  if (!onPress) return inner;
  return <PressableScale onPress={onPress}>{inner}</PressableScale>;
}

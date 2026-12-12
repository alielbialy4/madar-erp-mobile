import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppBadge, AppText as Text } from '@/components/ui';
import { AppIcon } from '@/components/ui/AppIcon';
import { resolveSidebarIcon } from '@/constants/sidebarIcons';
import type { MoreHubItem } from '@/navigation/moreModuleHub';
import type { AppColors } from '@/constants/colors';
import { elevation } from '@/constants/elevation';
import { useColors } from '@/hooks/useColors';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { chevronForwardIcon } from '@/utils/rtl';
import { KPI_TONE_STYLES, type KpiTone } from '@/components/dashboard/dashboardStyles';

type Props = {
  items: MoreHubItem[];
  columns: number;
  toneSeed?: number;
  onItemPress: (item: MoreHubItem) => void;
};

type IconName = Parameters<typeof AppIcon>[0]['name'];

const ITEM_TONES: readonly KpiTone[] = ['info', 'success', 'warning', 'accent', 'neutral'];

function resolveTone(c: AppColors, tone: KpiTone) {
  const def = KPI_TONE_STYLES[tone];
  return {
    bg: c[def.bg as keyof AppColors] as string,
    border: c[def.border as keyof AppColors] as string,
    icon: c[def.icon as keyof AppColors] as string,
  };
}

export function HubGrid({ items, columns, toneSeed = 0, onItemPress }: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);

  const effectiveCols =
    columns > 1 && items.length < columns ? Math.max(items.length, 2) : columns;
  const itemWidth =
    effectiveCols >= 3 ? '32.3%' : effectiveCols === 2 ? '48.8%' : '100%';

  return (
    <View style={styles.grid}>
      {items.map((item, index) => {
        const icon = resolveSidebarIcon(item.icon);
        const disabled = !item.nav || item.disabled;
        const tone = ITEM_TONES[(toneSeed + index) % ITEM_TONES.length];
        const tc = resolveTone(c, tone);

        return (
          <Pressable
            key={item.id}
            onPress={disabled ? undefined : () => onItemPress(item)}
            style={({ pressed }) => [
              styles.card,
              {
                width: itemWidth as `${number}%`,
                maxWidth: itemWidth as `${number}%`,
                borderColor: pressed && !disabled ? c.softPrimaryBorder : c.borderSubtle,
                backgroundColor: pressed && !disabled ? c.softPrimary : c.surface,
              },
              disabled && styles.cardDisabled,
              elevation(c, 'sm'),
            ]}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ disabled }}
          >
            <View
              style={[
                styles.iconBox,
                {
                  backgroundColor: disabled ? c.surfaceMuted : tc.bg,
                  borderColor: disabled ? c.borderSubtle : tc.border,
                },
              ]}
            >
              <AppIcon
                name={icon as IconName}
                size={19}
                weight="duotone"
                color={disabled ? c.textCaption : tc.icon}
              />
            </View>
            <View style={styles.copy}>
              <View style={styles.titleRow}>
                <Text style={[styles.title, disabled && styles.titleDisabled]} numberOfLines={1}>
                  {item.label}
                </Text>
                {item.badge ? <AppBadge label={item.badge} tone="neutral" /> : null}
              </View>
              {item.description ? (
                <Text style={styles.description} numberOfLines={1}>
                  {item.description}
                </Text>
              ) : null}
              {item.disabledReason ? (
                <Text style={styles.disabledReason} numberOfLines={1}>
                  {item.disabledReason}
                </Text>
              ) : null}
            </View>
            {!disabled ? (
              <AppIcon name={chevronForwardIcon()} size={16} color={c.textCaption} />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function createStyles(c: AppColors) {
  return StyleSheet.create({
    grid: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.sm + 2,
      width: '100%',
    },
    card: {
      ...flexRow,
      minHeight: 66,
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md + 2,
      paddingVertical: spacing.sm + 3,
      borderRadius: radius.xl,
      borderWidth: 1,
      overflow: 'hidden',
    },
    cardDisabled: { opacity: 0.52 },
    iconBox: {
      width: 38,
      height: 38,
      borderRadius: radius.lg,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    copy: { flex: 1, minWidth: 0, gap: 2 },
    titleRow: { ...flexRow, alignItems: 'center', gap: spacing.xs + 2 },
    title: {
      ...textStart,
      flexShrink: 1,
      color: c.text,
      fontFamily: fonts.bold,
      fontSize: typography.rowPrimary,
      lineHeight: 19,
    },
    titleDisabled: { color: c.textCaption },
    description: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.regular,
      fontSize: typography.metadata,
      lineHeight: 16,
    },
    disabledReason: {
      ...textStart,
      color: c.warning,
      fontFamily: fonts.medium,
      fontSize: typography.micro,
    },
  });
}

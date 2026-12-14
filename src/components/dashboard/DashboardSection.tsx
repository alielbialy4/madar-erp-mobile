import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppBadge } from '@/components/ui';
import { AppIcon } from '@/components/ui/AppIcon';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { KPI_TONE_STYLES, type KpiTone } from './dashboardStyles';
import { Text } from '@/components/ui/AppText';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';

type Props = {
  title: string;
  hint?: string;
  icon?: string;
  iconTone?: KpiTone;
  badge?: string;
  badgeTone?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'outline';
  action?: React.ReactNode;
  children: React.ReactNode;
};

type IconName = Parameters<typeof AppIcon>[0]['name'];

export function DashboardSection({
  title,
  hint,
  icon,
  iconTone = 'accent',
  badge,
  badgeTone = 'neutral',
  action,
  children,
}: Props) {
  const c = useColors();
  const toneDef = KPI_TONE_STYLES[iconTone] ?? KPI_TONE_STYLES.accent;
  const iconBg = c[toneDef.bg as keyof AppColors] as string;
  const iconBorder = c[toneDef.border as keyof AppColors] as string;
  const iconColor = c[toneDef.icon as keyof AppColors] as string;

  return (
    <View style={styles.root}>
      <View style={styles.headerRow}>
        <View style={styles.headerLead}>
          {icon ? (
            <View
              style={[
                styles.iconWell,
                { backgroundColor: iconBg, borderColor: iconBorder },
              ]}
            >
              <AppIcon name={icon as IconName} size={18} color={iconColor} weight="duotone" />
            </View>
          ) : null}
          <View style={styles.titleBlock}>
            <View style={styles.titleLine}>
              <Text style={[styles.title, { color: c.text }]} numberOfLines={2}>
                {title}
              </Text>
              {badge ? <AppBadge label={badge} tone={badgeTone} /> : null}
            </View>
            {hint ? (
              <Text style={[styles.hint, { color: c.textMuted }]} numberOfLines={2}>
                {hint}
              </Text>
            ) : null}
          </View>
        </View>
        {action ? <View style={styles.actionSlot}>{action}</View> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.sm + 2,
    width: '100%',
  },
  headerRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.xxs,
  },
  headerLead: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm + 2,
    flex: 1,
    minWidth: 0,
  },
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleLine: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  title: {
    ...textStart,
    fontSize: typography.sectionTitle,
    fontFamily: fonts.extraBold,
    lineHeight: 22,
  },
  hint: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.regular,
    lineHeight: 17,
  },
  actionSlot: {
    flexShrink: 0,
  },
});

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { AppText } from './AppText';
import { AppIcon } from './AppIcon';
import { appWritingDirection, flexRow } from '@/constants/layout';

export type BadgeTone = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'outline';

export type AppBadgeProps = {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
  solid?: boolean;
  icon?: string;
};

/**
 * MADAR SIGNATURE Unified Status Badge
 * Restrained semantic surfaces with optional status dot or icon for non-color-only clarity.
 */
export function AppBadge({ label, tone = 'default', dot = false, solid = false, icon }: AppBadgeProps) {
  const c = useColors();
  const toneStyles: Record<BadgeTone, { bg: string; fg: string; border: string; dotColor: string }> = solid
    ? {
        default: { bg: c.primary, fg: c.primaryForeground, border: c.primary, dotColor: c.primaryForeground },
        neutral: { bg: c.actionSecondaryBg, fg: c.text, border: c.border, dotColor: c.textMuted },
        success: { bg: c.success, fg: c.onPrimary, border: c.success, dotColor: c.onPrimary },
        warning: { bg: c.warning, fg: c.onPrimary, border: c.warning, dotColor: c.onPrimary },
        danger: { bg: c.danger, fg: c.onPrimary, border: c.danger, dotColor: c.onPrimary },
        info: { bg: c.info, fg: c.onPrimary, border: c.info, dotColor: c.onPrimary },
        outline: { bg: 'transparent', fg: c.text, border: c.borderStrong, dotColor: c.textMuted },
      }
    : {
        default: { bg: c.softPrimary, fg: c.accent, border: c.softPrimaryBorder, dotColor: c.accent },
        neutral: { bg: c.softNeutral, fg: c.textSecondary, border: c.softNeutralBorder, dotColor: c.textMuted },
        success: { bg: c.softSuccess, fg: c.success, border: c.softSuccessBorder, dotColor: c.success },
        warning: { bg: c.softWarning, fg: c.warning, border: c.softWarningBorder, dotColor: c.warning },
        danger: { bg: c.softDanger, fg: c.danger, border: c.softDangerBorder, dotColor: c.danger },
        info: { bg: c.softInfo, fg: c.info, border: c.softInfoBorder, dotColor: c.info },
        outline: { bg: 'transparent', fg: c.text, border: c.borderStrong, dotColor: c.textMuted },
      };

  const t = toneStyles[tone];
  const showDot = dot || (!icon && (tone === 'success' || tone === 'warning' || tone === 'danger'));

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: t.bg,
          borderColor: t.border,
        },
      ]}
    >
      {icon ? (
        <AppIcon name={icon} size={12} color={t.fg} weight="bold" />
      ) : showDot ? (
        <View style={[styles.dot, { backgroundColor: t.dotColor }]} />
      ) : null}
      <AppText
        style={[
          styles.label,
          {
            color: t.fg,
            writingDirection: appWritingDirection,
          },
        ]}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    ...flexRow,
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.badge,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  label: {
    fontSize: typography.badge,
    lineHeight: 16,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
});

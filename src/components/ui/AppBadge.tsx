import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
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
export function AppBadge({ label, tone = 'default', dot = false, solid, icon }: AppBadgeProps) {
  const c = useColors();
  const s = useSurface();
  const useSolid = solid ?? s.isDark;
  const toneStyles: Record<BadgeTone, { bg: string; fg: string; border: string; dotColor: string }> = useSolid
    ? {
        default: { bg: c.solidInfo, fg: c.primaryForeground, border: c.solidInfo, dotColor: c.iceBlue },
        neutral: {
          bg: s.isDark ? c.surfaceNavyElevated : c.actionSecondaryBg,
          fg: c.primaryForeground,
          border: s.isDark ? c.actionDarkSecondaryBorder : c.actionSecondaryBg,
          dotColor: c.iceSilver,
        },
        success: { bg: c.solidSuccess, fg: c.primaryForeground, border: c.solidSuccess, dotColor: c.onDarkSuccess },
        warning: { bg: c.solidWarning, fg: c.primaryForeground, border: c.solidWarning, dotColor: c.onDarkWarning },
        danger: { bg: c.solidDanger, fg: c.primaryForeground, border: c.solidDanger, dotColor: c.onDarkDanger },
        info: { bg: c.solidInfo, fg: c.primaryForeground, border: c.solidInfo, dotColor: c.iceBlue },
        outline: {
          bg: 'transparent',
          fg: s.text,
          border: s.isDark ? c.actionDarkSecondaryBorder : c.borderStrong,
          dotColor: s.textSecondary,
        },
      }
    : {
        default: { bg: s.softInfoBg, fg: s.softInfoFg, border: s.softInfoBorder, dotColor: s.info },
        neutral: { bg: s.softNeutralBg, fg: s.softNeutralFg, border: s.softNeutralBorder, dotColor: s.textMuted },
        success: { bg: s.softSuccessBg, fg: s.softSuccessFg, border: s.softSuccessBorder, dotColor: s.success },
        warning: { bg: s.softWarningBg, fg: s.softWarningFg, border: s.softWarningBorder, dotColor: s.warning },
        danger: { bg: s.softDangerBg, fg: s.softDangerFg, border: s.softDangerBorder, dotColor: s.danger },
        info: { bg: s.softInfoBg, fg: s.softInfoFg, border: s.softInfoBorder, dotColor: s.info },
        outline: { bg: 'transparent', fg: s.text, border: c.borderStrong, dotColor: s.textMuted },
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

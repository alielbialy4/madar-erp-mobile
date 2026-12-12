import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { ALERT_BANNER, alertTonePalette, type AlertTone } from '@/constants/alertChrome';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius } from '@/constants/spacing';

type IconName = string;

type Props = {
  message: string;
  tone?: AlertTone;
  icon?: IconName;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
};

export function AppBanner({ message, tone = 'warning', icon, actionLabel, onAction, onDismiss }: Props) {
  const c = useColors();
  const s = useSurface();
  const palette = alertTonePalette(c, tone);
  const bg =
    s.isDark
      ? tone === 'danger'
        ? c.onDarkSoftDanger
        : tone === 'info'
          ? c.onDarkSoftInfo
          : tone === 'success'
            ? c.onDarkSoftSuccess
            : c.onDarkSoftWarning
      : palette.bg;
  const border =
    s.isDark
      ? tone === 'danger'
        ? c.onDarkSoftDangerBorder
        : tone === 'info'
          ? c.onDarkSoftInfoBorder
          : tone === 'success'
            ? c.onDarkSoftSuccessBorder
            : c.onDarkSoftWarningBorder
      : palette.border;
  const fg =
    s.isDark
      ? tone === 'danger'
        ? c.onDarkSoftDangerFg
        : tone === 'info'
          ? c.onDarkSoftInfoFg
          : tone === 'success'
            ? c.onDarkSoftSuccessFg
            : c.onDarkSoftWarningFg
      : palette.fg;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        root: {
          ...flexRow,
          alignItems: 'flex-start',
          gap: ALERT_BANNER.gap,
          backgroundColor: bg,
          borderWidth: ALERT_BANNER.borderWidth,
          borderColor: border,
          borderRadius: ALERT_BANNER.radius,
          paddingHorizontal: ALERT_BANNER.paddingX,
          paddingVertical: ALERT_BANNER.paddingY,
        },
        iconWell: {
          width: ALERT_BANNER.iconWell,
          height: ALERT_BANNER.iconWell,
          borderRadius: radius.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: s.isDark ? c.surfaceSignature : c.surface,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: border,
          marginTop: 1,
        },
        text: {
          color: s.text,
          fontSize: ALERT_BANNER.messageSize,
          fontFamily: fonts.medium,
          fontWeight: '500',
          lineHeight: ALERT_BANNER.lineHeight,
          flex: 1,
          minWidth: 0,
          ...textStart,
        },
        action: {
          color: fg,
          fontSize: ALERT_BANNER.titleSize,
          fontFamily: fonts.bold,
          fontWeight: '700',
          paddingTop: 1,
        },
        dismiss: {
          paddingTop: 2,
        },
      }),
    [bg, border, c.surface, c.surfaceSignature, fg, s.isDark, s.text],
  );

  return (
    <View style={styles.root} accessibilityRole="alert">
      <View style={styles.iconWell}>
        <AppIcon name={icon ?? palette.icon} size={ALERT_BANNER.iconSize} color={fg} weight="duotone" />
      </View>
      <AppText style={styles.text}>{message}</AppText>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <AppText style={styles.action}>{actionLabel}</AppText>
        </Pressable>
      ) : null}
      {onDismiss ? (
        <Pressable onPress={onDismiss} hitSlop={8} accessibilityLabel="إغلاق" style={styles.dismiss}>
          <AppIcon name="close" size={15} color={fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

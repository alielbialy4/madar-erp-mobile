import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { ALERT_BANNER, alertTonePalette, type AlertTone } from '@/constants/alertChrome';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';

type Props = {
  message: string;
  tone?: AlertTone;
};

export function AppInlineAlert({ message, tone = 'warning' }: Props) {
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
          paddingHorizontal: ALERT_BANNER.paddingX,
          paddingVertical: ALERT_BANNER.paddingY,
          borderRadius: ALERT_BANNER.radius,
          borderWidth: ALERT_BANNER.borderWidth,
          borderColor: border,
          backgroundColor: bg,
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
          ...textStart,
          flex: 1,
          minWidth: 0,
          color: s.text,
          fontFamily: fonts.medium,
          fontSize: ALERT_BANNER.messageSize,
          lineHeight: ALERT_BANNER.lineHeight,
        },
      }),
    [bg, border, c.surface, c.surfaceSignature, s.isDark, s.text],
  );

  return (
    <View style={styles.root} accessibilityRole="alert">
      <View style={styles.iconWell}>
        <AppIcon name={palette.icon} size={ALERT_BANNER.iconSize} color={fg} weight="duotone" />
      </View>
      <AppText style={styles.text}>{message}</AppText>
    </View>
  );
}

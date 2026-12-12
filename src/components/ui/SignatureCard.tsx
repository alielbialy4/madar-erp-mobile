import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type SignatureCardProps = {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  style?: ViewStyle;
};

/**
 * MADAR SIGNATURE Feature Card
 * Selective Deep Navy (`c.surfaceSignature`) brand surface for executive financial summaries,
 * shift anchors, and hero operational focal points.
 */
export function SignatureCard({
  eyebrow,
  title,
  subtitle,
  headerRight,
  footer,
  children,
  style,
}: SignatureCardProps) {
  const c = useColors();

  return (
    <View
      style={[
        styles.card,
        elevation(c, 'md'),
        {
          backgroundColor: c.surfaceSignature,
          borderColor: c.surfaceSignatureBorder,
        },
        style,
      ]}
    >
      <View style={[styles.accentLine, { backgroundColor: c.dockActivePill }]} />
      {eyebrow || title || headerRight ? (
        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            {eyebrow ? (
              <AppText style={[styles.eyebrow, { color: c.iceBlue }]} numberOfLines={1}>
                {eyebrow}
              </AppText>
            ) : null}
            {title ? (
              <AppText style={[styles.title, { color: c.surfaceSignatureFg }]} numberOfLines={2}>
                {title}
              </AppText>
            ) : null}
            {subtitle ? (
              <AppText style={[styles.subtitle, { color: c.surfaceSignatureMuted }]} numberOfLines={2}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
          {headerRight ? <View style={styles.headerRight}>{headerRight}</View> : null}
        </View>
      ) : null}
      {children ? <SurfaceProvider tier="signature">{children}</SurfaceProvider> : null}
      {footer ? (
        <View style={[styles.footer, { borderTopColor: c.surfaceSignatureBorder }]}>
          <SurfaceProvider tier="signature">{footer}</SurfaceProvider>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.feature,
    borderWidth: 1,
    padding: spacing.xl,
    gap: spacing.md,
    overflow: 'hidden',
    position: 'relative',
  },
  accentLine: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    height: 3,
  },
  headerRow: {
    ...flexRow,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  headerRight: {
    flexShrink: 0,
  },
  eyebrow: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.statusText,
    letterSpacing: 0.5,
  },
  title: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.entityTitle,
    lineHeight: 26,
  },
  subtitle: {
    ...textStart,
    fontFamily: fonts.regular,
    fontSize: typography.rowSecondary,
    lineHeight: 19,
  },
  footer: {
    borderTopWidth: 1,
    paddingTop: spacing.md,
  },
});

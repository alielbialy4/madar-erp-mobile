import React, { PropsWithChildren, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  useFonts,
  Tajawal_400Regular,
  Tajawal_500Medium,
  Tajawal_700Bold,
  Tajawal_800ExtraBold,
  Tajawal_900Black,
} from '@expo-google-fonts/tajawal';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { applyGlobalTypography } from '@/bootstrap/typography';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { fonts } from '@/constants/fonts';
import { rootRtl } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { Text } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { markFontsReady } from '@/utils/fontReady';

/**
 * Loads MADAR SIGNATURE typography pairing (Tajawal + Inter tabular numeric faces)
 * and renders a refined, zero-delay branded startup shell while assets initialize.
 */
export function FontProvider({ children }: PropsWithChildren) {
  const c = useColors();
  const [loaded, fontError] = useFonts({
    Tajawal_400Regular,
    Tajawal_500Medium,
    Tajawal_700Bold,
    Tajawal_800ExtraBold,
    Tajawal_900Black,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const ready = loaded || Boolean(fontError) || loadTimedOut;

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLoadTimedOut(true), 6000);
    return () => clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    if (loaded) applyGlobalTypography();
    markFontsReady();
  }, [loaded, ready]);

  if (!ready) {
    return (
      <View style={[styles.bootRoot, { backgroundColor: c.surfaceSignature }, rootRtl]}>
        <View style={[styles.logoBadge, { backgroundColor: c.dockBorder }]}>
          <BrandLogo height={36} inverted />
        </View>
        <Text style={[styles.bootLabel, { color: c.surfaceSignatureMuted }]}>MADAR ERP</Text>
        <View style={[styles.progressTrack, { backgroundColor: c.dockBorder }]}>
          <View style={[styles.progressIndicator, { backgroundColor: c.dockActivePill }]} />
        </View>
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  bootRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xxl,
  },
  logoBadge: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.feature,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bootLabel: {
    fontFamily: fonts.bold,
    fontSize: typography.caption,
    letterSpacing: 1.6,
  },
  progressTrack: {
    width: 120,
    height: 3,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  progressIndicator: {
    width: '55%',
    height: '100%',
    borderRadius: radius.pill,
  },
});

import React, { PropsWithChildren, useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Asset } from 'expo-asset';
import {
  useFonts,
  Tajawal_300Light,
  Tajawal_400Regular,
  Tajawal_500Medium,
  Tajawal_700Bold,
  Tajawal_800ExtraBold,
  Tajawal_900Black,
} from '@expo-google-fonts/tajawal';
import { applyGlobalTypography } from '@/bootstrap/typography';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { fonts } from '@/constants/fonts';
import { rootRtl } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { Text } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { markFontsReady } from '@/utils/fontReady';

const WEB_TAJAWAL_FACES_ID = 'madar-tajawal-unified-faces';

function resolveFontAssetUri(asset: unknown): string | null {
  if (typeof asset === 'string') return asset || null;
  if (typeof asset === 'number') return resolveFontAssetUri(Asset.fromModule(asset));
  if (asset && typeof asset === 'object') {
    const rec = asset as { uri?: unknown; localUri?: unknown; default?: unknown };
    if (typeof rec.uri === 'number') return resolveFontAssetUri(rec.uri);
    if (typeof rec.uri === 'string' && rec.uri) return rec.uri;
    if (typeof rec.localUri === 'string' && rec.localUri) return rec.localUri;
    if (typeof rec.default === 'string' && rec.default) return rec.default;
  }
  return null;
}

function registerUnifiedWebTajawalFaces() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const faces: Array<{ weight: number; src: unknown }> = [
    { weight: 300, src: Tajawal_300Light },
    { weight: 400, src: Tajawal_400Regular },
    { weight: 500, src: Tajawal_500Medium },
    { weight: 600, src: Tajawal_700Bold },
    { weight: 700, src: Tajawal_700Bold },
    { weight: 800, src: Tajawal_800ExtraBold },
    { weight: 900, src: Tajawal_900Black },
  ];

  const rules = faces
    .map(({ weight, src }) => {
      const uri = resolveFontAssetUri(src);
      if (!uri) return '';
      return `@font-face{font-family:'Tajawal';font-style:normal;font-weight:${weight};font-display:swap;src:url(${JSON.stringify(uri)}) format('truetype');}`;
    })
    .filter(Boolean)
    .join('\n');

  if (!rules) return;
  let el = document.getElementById(WEB_TAJAWAL_FACES_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = WEB_TAJAWAL_FACES_ID;
    document.head.appendChild(el);
  }
  el.textContent = rules;
}

/**
 * Loads MADAR Unified Tajawal typography across all weights and renders
 * a zero-delay branded startup shell while assets initialize.
 */
export function FontProvider({ children }: PropsWithChildren) {
  const c = useColors();
  const [loaded, fontError] = useFonts({
    Tajawal_300Light,
    Tajawal_400Regular,
    Tajawal_500Medium,
    Tajawal_700Bold,
    Tajawal_800ExtraBold,
    Tajawal_900Black,
  });
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const ready = loaded || Boolean(fontError) || loadTimedOut;

  useEffect(() => {
    registerUnifiedWebTajawalFaces();
  }, []);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLoadTimedOut(true), 6000);
    return () => clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    registerUnifiedWebTajawalFaces();
    applyGlobalTypography();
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

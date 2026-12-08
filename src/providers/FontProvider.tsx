import React, { PropsWithChildren, useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { applyGlobalTypography } from '@/bootstrap/typography';
import { fonts } from '@/constants/fonts';
import { Text } from '@/components/ui/AppText';
import {
  useFonts,
  Tajawal_400Regular,
  Tajawal_500Medium,
  Tajawal_700Bold,
  Tajawal_800ExtraBold,
  Tajawal_900Black,
} from '@expo-google-fonts/tajawal';
import { useColors } from '@/hooks/useColors';
import { rootRtl } from '@/constants/layout';
import { markFontsReady } from '@/utils/fontReady';

export function FontProvider({ children }: PropsWithChildren) {
  const c = useColors();
  const [loaded, fontError] = useFonts({
    Tajawal_400Regular,
    Tajawal_500Medium,
    Tajawal_700Bold,
    Tajawal_800ExtraBold,
    Tajawal_900Black,
  });
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const ready = loaded || Boolean(fontError) || loadTimedOut;

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLoadTimedOut(true), 8000);
    return () => clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    if (loaded) applyGlobalTypography();
    // Keep the app usable with the system fallback if the bundled font cannot load.
    markFontsReady();
  }, [loaded, ready]);

  if (!ready) {
    return (
      <View style={[{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.background }, rootRtl]}>
        <ActivityIndicator color={c.accent} size="large" />
        <Text style={{ marginTop: 12, fontFamily: fonts.medium, color: c.textMuted }}>
          جاري تحميل الخط…
        </Text>
      </View>
    );
  }

  return <>{children}</>;
}

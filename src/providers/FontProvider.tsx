import React, { PropsWithChildren, useEffect, useState } from 'react';
import { Platform, View, ActivityIndicator } from 'react-native';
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
  const [loaded] = useFonts({
    Tajawal_400Regular,
    Tajawal_500Medium,
    Tajawal_700Bold,
    Tajawal_800ExtraBold,
    Tajawal_900Black,
  });

  const [timedOut, setTimedOut] = useState(Platform.OS === 'web');

  useEffect(() => {
    if (loaded || timedOut) return;
    const t = setTimeout(() => setTimedOut(true), 2000);
    return () => clearTimeout(t);
  }, [loaded, timedOut]);

  useEffect(() => {
    if (loaded) {
      applyGlobalTypography();
      markFontsReady();
    }
  }, [loaded]);

  if (!loaded && !timedOut) {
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

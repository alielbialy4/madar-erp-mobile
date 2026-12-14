import { useMemo } from 'react';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { isRtl } from '@/utils/rtl';
import { useColors } from '@/hooks/useColors';

/** Shared stack options — back gesture follows app reading direction. */
export const rtlStackScreenOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: isRtl ? 'slide_from_left' : 'slide_from_right',
  gestureEnabled: true,
  fullScreenGestureEnabled: true,
  gestureDirection: 'horizontal',
};

/**
 * Theme-aware stack screen options that prevent white flashes during push/pop
 * transitions in both Light and Deep Navy Dark Mode.
 */
export function useRtlStackScreenOptions(): NativeStackNavigationOptions {
  const c = useColors();
  return useMemo(
    () => ({
      ...rtlStackScreenOptions,
      contentStyle: { backgroundColor: c.canvas },
    }),
    [c.canvas],
  );
}

import React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { elevation } from '@/constants/elevation';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { haptics } from '@/utils/haptics';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  fullWidth?: boolean;
  style?: ViewStyle;
};

/**
 * MADAR SIGNATURE Segmented Control
 * Prevents giant 1000px stretched bars on tablets when `fullWidth` is false,
 * and allows multi-word French/Arabic labels to fit cleanly without premature clipping.
 */
export function AppSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  fullWidth = true,
  style,
}: Props<T>) {
  const c = useColors();
  const s = useSurface();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.track,
        {
          backgroundColor: s.isDark ? c.surfaceSignature : c.surfaceSecondary,
          borderColor: s.isDark ? c.surfaceNavyBorder : c.border,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => {
              if (!active) haptics.selection();
              onChange(opt.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.segment,
              fullWidth && styles.segmentFlex,
              {
                backgroundColor: active
                  ? c.primary
                  : pressed
                    ? s.pressedBg
                    : 'transparent',
                borderColor: active ? c.primary : 'transparent',
              },
              active ? elevation(c, 'sm') : undefined,
            ]}
          >
            <AppText
              style={{
                fontSize: typography.controlLabel,
                lineHeight: 18,
                fontFamily: active ? fonts.bold : fonts.medium,
                fontWeight: active ? '700' : '600',
                color: active
                  ? c.primaryForeground
                  : s.isDark
                    ? c.surfaceNavySecondaryFg
                    : c.textSecondary,
                textAlign: 'center',
              }}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    ...flexRow,
    borderRadius: radius.control,
    padding: 3,
    borderWidth: 1,
    gap: 3,
  },
  segment: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.sm + 1,
    minHeight: 38,
    borderWidth: 1,
  },
  segmentFlex: {
    flex: 1,
    minWidth: 0,
  },
});

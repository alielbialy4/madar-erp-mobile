import React, { useEffect } from 'react';
import { Platform, Pressable, Switch, type SwitchProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useColors } from '@/hooks/useColors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { motion } from '@/constants/motion';
import { shadows } from '@/constants/spacing';
import { haptics } from '@/utils/haptics';

type Props = Pick<
  SwitchProps,
  'value' | 'onValueChange' | 'disabled' | 'trackColor' | 'thumbColor' | 'accessibilityLabel'
> & {
  /** Set true when an outer interactive SwitchRow already owns `role="switch"` */
  decorative?: boolean;
};

/**
 * MADAR SIGNATURE Switch
 * Preserves native Switch on iOS/Android and renders an RTL-safe Reanimated thumb glide on Web.
 */
export function AppSwitch({
  value = false,
  onValueChange,
  disabled = false,
  trackColor,
  thumbColor,
  accessibilityLabel,
  decorative = false,
}: Props) {
  const c = useColors();
  const reducedMotion = useReducedMotion();
  const checked = Boolean(value);
  const progress = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      progress.value = checked ? 1 : 0;
    } else {
      progress.value = withSpring(checked ? 1 : 0, motion.reanimatedSpring.tactile);
    }
  }, [checked, progress, reducedMotion]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.96 + progress.value * 0.04 }],
  }));

  if (Platform.OS !== 'web') {
    return (
      <Switch
        value={checked}
        onValueChange={(next) => {
          haptics.selection();
          onValueChange?.(next);
        }}
        disabled={disabled}
        trackColor={trackColor ?? { false: c.borderStrong, true: c.accent }}
        thumbColor={thumbColor ?? c.onPrimary}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }

  const activeBg = trackColor?.true ?? c.accent;
  const inactiveBg = trackColor?.false ?? c.borderStrong;
  const thumbBg = thumbColor ?? c.onPrimary;

  return (
    <Pressable
      hitSlop={8}
      onPress={
        decorative
          ? undefined
          : () => {
              if (!disabled) {
                haptics.selection();
                onValueChange?.(!checked);
              }
            }
      }
      disabled={disabled || decorative}
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'switch'}
      accessibilityLabel={decorative ? undefined : accessibilityLabel}
      accessibilityState={decorative ? undefined : { checked, disabled: Boolean(disabled) }}
      {...(decorative
        ? ({ 'aria-hidden': true, tabIndex: -1 } as Record<string, unknown>)
        : ({ 'aria-checked': checked } as Record<string, unknown>))}
      style={({ pressed }) => ({
        width: 48,
        height: 28,
        borderRadius: 14,
        padding: 3,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: checked ? 'flex-end' : 'flex-start',
        backgroundColor: checked ? activeBg : inactiveBg,
        opacity: disabled ? 0.48 : pressed ? 0.9 : 1,
      })}
    >
      <Animated.View
        style={[
          {
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: thumbBg,
            ...shadows.sm,
          },
          thumbStyle,
        ]}
      />
    </Pressable>
  );
}

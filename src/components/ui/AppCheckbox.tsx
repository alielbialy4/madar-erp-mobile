import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';
import { useColors } from '@/hooks/useColors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { motion } from '@/constants/motion';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { haptics } from '@/utils/haptics';

export type AppCheckboxProps = {
  checked: boolean;
  indeterminate?: boolean;
  onChange?: (next: boolean) => void;
  label?: string;
  hint?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: ViewStyle;
};

/**
 * MADAR SIGNATURE Checkbox
 * Supports checked, unchecked, and indeterminate states with RTL-aware layout and >=44pt touch target.
 */
export function AppCheckbox({
  checked,
  indeterminate = false,
  onChange,
  label,
  hint,
  disabled = false,
  accessibilityLabel,
  style,
}: AppCheckboxProps) {
  const c = useColors();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const active = checked || indeterminate;

  const animatedBoxStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = useCallback(() => {
    if (!disabled && !reducedMotion) {
      scale.value = withTiming(0.92, { duration: motion.duration.instant });
    }
  }, [disabled, reducedMotion, scale]);

  const handlePressOut = useCallback(() => {
    if (!reducedMotion) {
      scale.value = withSpring(1, motion.reanimatedSpring.tactile);
    } else {
      scale.value = 1;
    }
  }, [reducedMotion, scale]);

  const handlePress = useCallback(() => {
    if (disabled || !onChange) return;
    haptics.selection();
    onChange(indeterminate ? true : !checked);
  }, [checked, disabled, indeterminate, onChange]);

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{
        checked: indeterminate ? 'mixed' : checked,
        disabled,
      }}
      style={[styles.row, { opacity: disabled ? 0.5 : 1 }, style]}
    >
      <Animated.View
        style={[
          styles.box,
          {
            backgroundColor: active ? c.accent : c.surface,
            borderColor: active ? c.accent : c.borderStrong,
          },
          animatedBoxStyle,
        ]}
      >
        {indeterminate ? (
          <AppIcon name="minus" size={14} color={c.onPrimary} weight="bold" />
        ) : checked ? (
          <AppIcon name="check" size={14} color={c.onPrimary} weight="bold" />
        ) : null}
      </Animated.View>
      {label || hint ? (
        <View style={styles.copy}>
          {label ? (
            <AppText style={[styles.label, { color: c.text }]}>{label}</AppText>
          ) : null}
          {hint ? (
            <AppText style={[styles.hint, { color: c.textMuted }]}>{hint}</AppText>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm + 2,
    minHeight: 40,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  label: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    lineHeight: 20,
  },
  hint: {
    ...textStart,
    fontFamily: fonts.regular,
    fontSize: typography.helper,
    lineHeight: 17,
  },
});

import React, { PropsWithChildren, useCallback } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { AppIcon } from './AppIcon';
import { useColors } from '@/hooks/useColors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { elevation } from '@/constants/elevation';
import { motion } from '@/constants/motion';
import { radius, spacing } from '@/constants/spacing';
import { haptics } from '@/utils/haptics';

export type CardVariant = 'default' | 'flat' | 'elevated' | 'signature' | 'selectable';

type Props = PropsWithChildren<{
  style?: ViewStyle;
  padded?: boolean;
  onPress?: () => void;
  elevated?: boolean;
  selected?: boolean;
  variant?: CardVariant;
  accessibilityLabel?: string;
}>;

export function AppCard({
  children,
  style,
  padded = true,
  onPress,
  elevated = false,
  selected = false,
  variant = 'default',
  accessibilityLabel,
}: Props) {
  const c = useColors();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = useCallback(() => {
    if (onPress && !reducedMotion) {
      scale.value = withTiming(motion.scale.cardPress, { duration: motion.duration.instant });
    }
  }, [onPress, reducedMotion, scale]);

  const handlePressOut = useCallback(() => {
    if (!reducedMotion) {
      scale.value = withSpring(1, motion.reanimatedSpring.tactile);
    } else {
      scale.value = 1;
    }
  }, [reducedMotion, scale]);

  const handlePress = useCallback(() => {
    if (!onPress) return;
    if (variant === 'selectable') haptics.selection();
    onPress();
  }, [onPress, variant]);

  const isSignature = variant === 'signature';
  const isSelectable = variant === 'selectable';
  const isFlat = variant === 'flat';
  const isElevated = elevated || variant === 'elevated';

  const bg = isSignature
    ? c.surfaceSignature
    : isSelectable && selected
      ? c.selectedSurface
      : isFlat
        ? c.surfaceSecondary
        : isElevated
          ? c.surfaceElevated
          : c.surface;

  const borderColor = isSignature
    ? c.surfaceSignatureBorder
    : isSelectable && selected
      ? c.selectedBorder
      : isElevated
        ? c.border
        : c.borderSubtle;

  const shadowStyle = isFlat
    ? undefined
    : elevation(c, isSignature ? 'md' : isElevated ? 'md' : 'sm');

  const cardStyle = [
    {
      backgroundColor: bg,
      borderWidth: isSelectable && selected ? 1.5 : 1,
      borderColor,
      borderRadius: isSignature ? radius.feature : radius.card,
      padding: padded ? spacing.cardPadding : 0,
      overflow: 'hidden' as const,
      position: 'relative' as const,
    },
    shadowStyle,
  ];

  const selectionIndicator =
    isSelectable ? (
      <View
        pointerEvents="none"
        style={[
          styles.selectBadge,
          {
            backgroundColor: selected ? c.accent : c.surfaceSecondary,
            borderColor: selected ? c.accent : c.borderStrong,
          },
        ]}
      >
        {selected ? <AppIcon name="check" size={12} color={c.onPrimary} weight="bold" /> : null}
      </View>
    ) : null;

  if (onPress) {
    return (
      <Animated.View style={animatedStyle}>
        <Pressable
          onPress={handlePress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          accessibilityRole={isSelectable ? 'checkbox' : 'button'}
          accessibilityLabel={accessibilityLabel}
          accessibilityState={isSelectable ? { checked: selected, selected } : undefined}
          style={({ pressed }) => [
            ...cardStyle,
            pressed && !isSignature && { backgroundColor: isSelectable && selected ? c.selectedSurface : c.pressedSurface },
            style,
          ]}
        >
          {selectionIndicator}
          {children}
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <View style={[...cardStyle, style]}>
      {selectionIndicator}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  selectBadge: {
    position: 'absolute',
    top: spacing.md,
    end: spacing.md,
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
});

import React, { PropsWithChildren, useCallback } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { AppIcon } from './AppIcon';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider, type SurfaceTier } from '@/providers/SurfaceContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { elevation } from '@/constants/elevation';
import { motion } from '@/constants/motion';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { haptics } from '@/utils/haptics';

export type CardVariant =
  | 'default'
  | 'navy'
  | 'navyElevated'
  | 'signature'
  | 'light'
  | 'flat'
  | 'elevated'
  | 'selectable';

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
  const isNavy = variant === 'navy';
  const isNavyElevated = variant === 'navyElevated';
  const isSelectable = variant === 'selectable';
  const isFlat = variant === 'flat';
  const isElevated = elevated || variant === 'elevated';

  const bg = isSignature
    ? c.surfaceSignature
    : isNavy
      ? c.surfaceNavy
      : isNavyElevated
        ? c.surfaceNavyElevated
        : isSelectable && selected
          ? c.selectedSurface
          : isFlat
            ? c.surfaceSecondary
            : isElevated
              ? c.surfaceElevated
              : c.surface;

  const borderColor = isSignature
    ? c.surfaceSignatureBorder
    : isNavy || isNavyElevated
      ? c.surfaceNavyBorder
      : isSelectable && selected
        ? c.selectedBorder
        : isElevated
          ? c.border
          : c.borderSubtle;

  const surfaceTier: SurfaceTier = isSignature
    ? 'signature'
    : isNavy
      ? 'navy'
      : isNavyElevated
        ? 'navyElevated'
        : isFlat
          ? 'lightSubtle'
          : 'light';

  const shadowStyle = isFlat
    ? undefined
    : elevation(c, isSignature || isNavy || isNavyElevated ? 'md' : isElevated ? 'md' : 'sm');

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
            backgroundColor: selected ? c.primary : c.surfaceSecondary,
            borderColor: selected ? c.primary : c.borderStrong,
          },
        ]}
      >
        {selected ? <AppIcon name="check" size={12} color={c.primaryForeground} weight="bold" /> : null}
      </View>
    ) : null;

  const innerContent = (
    <SurfaceProvider tier={surfaceTier}>
      {isSelectable ? (
        <View style={styles.selectableRow}>
          <View style={styles.selectableContent}>{children}</View>
          {selectionIndicator}
        </View>
      ) : (
        children
      )}
    </SurfaceProvider>
  );

  const pressedCardBg = isSignature
    ? c.surfaceNavy
    : isNavy
      ? c.surfaceNavyElevated
      : isNavyElevated
        ? c.surfaceNavyPressed
        : isSelectable && selected
          ? c.selectedSurface
          : c.pressedSurface;

  if (onPress) {
    const a11yExtra = isSelectable ? ({ 'aria-checked': selected } as Record<string, unknown>) : {};
    return (
      <Animated.View style={animatedStyle}>
        <Pressable
          onPress={handlePress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          accessibilityRole={isSelectable ? 'checkbox' : 'button'}
          accessibilityLabel={accessibilityLabel}
          accessibilityState={isSelectable ? { checked: selected, selected } : undefined}
          {...a11yExtra}
          style={({ pressed }) => [
            ...cardStyle,
            pressed && { backgroundColor: pressedCardBg },
            style,
          ]}
        >
          {innerContent}
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <View style={[...cardStyle, style]}>
      {innerContent}
    </View>
  );
}

const styles = StyleSheet.create({
  selectableRow: {
    ...flexRow,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm + 2,
  },
  selectableContent: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  selectBadge: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
});

import React, { useCallback } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import type MaterialIcons from '@expo/vector-icons/MaterialIcons';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { AppIcon, type IconWeight } from './AppIcon';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { motion } from '@/constants/motion';
import { controlHeight, radius } from '@/constants/spacing';
import { haptics } from '@/utils/haptics';

type Props = {
  icon: keyof typeof MaterialIcons.glyphMap | string;
  onPress?: () => void;
  disabled?: boolean;
  size?: number;
  color?: string;
  weight?: IconWeight;
  variant?: 'default' | 'secondary' | 'primary' | 'solidPrimary' | 'danger' | 'ghost';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function AppIconButton({
  icon,
  onPress,
  disabled,
  size = 20,
  color,
  weight = 'regular',
  variant = 'default',
  accessibilityLabel,
  style,
}: Props) {
  const c = useColors();
  const s = useSurface();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = useCallback(() => {
    if (!disabled && !reducedMotion) {
      scale.value = withTiming(motion.scale.iconPress, { duration: motion.duration.instant });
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
    if (disabled || !onPress) return;
    haptics.selection();
    onPress();
  }, [disabled, onPress]);

  const iconColor =
    color ??
    (variant === 'solidPrimary'
      ? c.primaryForeground
      : variant === 'secondary'
        ? s.actionSecondaryFg
        : variant === 'primary'
          ? s.iconAccent
          : variant === 'danger'
            ? s.danger
            : s.iconPrimary);

  const bg =
    variant === 'solidPrimary'
      ? c.primary
      : variant === 'primary'
        ? s.softInfoBg
        : variant === 'danger'
          ? s.softDangerBg
          : variant === 'secondary'
            ? s.actionSecondaryBg
            : variant === 'default'
              ? s.isDark
                ? s.actionSecondaryBg
                : c.surfaceElevated
              : 'transparent';

  const pressedBg =
    variant === 'solidPrimary'
      ? c.primaryPressed
      : variant === 'secondary'
        ? s.actionSecondaryPressed
        : s.pressedBg;

  const border =
    variant === 'solidPrimary' || variant === 'secondary' || variant === 'ghost'
      ? variant === 'secondary' && s.isDark
        ? s.actionSecondaryBorder
        : 'transparent'
      : variant === 'primary'
        ? s.softInfoBorder
        : variant === 'danger'
          ? s.softDangerBorder
          : s.border;

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? String(icon)}
        accessibilityState={{ disabled: Boolean(disabled) }}
        disabled={disabled}
        hitSlop={4}
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={({ pressed }) => [
          {
            width: controlHeight.icon,
            height: controlHeight.icon,
            borderRadius: radius.button,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed && !disabled ? pressedBg : bg,
            borderWidth: border === 'transparent' ? 0 : 1,
            borderColor: border,
            opacity: disabled ? 0.45 : 1,
          },
          style,
        ]}
      >
        <AppIcon name={String(icon)} size={size} color={iconColor} weight={weight} />
      </Pressable>
    </Animated.View>
  );
}

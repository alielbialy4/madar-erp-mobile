import React, { useCallback } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { elevation } from '@/constants/elevation';
import { motion } from '@/constants/motion';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { chevronForwardIcon } from '@/utils/rtl';
import { AppText } from './AppText';
import { AppBadge } from './AppBadge';
import { AppIcon } from './AppIcon';
import { haptics } from '@/utils/haptics';

type Props = {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  iconColor?: string;
  iconBg?: string;
  badge?: string;
  badgeTone?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  onPress?: () => void;
  disabled?: boolean;
};

export function ModuleCard({
  title,
  subtitle,
  icon,
  iconBg,
  badge,
  badgeTone,
  onPress,
  disabled,
}: Props) {
  const c = useColors();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = useCallback(() => {
    if (onPress && !disabled && !reducedMotion) {
      scale.value = withTiming(motion.scale.buttonPress, { duration: motion.duration.instant });
    }
  }, [disabled, onPress, reducedMotion, scale]);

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

  const renderCard = (pressed = false) => (
    <SurfaceProvider tier="light">
      <View
        style={[
          {
            backgroundColor: disabled ? c.surfaceSecondary : pressed ? c.pressedSurface : c.surface,
            borderRadius: radius.card,
            borderWidth: 1,
            borderColor: pressed ? c.selectedBorder : c.borderSubtle,
            padding: spacing.lg,
            gap: spacing.md,
            flex: 1,
            minHeight: 106,
            opacity: disabled ? 0.56 : 1,
            justifyContent: 'space-between',
          },
          !disabled ? elevation(c, 'sm') : undefined,
        ]}
      >
        <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: radius.control,
              backgroundColor: iconBg ?? c.selectedSurface,
              borderWidth: 1,
              borderColor: iconBg ? 'transparent' : c.softPrimaryBorder,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </View>
          {badge ? (
            <AppBadge label={badge} tone={badgeTone ?? 'neutral'} />
          ) : onPress && !disabled ? (
            <AppIcon name={chevronForwardIcon()} size={16} color={c.textCaption} weight="bold" />
          ) : null}
        </View>
        <View style={{ gap: 3 }}>
          <AppText
            style={{
              color: c.text,
              fontSize: typography.cardTitle,
              lineHeight: 22,
              fontFamily: fonts.bold,
              fontWeight: '700',
              ...textStart,
            }}
            numberOfLines={1}
          >
            {title}
          </AppText>
          {subtitle ? (
            <AppText
              style={{
                color: c.textMuted,
                fontSize: typography.caption,
                fontFamily: fonts.regular,
                ...textStart,
                lineHeight: 18,
              }}
              numberOfLines={2}
            >
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </View>
    </SurfaceProvider>
  );

  if (onPress && !disabled) {
    return (
      <Animated.View style={[{ flex: 1 }, animatedStyle]}>
        <Pressable onPress={handlePress} onPressIn={handlePressIn} onPressOut={handlePressOut} accessibilityRole="button">
          {({ pressed }) => renderCard(pressed)}
        </Pressable>
      </Animated.View>
    );
  }

  return <View style={{ flex: 1 }}>{renderCard(false)}</View>;
}

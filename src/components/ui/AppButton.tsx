import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { appWritingDirection } from '@/constants/layout';

type Variant = 'primary' | 'secondary' | 'danger' | 'dangerGhost' | 'ghost' | 'outline' | 'success';
type Size = 'sm' | 'default' | 'lg' | 'xl';

type Props = {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: Variant;
  size?: Size;
  style?: ViewStyle;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  accessibilityLabel?: string;
};

export function AppButton({
  title,
  onPress,
  disabled,
  loading,
  variant = 'primary',
  size = 'default',
  style,
  fullWidth,
  icon,
  accessibilityLabel,
}: Props) {
  const c = useColors();
  const [scale] = useState(() => new Animated.Value(1));
  const isDisabled = Boolean(disabled || loading);

  const handlePressIn = useCallback(() => {
    if (!isDisabled) {
      Animated.spring(scale, { toValue: 0.985, friction: 8, tension: 260, useNativeDriver: true }).start();
    }
  }, [isDisabled, scale]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scale, { toValue: 1, friction: 7, tension: 200, useNativeDriver: true }).start();
  }, [scale]);

  const backgroundColor =
    variant === 'primary'
      ? c.primary
      : variant === 'danger'
        ? c.danger
        : variant === 'success'
          ? c.success
          : variant === 'secondary'
            ? c.surfaceMuted
            : variant === 'outline'
              ? c.surface
              : variant === 'dangerGhost'
                ? c.softDanger
                : 'transparent';

  const pressedBackgroundColor =
    variant === 'primary'
      ? c.primaryPressed
      : variant === 'secondary'
        ? c.surfaceElement
        : variant === 'outline' || variant === 'ghost'
          ? c.surfaceMuted
          : backgroundColor;

  const foregroundColor =
    variant === 'primary'
      ? c.primaryForeground
      : variant === 'danger' || variant === 'success'
        ? c.onPrimary
        : variant === 'dangerGhost'
          ? c.danger
          : variant === 'ghost'
            ? c.accent
            : c.text;

  const borderColor =
    variant === 'outline' || variant === 'secondary'
      ? c.border
      : variant === 'dangerGhost'
        ? c.softDangerBorder
        : 'transparent';

  const hasShadow = !isDisabled && (variant === 'primary' || variant === 'danger' || variant === 'success' || variant === 'outline');
  const minHeight = size === 'sm' ? 36 : size === 'lg' ? 46 : size === 'xl' ? 50 : controlHeight.button;
  const horizontalPadding = size === 'sm' ? spacing.md : size === 'lg' ? spacing.xl : size === 'xl' ? spacing.xxl : spacing.lg;
  const titleSize = size === 'sm' ? typography.controlLabel : size === 'xl' ? typography.cardTitle : typography.controlLabel + 0.5;

  return (
    <Animated.View style={[{ transform: [{ scale }] }, fullWidth && styles.fullWidth]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
        onPress={isDisabled ? undefined : onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={({ pressed }) => [
          styles.button,
          hasShadow ? elevation(c, 'sm') : undefined,
          {
            minHeight,
            paddingHorizontal: horizontalPadding,
            backgroundColor: pressed && !isDisabled ? pressedBackgroundColor : backgroundColor,
            borderColor,
            opacity: isDisabled ? 0.5 : pressed ? 0.92 : 1,
          },
          fullWidth && styles.fullWidth,
          style,
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={foregroundColor} />
        ) : (
          <>
            {icon}
            <AppText style={[styles.label, { color: foregroundColor, fontSize: titleSize }]} numberOfLines={1}>
              {title}
            </AppText>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    borderWidth: 1,
    gap: spacing.xs + 2,
  },
  fullWidth: { width: '100%' },
  label: {
    fontFamily: fonts.bold,
    fontWeight: '700',
    writingDirection: appWritingDirection,
    textAlign: 'center',
  },
});

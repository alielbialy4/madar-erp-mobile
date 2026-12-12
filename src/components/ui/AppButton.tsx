import React, { useCallback, useRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';
import { tu } from '@/i18n/tu';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { elevation } from '@/constants/elevation';
import { motion } from '@/constants/motion';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { appWritingDirection } from '@/constants/layout';
import { haptics } from '@/utils/haptics';

export type ButtonVariant =
  | 'primary'
  | 'accent'
  | 'secondary'
  | 'danger'
  | 'dangerGhost'
  | 'ghost'
  | 'outline'
  | 'success';

export type ButtonSize = 'sm' | 'default' | 'lg' | 'xl';

type Props = {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  style?: ViewStyle;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  leftIcon?: string;
  rightIcon?: string;
  accessibilityLabel?: string;
  /** Allow rapid consecutive taps (e.g. POS quantity incrementers); defaults to false to guard financial mutations */
  allowRapidPress?: boolean;
};

/**
 * MADAR SIGNATURE Solid Button System
 * - Strong solid fills for Primary, Accent, Secondary, Destructive, and Success actions.
 * - Zero width/layout jump when transitioning into/out of `loading` state.
 * - Built-in rapid double-tap lock (`260ms`) to prevent accidental duplicate submissions.
 * - UI-thread Reanimated press response + Web-safe rate-limited haptics.
 */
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
  trailingIcon,
  leftIcon,
  rightIcon,
  accessibilityLabel,
  allowRapidPress = false,
}: Props) {
  const c = useColors();
  const s = useSurface();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const lastPressAtRef = useRef(0);
  const isDisabled = Boolean(disabled || loading);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = useCallback(() => {
    if (!isDisabled && !reducedMotion) {
      scale.value = withTiming(motion.scale.buttonPress, { duration: motion.duration.instant });
    }
  }, [isDisabled, reducedMotion, scale]);

  const handlePressOut = useCallback(() => {
    if (!reducedMotion) {
      scale.value = withSpring(1, motion.reanimatedSpring.tactile);
    } else {
      scale.value = 1;
    }
  }, [reducedMotion, scale]);

  const handlePress = useCallback(() => {
    if (isDisabled || !onPress) return;
    if (!allowRapidPress) {
      const now = Date.now();
      if (now - lastPressAtRef.current < 260) return;
      lastPressAtRef.current = now;
    }
    if (variant === 'primary' || variant === 'accent' || variant === 'danger' || variant === 'success') {
      haptics.confirm();
    } else {
      haptics.selection();
    }
    onPress();
  }, [allowRapidPress, isDisabled, onPress, variant]);

  const isSolidVariant =
    variant === 'primary' ||
    variant === 'accent' ||
    variant === 'danger' ||
    variant === 'success' ||
    variant === 'secondary';

  const backgroundColor =
    disabled && !loading
      ? variant === 'ghost' || variant === 'dangerGhost'
        ? 'transparent'
        : s.isDark
          ? c.surfaceNavyElevated
          : c.disabledBg
      : loading && isSolidVariant
        ? variant === 'danger'
          ? c.solidDanger
          : variant === 'success'
            ? c.solidSuccess
            : variant === 'secondary'
              ? s.actionSecondaryBg
              : c.primary
        : variant === 'primary' || variant === 'accent'
          ? c.primary
          : variant === 'danger'
            ? c.solidDanger
            : variant === 'success'
              ? c.solidSuccess
              : variant === 'secondary'
                ? s.actionSecondaryBg
                : variant === 'outline'
                  ? s.isDark
                    ? s.actionSecondaryBg
                    : c.surfaceElevated
                  : variant === 'dangerGhost'
                    ? s.softDangerBg
                    : 'transparent';

  const pressedBackgroundColor =
    variant === 'primary' || variant === 'accent'
      ? c.primaryPressed
      : variant === 'secondary'
        ? s.actionSecondaryPressed
        : variant === 'outline'
          ? s.pressedBg
          : variant === 'ghost'
            ? s.isDark
              ? c.surfaceNavyElevated
              : c.softPrimary
            : variant === 'dangerGhost'
              ? s.softDangerBg
              : backgroundColor;

  const foregroundColor =
    disabled && !loading
      ? s.isDark
        ? c.surfaceNavyMutedFg
        : c.disabledFg
      : variant === 'primary' || variant === 'accent' || variant === 'danger' || variant === 'success'
        ? c.primaryForeground
        : variant === 'secondary'
          ? s.actionSecondaryFg
          : variant === 'dangerGhost'
            ? s.danger
            : variant === 'ghost'
              ? s.iconAccent
              : s.text;

  const borderColor =
    disabled && !loading && variant !== 'ghost'
      ? s.divider
      : variant === 'outline'
        ? s.isDark
          ? s.actionSecondaryBorder
          : c.borderStrong
        : variant === 'secondary' && s.isDark
          ? s.actionSecondaryBorder
          : variant === 'dangerGhost'
            ? s.softDangerBorder
            : 'transparent';

  const hasShadow =
    !isDisabled &&
    (variant === 'primary' ||
      variant === 'accent' ||
      variant === 'danger' ||
      variant === 'success' ||
      variant === 'outline');

  const minHeight =
    size === 'sm'
      ? controlHeight.buttonSm
      : size === 'lg'
        ? controlHeight.buttonLg
        : size === 'xl'
          ? controlHeight.buttonXl
          : controlHeight.button;

  const horizontalPadding =
    size === 'sm'
      ? spacing.md + 2
      : size === 'lg'
        ? spacing.xl
        : size === 'xl'
          ? spacing.xxl
          : spacing.lg + 2;

  const titleSize =
    size === 'sm'
      ? typography.controlLabel
      : size === 'xl'
        ? typography.sectionTitle
        : typography.buttonLabel;

  const flatStyle = StyleSheet.flatten(style);
  const outerLayoutStyle: ViewStyle | undefined = flatStyle
    ? {
        ...(flatStyle.flex !== undefined
          ? flatStyle.flex === 0
            ? { flexGrow: 0, flexShrink: 0 }
            : { flex: flatStyle.flex }
          : {}),
        ...(flatStyle.flexGrow !== undefined ? { flexGrow: flatStyle.flexGrow } : {}),
        ...(flatStyle.flexShrink !== undefined ? { flexShrink: flatStyle.flexShrink } : {}),
        ...(flatStyle.flexBasis !== undefined ? { flexBasis: flatStyle.flexBasis } : {}),
        ...(flatStyle.width !== undefined ? { width: flatStyle.width } : {}),
        ...(flatStyle.minWidth !== undefined ? { minWidth: flatStyle.minWidth } : {}),
        ...(flatStyle.maxWidth !== undefined ? { maxWidth: flatStyle.maxWidth } : {}),
        ...(flatStyle.alignSelf !== undefined ? { alignSelf: flatStyle.alignSelf } : {}),
        ...(flatStyle.margin !== undefined ? { margin: flatStyle.margin } : {}),
        ...(flatStyle.marginTop !== undefined ? { marginTop: flatStyle.marginTop } : {}),
        ...(flatStyle.marginBottom !== undefined ? { marginBottom: flatStyle.marginBottom } : {}),
        ...(flatStyle.marginLeft !== undefined ? { marginLeft: flatStyle.marginLeft } : {}),
        ...(flatStyle.marginRight !== undefined ? { marginRight: flatStyle.marginRight } : {}),
        ...(flatStyle.marginStart !== undefined ? { marginStart: flatStyle.marginStart } : {}),
        ...(flatStyle.marginEnd !== undefined ? { marginEnd: flatStyle.marginEnd } : {}),
        ...(flatStyle.marginHorizontal !== undefined ? { marginHorizontal: flatStyle.marginHorizontal } : {}),
        ...(flatStyle.marginVertical !== undefined ? { marginVertical: flatStyle.marginVertical } : {}),
      }
    : undefined;
  const shouldFillWrapperWidth = Boolean(
    fullWidth ||
      (typeof flatStyle?.flex === 'number' && flatStyle.flex > 0) ||
      (typeof flatStyle?.flexGrow === 'number' && flatStyle.flexGrow > 0) ||
      flatStyle?.width !== undefined,
  );
  const innerVisualStyle: ViewStyle | undefined = flatStyle
    ? (() => {
        const {
          flex: _flex,
          flexGrow: _fg,
          flexShrink: _fs,
          flexBasis: _fb,
          width: _w,
          alignSelf: _as,
          margin: _m,
          marginTop: _mt,
          marginBottom: _mb,
          marginLeft: _ml,
          marginRight: _mr,
          marginStart: _ms,
          marginEnd: _me,
          marginHorizontal: _mh,
          marginVertical: _mv,
          ...rest
        } = flatStyle;
        return rest;
      })()
    : undefined;

  return (
    <Animated.View style={[animatedStyle, fullWidth && styles.fullWidth, outerLayoutStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tu(accessibilityLabel ?? title)}
        accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
        disabled={isDisabled}
        hitSlop={size === 'sm' ? 5 : 0}
        onPress={isDisabled ? undefined : handlePress}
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
            borderWidth: borderColor === 'transparent' ? 0 : 1,
            opacity: pressed && !isDisabled ? 0.94 : 1,
          },
          shouldFillWrapperWidth && styles.fullWidth,
          innerVisualStyle,
        ]}
      >
        <View style={[styles.contentRow, loading && styles.contentHidden]}>
          {icon ?? (leftIcon ? <AppIcon name={leftIcon} size={size === 'sm' ? 15 : 17} color={foregroundColor} /> : null)}
          <AppText style={[styles.label, { color: foregroundColor, fontSize: titleSize }]} numberOfLines={1}>
            {title}
          </AppText>
          {trailingIcon ?? (rightIcon ? <AppIcon name={rightIcon} size={size === 'sm' ? 15 : 17} color={foregroundColor} /> : null)}
        </View>
        {loading ? (
          <View style={styles.loaderOverlay} pointerEvents="none">
            <ActivityIndicator size="small" color={foregroundColor} />
          </View>
        ) : null}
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
    position: 'relative',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  contentHidden: {
    opacity: 0,
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: { width: '100%' },
  label: {
    fontFamily: fonts.bold,
    fontWeight: '700',
    writingDirection: appWritingDirection,
    textAlign: 'center',
  },
});

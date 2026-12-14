import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import type { AppColors } from '@/constants/colors';
import { fonts } from '@/constants/fonts';
import { appWritingDirection } from '@/constants/layout';
import { motion } from '@/constants/motion';
import { radius } from '@/constants/spacing';

export type EclipseVariantMode = 'precision_metal' | 'luminous_halo' | 'hybrid';

type Props = {
  c: AppColors;
  label: string;
  icon: string;
  focused: boolean;
  iconSize: number;
  labelSize: number;
  labelLineHeight: number;
  attentionDot?: boolean;
  reducedMotion: boolean;
  slotLeft: number;
  slotWidth: number;
  onPress: () => void;
};

/**
 * Standard Eclipse Halo X destination item.
 * Features an animated active elevated surface plate (replacing the rejected pill),
 * regular -> fill icon weight crossfade without label layout shift, and tactile press compression.
 */
export const EclipseTabItem = React.memo(function EclipseTabItem({
  c,
  label,
  icon,
  focused,
  iconSize,
  labelSize,
  labelLineHeight,
  attentionDot = false,
  reducedMotion,
  slotLeft,
  slotWidth,
  onPress,
}: Props) {
  const pressScale = useSharedValue(1);
  const focusProgress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    cancelAnimation(focusProgress);
    if (reducedMotion) {
      focusProgress.value = focused ? 1 : 0;
    } else {
      focusProgress.value = withTiming(focused ? 1 : 0, {
        duration: motion.duration.eclipseSelect,
      });
    }
  }, [focused, reducedMotion, focusProgress]);

  const containerAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const plateAnimStyle = useAnimatedStyle(() => ({
    opacity: focusProgress.value,
    transform: [{ scale: 0.92 + 0.08 * focusProgress.value }],
  }));

  const activeIconStyle = useAnimatedStyle(() => ({
    opacity: focusProgress.value,
    transform: [{ scale: 0.9 + (motion.scale.eclipseIconActive - 0.9) * focusProgress.value }],
  }));

  const inactiveIconStyle = useAnimatedStyle(() => ({
    opacity: 1 - focusProgress.value,
    transform: [{ scale: 1 - 0.08 * focusProgress.value }],
  }));

  const handlePressIn = () => {
    if (reducedMotion) return;
    pressScale.value = withTiming(motion.scale.eclipseTabPress, {
      duration: motion.duration.eclipsePress,
    });
  };

  const handlePressOut = () => {
    if (reducedMotion) {
      pressScale.value = 1;
      return;
    }
    pressScale.value = withSpring(1, motion.reanimatedSpring.tactile);
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      hitSlop={4}
      style={[
        styles.pressableSlot,
        {
          left: slotLeft,
          width: slotWidth,
        },
      ]}
    >
      <Animated.View style={[styles.slotInner, containerAnimStyle]}>
        <View style={styles.iconBox}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activePlate,
              {
                backgroundColor: c.eclipseActivePlateBg,
                borderColor: c.eclipseActivePlateBorder,
              },
              plateAnimStyle,
            ]}
          />
          <Animated.View pointerEvents="none" style={[styles.iconLayer, inactiveIconStyle]}>
            <AppIcon name={icon} size={iconSize} color={c.dockFgInactive} weight="regular" />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[styles.iconLayer, activeIconStyle]}>
            <AppIcon name={icon} size={iconSize} color={c.dockFgActive} weight="fill" />
          </Animated.View>

          {attentionDot ? (
            <View
              style={[
                styles.attentionDot,
                {
                  backgroundColor: c.solidDanger,
                  borderColor: c.eclipseBodyBg,
                },
              ]}
            />
          ) : null}
        </View>

        <AppText
          style={[
            styles.label,
            {
              color: focused ? c.dockFgActive : c.dockFgInactive,
              fontFamily: focused ? fonts.bold : fonts.medium,
              fontSize: labelSize,
              lineHeight: labelLineHeight,
            },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.82}
        >
          {label}
        </AppText>
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  pressableSlot: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 6,
    borderRadius: radius.control,
  },
  slotInner: {
    width: '100%',
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
  },
  iconBox: {
    width: 44,
    height: 31,
    borderRadius: radius.md + 2,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  activePlate: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.md + 2,
    borderWidth: 1,
  },
  iconLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionDot: {
    position: 'absolute',
    top: 2,
    end: 5,
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
  label: {
    textAlign: 'center',
    writingDirection: appWritingDirection,
    paddingHorizontal: 2,
  },
});

import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { AppColors } from '@/constants/colors';
import { motion } from '@/constants/motion';
import { radius } from '@/constants/spacing';
import type { EclipseSlotMetric } from './eclipseGeometry';

type Props = {
  c: AppColors;
  slots: EclipseSlotMetric[];
  activeKey: string | null;
  deckTop: number;
  indicatorWidth: number;
  reducedMotion: boolean;
  /** Subtle extra luminosity during B/C transitions without idle glow */
  elevatedHighlight?: boolean;
};

/**
 * Coordinated upper-edge luminous indicator.
 * Tracks regular destination slots, stretches subtly mid-flight when gliding between tabs,
 * and retracts smoothly when the elevated central POS control is selected.
 */
export const EclipseEdgeIndicator = React.memo(function EclipseEdgeIndicator({
  c,
  slots,
  activeKey,
  deckTop,
  indicatorWidth,
  reducedMotion,
  elevatedHighlight = false,
}: Props) {
  const activeSlot = slots.find((s) => s.key === activeKey);
  const isSideTabActive = Boolean(activeSlot && !activeSlot.isCenterPos);
  const targetX = activeSlot && !activeSlot.isCenterPos
    ? Math.max(8, activeSlot.centerX - indicatorWidth / 2)
    : 0;

  const translateX = useSharedValue(targetX);
  const opacity = useSharedValue(isSideTabActive ? 1 : 0);
  const stretchScaleX = useSharedValue(1);
  const stretchScaleY = useSharedValue(1);
  const prevWasCenterOrNone = useRef(!isSideTabActive);
  const prevCenterX = useRef(activeSlot?.centerX ?? 0);

  useEffect(() => {
    cancelAnimation(translateX);
    cancelAnimation(opacity);
    cancelAnimation(stretchScaleX);
    cancelAnimation(stretchScaleY);

    if (!isSideTabActive || !activeSlot) {
      if (reducedMotion) {
        opacity.value = 0;
        stretchScaleX.value = 1;
        stretchScaleY.value = 1;
      } else {
        opacity.value = withTiming(0, { duration: motion.duration.fast });
        stretchScaleX.value = withTiming(0.45, { duration: motion.duration.fast });
      }
      prevWasCenterOrNone.current = true;
      return;
    }

    const comingFromPos = prevWasCenterOrNone.current;
    const distance = Math.abs(activeSlot.centerX - prevCenterX.current);
    prevWasCenterOrNone.current = false;
    prevCenterX.current = activeSlot.centerX;

    if (reducedMotion) {
      translateX.value = targetX;
      opacity.value = 1;
      stretchScaleX.value = 1;
      stretchScaleY.value = 1;
      return;
    }

    if (comingFromPos) {
      translateX.value = targetX;
      stretchScaleX.value = 0.45;
      opacity.value = withTiming(1, { duration: motion.duration.fast });
      stretchScaleX.value = withSpring(1, motion.reanimatedSpring.dock);
      stretchScaleY.value = 1;
      return;
    }

    opacity.value = withTiming(1, { duration: motion.duration.instant });
    translateX.value = withSpring(targetX, motion.reanimatedSpring.dock);

    if (distance > 12) {
      const half = Math.round(motion.duration.eclipseIndicatorMorph * 0.44);
      const settle = Math.round(motion.duration.eclipseIndicatorMorph * 0.56);
      stretchScaleX.value = withSequence(
        withTiming(1.38, { duration: half }),
        withSpring(1, { ...motion.reanimatedSpring.dock, velocity: 0 }),
      );
      stretchScaleY.value = withSequence(
        withTiming(0.84, { duration: half }),
        withTiming(1, { duration: settle }),
      );
    } else {
      stretchScaleX.value = 1;
      stretchScaleY.value = 1;
    }
  }, [activeSlot, isSideTabActive, reducedMotion, targetX, opacity, stretchScaleX, stretchScaleY, translateX]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: translateX.value },
      { scaleX: stretchScaleX.value },
      { scaleY: stretchScaleY.value },
    ],
  }));

  return (
    <View
      pointerEvents="none"
      style={[
        styles.track,
        {
          top: deckTop - 1,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.indicatorShell,
          {
            width: indicatorWidth,
          },
          animStyle,
        ]}
      >
        <View
          style={[
            styles.auraBar,
            {
              backgroundColor: c.eclipseEdgeIndicator,
              opacity: elevatedHighlight ? 0.52 : 0.34,
            },
          ]}
        />
        <View
          style={[
            styles.coreBar,
            {
              backgroundColor: c.eclipseEdgeIndicatorCore,
              borderColor: c.eclipseEdgeIndicator,
            },
          ]}
        />
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 6,
    zIndex: 8,
  },
  indicatorShell: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  auraBar: {
    position: 'absolute',
    width: '100%',
    height: 4.5,
    borderRadius: radius.pill,
  },
  coreBar: {
    width: '74%',
    height: 2.5,
    borderRadius: radius.pill,
    borderWidth: 0.5,
  },
});

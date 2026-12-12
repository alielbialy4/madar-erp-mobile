import React, { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useColors } from '@/hooks/useColors';
import { useSurface, SurfaceProvider } from '@/providers/SurfaceContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { motion } from '@/constants/motion';
import { radius, spacing } from '@/constants/spacing';

type Props = {
  width?: number | `${number}%`;
  height?: number;
  style?: ViewStyle;
  rounded?: boolean;
};

export function AppSkeleton({ width = '100%', height = 16, style, rounded }: Props) {
  const s = useSurface();
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(reducedMotion ? 0.85 : 0.52);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(opacity);
      opacity.value = 0.85;
      return;
    }
    opacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: Math.round(motion.duration.shimmer / 2) }),
        withTiming(0.52, { duration: Math.round(motion.duration.shimmer / 2) }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(opacity);
  }, [opacity, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        styles.base,
        { backgroundColor: s.skeletonBase },
        rounded ? styles.rounded : undefined,
        { width, height },
        animatedStyle,
        style,
      ]}
    />
  );
}

export function AppSkeletonCard({ tone = 'light' }: { tone?: 'navy' | 'light' } = {}) {
  const c = useColors();
  const isNavy = tone === 'navy';

  return (
    <SurfaceProvider tier={isNavy ? 'navy' : 'light'}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: isNavy ? c.surfaceNavy : c.surface,
            borderColor: isNavy ? c.surfaceNavyBorder : c.borderSubtle,
          },
        ]}
      >
        <View style={styles.cardHeader}>
          <AppSkeleton height={13} width="38%" />
          <AppSkeleton height={22} width={56} rounded />
        </View>
        <AppSkeleton height={26} width="62%" />
        <AppSkeleton height={12} width="82%" />
      </View>
    </SurfaceProvider>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.control - 2,
  },
  rounded: {
    borderRadius: radius.pill,
  },
  card: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm + 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});

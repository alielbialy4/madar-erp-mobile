import React, { useEffect, useId, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AppText } from '@/components/ui/AppText';
import type { AppColors } from '@/constants/colors';
import { fonts } from '@/constants/fonts';
import { appWritingDirection } from '@/constants/layout';
import { motion } from '@/constants/motion';
import { radius } from '@/constants/spacing';
import type { EclipseDockMetrics } from '@/constants/tabBar';
import { EclipsePosIcon } from './EclipsePosIcon';
import type { EclipseVariantMode } from './EclipseTabItem';

type Props = {
  c: AppColors;
  metrics: EclipseDockMetrics;
  centerX: number;
  orbCy: number;
  deckBottom: number;
  slotWidth: number;
  label: string;
  focused: boolean;
  attentionDot?: boolean;
  reducedMotion: boolean;
  variant: EclipseVariantMode;
  onPress: () => void;
};

/**
 * 5-Layer Multilayered Central POS Control for MADAR ECLIPSE HALO X:
 * 1. Outer Deep Orbital Housing
 * 2. Precision Machined Metallic Blue Ring (+ event-driven orbital light arc sweep)
 * 3. Dark Orbital Separation Channel
 * 4. Confident Solid Royal Action Blue Core + subtle top inner bevel
 * 5. Custom Optical POS Terminal Icon
 */
export const EclipseOrbitalPosControl = React.memo(function EclipseOrbitalPosControl({
  c,
  metrics,
  centerX,
  orbCy,
  deckBottom,
  slotWidth,
  label,
  focused,
  attentionDot = false,
  reducedMotion,
  variant,
  onPress,
}: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ringGradId = `orb-ring-${uid}`;
  const arcGradId = `orb-arc-${uid}`;
  const haloGradId = `orb-halo-${uid}`;

  const {
    outerDiameter,
    ringStroke,
    coreDiameter,
    posIconSize,
    labelSize,
    labelLineHeight,
    haloPad,
  } = metrics;

  const haloBoxSize = outerDiameter + haloPad * 2;
  const outerR = outerDiameter / 2;
  const ringR = outerR - ringStroke * 0.5 - 2.2;
  const coreR = coreDiameter / 2;

  const restHaloOpacity = variant === 'luminous_halo' && focused ? 0.36 : variant === 'hybrid' && focused ? 0.12 : 0;

  const pressScale = useSharedValue(1);
  const haloOpacity = useSharedValue(restHaloOpacity);
  const haloScale = useSharedValue(1);
  const arcRotation = useSharedValue(0);
  const arcOpacity = useSharedValue(0);
  const crownOpacity = useSharedValue(focused ? 1 : 0);
  const prevFocusedRef = useRef(focused);

  const triggerOrbitalSequence = (targetFocus: boolean) => {
    cancelAnimation(haloOpacity);
    cancelAnimation(haloScale);
    cancelAnimation(arcRotation);
    cancelAnimation(arcOpacity);

    const settledHalo =
      variant === 'luminous_halo' && targetFocus
        ? 0.36
        : variant === 'hybrid' && targetFocus
          ? 0.12
          : 0;

    if (reducedMotion || variant === 'precision_metal') {
      haloOpacity.value = settledHalo;
      haloScale.value = 1;
      arcOpacity.value = 0;
      return;
    }

    // Controlled luminous halo burst fading gently into settled rest state (zero permanent neon).
    const peakHalo = variant === 'luminous_halo' ? 0.78 : 0.56;
    haloScale.value = 0.94;
    haloScale.value = withSequence(
      withTiming(1.08, { duration: Math.round(motion.duration.eclipseHaloPulse * 0.45), easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: Math.round(motion.duration.eclipseHaloPulse * 0.55), easing: Easing.inOut(Easing.quad) }),
    );
    haloOpacity.value = withSequence(
      withTiming(peakHalo, { duration: 120, easing: Easing.out(Easing.quad) }),
      withTiming(settledHalo, { duration: motion.duration.eclipseHaloPulse - 120, easing: Easing.out(Easing.cubic) }),
    );

    // Non-looping single orbital sweep (~280 deg) around the metallic ring.
    arcRotation.value = -38;
    arcOpacity.value = 0;
    arcRotation.value = withTiming(242, {
      duration: motion.duration.eclipseOrbitalArc,
      easing: Easing.out(Easing.cubic),
    });
    arcOpacity.value = withSequence(
      withTiming(0.95, { duration: 90 }),
      withTiming(0.75, { duration: 170 }),
      withTiming(0, { duration: Math.max(80, motion.duration.eclipseOrbitalArc - 260) }),
    );
  };

  useEffect(() => {
    const justSelected = !prevFocusedRef.current && focused;
    prevFocusedRef.current = focused;

    cancelAnimation(crownOpacity);
    if (reducedMotion) {
      crownOpacity.value = focused ? 1 : 0;
      haloOpacity.value = restHaloOpacity;
      haloScale.value = 1;
      arcOpacity.value = 0;
      return;
    }

    crownOpacity.value = withTiming(focused ? 1 : 0, { duration: motion.duration.eclipseSelect });
    if (justSelected) {
      triggerOrbitalSequence(true);
    } else {
      haloOpacity.value = withTiming(restHaloOpacity, { duration: motion.duration.fast });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, reducedMotion, restHaloOpacity, variant]);

  const orbAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const haloAnimStyle = useAnimatedStyle(() => ({
    opacity: haloOpacity.value,
    transform: [{ scale: haloScale.value }],
  }));

  const arcAnimStyle = useAnimatedStyle(() => ({
    opacity: arcOpacity.value,
    transform: [{ rotate: `${arcRotation.value}deg` }],
  }));

  const crownAnimStyle = useAnimatedStyle(() => ({
    opacity: crownOpacity.value,
  }));

  const handlePressIn = () => {
    if (!reducedMotion) {
      pressScale.value = withTiming(motion.scale.eclipseOrbPress, {
        duration: motion.duration.eclipsePress,
      });
      if (variant !== 'precision_metal') {
        haloScale.value = withTiming(1.03, { duration: motion.duration.eclipsePress });
        haloOpacity.value = withTiming(variant === 'luminous_halo' ? 0.55 : 0.34, {
          duration: motion.duration.eclipsePress,
        });
      }
    }
  };

  const handlePressOut = () => {
    if (!reducedMotion) {
      pressScale.value = withSpring(1, motion.reanimatedSpring.orbital);
      if (!focused) {
        haloOpacity.value = withTiming(restHaloOpacity, { duration: motion.duration.fast });
      }
    } else {
      pressScale.value = 1;
    }
  };

  const handlePress = () => {
    triggerOrbitalSequence(true);
    onPress();
  };

  // Sweep a crisp 92-deg orbital arc starting near 12 o'clock (-136deg to -44deg)
  const arcStart = (-136 * Math.PI) / 180;
  const arcEnd = (-44 * Math.PI) / 180;
  const ax1 = outerR + ringR * Math.cos(arcStart);
  const ay1 = outerR + ringR * Math.sin(arcStart);
  const ax2 = outerR + ringR * Math.cos(arcEnd);
  const ay2 = outerR + ringR * Math.sin(arcEnd);
  const orbitalArcPath = `M ${ax1.toFixed(2)} ${ay1.toFixed(2)} A ${ringR.toFixed(2)} ${ringR.toFixed(2)} 0 0 1 ${ax2.toFixed(2)} ${ay2.toFixed(2)}`;

  // Calm resting crown highlight arc when POS stays focused (-120deg to -60deg)
  const crStart = (-122 * Math.PI) / 180;
  const crEnd = (-58 * Math.PI) / 180;
  const cx1 = outerR + ringR * Math.cos(crStart);
  const cy1 = outerR + ringR * Math.sin(crStart);
  const cx2 = outerR + ringR * Math.cos(crEnd);
  const cy2 = outerR + ringR * Math.sin(crEnd);
  const crownArcPath = `M ${cx1.toFixed(2)} ${cy1.toFixed(2)} A ${ringR.toFixed(2)} ${ringR.toFixed(2)} 0 0 1 ${cx2.toFixed(2)} ${cy2.toFixed(2)}`;

  const orbShadow =
    Platform.OS === 'web'
      ? ({
          filter: `drop-shadow(0px 6px 14px ${c.shadowMd})`,
        } as object)
      : {
          shadowColor: c.shadowMd,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.34,
          shadowRadius: 12,
          elevation: 8,
        };

  const orbTop = orbCy - outerR;
  const labelBoxTop = Math.max(orbTop + outerDiameter + 2, deckBottom - labelLineHeight - 8);
  const hitWidth = Math.min(Math.max(slotWidth, outerDiameter), slotWidth + 2);
  const hitLeft = centerX - hitWidth / 2;

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      style={[
        styles.hitContainer,
        {
          left: hitLeft,
          width: hitWidth,
          top: orbTop - haloPad,
          height: deckBottom - (orbTop - haloPad),
        },
      ]}
    >
      {/* Controlled Luminous Halo SVG strictly constrained within +haloPad bounds */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.haloLayer,
          {
            top: 0,
            width: haloBoxSize,
            height: haloBoxSize,
          },
          haloAnimStyle,
        ]}
      >
        <Svg width={haloBoxSize} height={haloBoxSize} viewBox={`0 0 ${haloBoxSize} ${haloBoxSize}`}>
          <Defs>
            <RadialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
              <Stop offset="58%" stopColor={c.eclipseHaloColor} stopOpacity={0.7} />
              <Stop offset="82%" stopColor={c.eclipseHaloColor} stopOpacity={0.28} />
              <Stop offset="100%" stopColor={c.eclipseHaloColor} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle
            cx={haloBoxSize / 2}
            cy={haloBoxSize / 2}
            r={haloBoxSize / 2}
            fill={`url(#${haloGradId})`}
          />
        </Svg>
      </Animated.View>

      {/* 5-Layer Precision Metal Orbital Core */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbLayer,
          {
            top: haloPad,
            width: outerDiameter,
            height: outerDiameter,
          },
          orbShadow,
          orbAnimStyle,
        ]}
      >
        <Svg width={outerDiameter} height={outerDiameter} viewBox={`0 0 ${outerDiameter} ${outerDiameter}`}>
          <Defs>
            <LinearGradient id={ringGradId} x1="0.15" y1="0" x2="0.85" y2="1">
              <Stop offset="0%" stopColor={c.eclipseMetalLight} stopOpacity={focused ? 1 : 0.86} />
              <Stop offset="28%" stopColor={c.eclipseMetalMid} stopOpacity={focused ? 0.96 : 0.72} />
              <Stop offset="66%" stopColor={c.eclipseMetalDark} stopOpacity={0.95} />
              <Stop offset="100%" stopColor={c.eclipseMetalShadow} stopOpacity={1} />
            </LinearGradient>
            <LinearGradient id={arcGradId} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor={c.eclipseOrbitalHighlight} stopOpacity={0} />
              <Stop offset="55%" stopColor={c.eclipseOrbitalHighlight} stopOpacity={0.88} />
              <Stop offset="100%" stopColor={c.eclipseMetalLight} stopOpacity={1} />
            </LinearGradient>
          </Defs>

          {/* LAYER 1: Outer Deep Orbital Housing */}
          <Circle
            cx={outerR}
            cy={outerR}
            r={outerR - 0.6}
            fill={c.eclipseOuterHousing}
            stroke={c.eclipseBodyBorder}
            strokeWidth={1.1}
          />

          {/* LAYER 2: Precision Machined Metallic Ring */}
          <Circle
            cx={outerR}
            cy={outerR}
            r={ringR}
            fill="none"
            stroke={`url(#${ringGradId})`}
            strokeWidth={ringStroke}
          />

          {/* LAYER 3: Orbital Separation Channel */}
          <Circle
            cx={outerR}
            cy={outerR}
            r={coreR + metrics.separationGap * 0.5}
            fill={c.eclipseCoreSeparation}
          />

          {/* LAYER 4: Solid Royal Action Core (vibrant when active, calmer sapphire when another destination is active) */}
          <Circle
            cx={outerR}
            cy={outerR}
            r={coreR}
            fill={focused ? c.eclipseCoreBg : c.eclipseCoreUnselectedBg}
          />
          <Circle
            cx={outerR}
            cy={outerR}
            r={coreR - 0.6}
            fill="none"
            stroke={c.eclipseCoreRim}
            strokeOpacity={focused ? 0.72 : 0.2}
            strokeWidth={focused ? 1.45 : 0.85}
          />
        </Svg>

        {/* Quiet resting top crown highlight when POS is active */}
        <Animated.View pointerEvents="none" style={[styles.absoluteLayer, crownAnimStyle]}>
          <Svg width={outerDiameter} height={outerDiameter} viewBox={`0 0 ${outerDiameter} ${outerDiameter}`}>
            <Path
              d={crownArcPath}
              fill="none"
              stroke={c.eclipseMetalLight}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          </Svg>
        </Animated.View>

        {/* Animated Orbital Motion Arc (single event-driven sweep, never loops continuously) */}
        <Animated.View pointerEvents="none" style={[styles.absoluteLayer, arcAnimStyle]}>
          <Svg width={outerDiameter} height={outerDiameter} viewBox={`0 0 ${outerDiameter} ${outerDiameter}`}>
            <Path
              d={orbitalArcPath}
              fill="none"
              stroke={`url(#${arcGradId})`}
              strokeWidth={2.6}
              strokeLinecap="round"
            />
          </Svg>
        </Animated.View>

        {/* LAYER 5: Distinctive Optical POS Icon */}
        <View style={styles.iconCenter}>
          <EclipsePosIcon
            size={posIconSize}
            color={c.primaryForeground}
            accentColor={c.eclipseMetalLight}
            focused={focused}
          />
        </View>

        {attentionDot ? (
          <View
            style={[
              styles.attentionDot,
              {
                backgroundColor: c.solidDanger,
                borderColor: c.eclipseOuterHousing,
              },
            ]}
          />
        ) : null}
      </Animated.View>

      {/* Aligned Destination Label on Solid Bridge */}
      <View
        pointerEvents="none"
        style={[
          styles.labelWrap,
          {
            top: labelBoxTop - (orbTop - haloPad),
          },
        ]}
      >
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
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  hitContainer: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 12,
  },
  haloLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  absoluteLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  iconCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionDot: {
    position: 'absolute',
    top: 7,
    end: 7,
    width: 9,
    height: 9,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
  labelWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
    writingDirection: appWritingDirection,
    paddingHorizontal: 2,
  },
});

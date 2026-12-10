import React, { PropsWithChildren, useState, useCallback } from 'react';
import { Animated, Pressable, View, ViewStyle } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { radius, spacing } from '@/constants/spacing';

type Props = PropsWithChildren<{
  style?: ViewStyle;
  padded?: boolean;
  onPress?: () => void;
  elevated?: boolean;
  variant?: 'default' | 'flat';
}>;

export function AppCard({ children, style, padded = true, onPress, elevated = false, variant = 'default' }: Props) {
  const c = useColors();
  const [scaleRef] = useState(() => new Animated.Value(1));

  const handlePressIn = useCallback(() => {
    if (onPress) {
      Animated.spring(scaleRef, { toValue: 0.992, friction: 7, tension: 260, useNativeDriver: true }).start();
    }
  }, [onPress, scaleRef]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleRef, { toValue: 1, friction: 6, tension: 200, useNativeDriver: true }).start();
  }, [scaleRef]);

  const bg = variant === 'flat' ? c.surfaceMuted : c.surface;
  const shadowStyle = variant === 'flat' ? undefined : elevation(c, elevated ? 'md' : 'sm');

  const cardStyle = [
    {
      backgroundColor: bg,
      borderWidth: 1,
      borderColor: elevated ? c.border : c.borderSubtle,
      borderRadius: radius.card,
      padding: padded ? spacing.cardPadding : 0,
      overflow: 'hidden' as const,
    },
    shadowStyle,
  ];

  if (onPress) {
    return (
      <Animated.View style={{ transform: [{ scale: scaleRef }] }}>
        <Pressable
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          style={({ pressed }) => [...cardStyle, pressed && { backgroundColor: c.surfaceHover }, style]}
        >
          {children}
        </Pressable>
      </Animated.View>
    );
  }

  return <View style={[...cardStyle, style]}>{children}</View>;
}

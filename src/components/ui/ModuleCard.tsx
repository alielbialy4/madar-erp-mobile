import React, { useState, useCallback } from 'react';
import { Animated, Pressable, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { chevronForwardIcon } from '@/utils/rtl';
import { AppText } from './AppText';
import { AppBadge } from './AppBadge';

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
  const [scaleRef] = useState(() => new Animated.Value(1));

  const handlePressIn = useCallback(() => {
    if (onPress && !disabled) {
      Animated.spring(scaleRef, { toValue: 0.98, friction: 7, tension: 240, useNativeDriver: true }).start();
    }
  }, [onPress, disabled, scaleRef]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scaleRef, { toValue: 1, friction: 6, tension: 200, useNativeDriver: true }).start();
  }, [scaleRef]);

  const renderCard = (pressed = false) => (
    <View
      style={[
        {
          backgroundColor: disabled ? c.surfaceMuted : pressed ? c.surfaceHover : c.surface,
          borderRadius: radius.card,
          borderWidth: 1,
          borderColor: pressed ? c.softPrimaryBorder : c.borderSubtle,
          padding: spacing.lg,
          gap: spacing.sm + 2,
          flex: 1,
          minHeight: 102,
          opacity: disabled ? 0.52 : 1,
          justifyContent: 'space-between',
        },
        !disabled ? elevation(c, 'sm') : undefined,
      ]}
    >
      <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.button,
            backgroundColor: iconBg ?? c.softPrimary,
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
          <MaterialIcons name={chevronForwardIcon()} size={18} color={c.textCaption} />
        ) : null}
      </View>
      <View style={{ gap: 2 }}>
        <AppText
          style={{
            color: c.text,
            fontSize: typography.body,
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
              lineHeight: 16,
            }}
            numberOfLines={2}
          >
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  );

  if (onPress && !disabled) {
    return (
      <Animated.View style={{ flex: 1, transform: [{ scale: scaleRef }] }}>
        <Pressable onPress={onPress} onPressIn={handlePressIn} onPressOut={handlePressOut} accessibilityRole="button">
          {({ pressed }) => renderCard(pressed)}
        </Pressable>
      </Animated.View>
    );
  }

  return <Animated.View style={{ flex: 1, transform: [{ scale: scaleRef }] }}>{renderCard(false)}</Animated.View>;
}

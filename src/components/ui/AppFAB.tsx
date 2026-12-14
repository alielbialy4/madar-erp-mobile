import React from 'react';
import { Pressable, ViewStyle } from 'react-native';
import { AppIcon } from './AppIcon';
import { elevation } from '@/constants/elevation';
import { radius, spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { useTabBarBottomInset } from '@/hooks/useTabBarBottomInset';

type Props = {
  onPress: () => void;
  icon?: string;
  accessibilityLabel?: string;
  style?: ViewStyle;
};

export function AppFAB({ onPress, icon = 'add', accessibilityLabel = 'إضافة', style }: Props) {
  const c = useColors();
  const bottom = useTabBarBottomInset(spacing.lg);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        {
          position: 'absolute',
          bottom,
          end: spacing.lg,
          width: 52,
          height: 52,
          borderRadius: radius.xl,
          backgroundColor: pressed ? c.primaryPressed : c.primary,
          alignItems: 'center',
          justifyContent: 'center',
          ...elevation(c, 'lg'),
        },
        style,
      ]}
    >
      <AppIcon name={icon} size={22} color={c.primaryForeground} weight="bold" />
    </Pressable>
  );
}

import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { radius, spacing } from '@/constants/spacing';

type Props = {
  children: React.ReactNode;
  elevated?: boolean;
  variant?: 'default' | 'elevated' | 'navy';
  padded?: boolean;
  bordered?: boolean;
  style?: ViewStyle;
};

/** MADAR Signature Editorial 2.0 Surface — crisp opaque reading surface or solid Deep Royal Navy anchor. */
export function MadarSurface({ children, elevated, variant, padded = true, bordered = true, style }: Props) {
  const c = useColors();
  const resolved = variant ?? (elevated ? 'elevated' : 'default');
  const backgroundColor =
    resolved === 'navy' ? c.heroNavy : resolved === 'elevated' ? c.surfaceMuted : c.surface;
  const borderColor = resolved === 'navy' ? c.elevatedNavy : c.border;

  return (
    <View
      style={[
        {
          backgroundColor,
          borderRadius: radius.xl,
          borderWidth: bordered || resolved === 'navy' ? 1 : 0,
          borderColor,
          padding: padded ? spacing.lg : 0,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

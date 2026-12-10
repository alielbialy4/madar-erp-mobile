import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { radius, spacing } from '@/constants/spacing';

type Props = {
  children: React.ReactNode;
  elevated?: boolean;
  padded?: boolean;
  bordered?: boolean;
  style?: ViewStyle;
};

export function MadarSurface({ children, elevated, padded = true, bordered = true, style }: Props) {
  const c = useColors();
  return (
    <View
      style={[
        {
          backgroundColor: elevated ? c.surfaceMuted : c.surface,
          borderRadius: radius.surface,
          borderWidth: bordered ? 1 : 0,
          borderColor: c.borderSubtle,
          padding: padded ? spacing.lg : 0,
          overflow: 'hidden',
        },
        !elevated && bordered ? elevation(c, 'sm') : undefined,
        style,
      ]}
    >
      {children}
    </View>
  );
}

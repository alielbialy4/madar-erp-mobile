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
  variant?: 'default' | 'secondary' | 'signature';
  style?: ViewStyle;
};

export function MadarSurface({
  children,
  elevated,
  padded = true,
  bordered = true,
  variant = 'default',
  style,
}: Props) {
  const c = useColors();
  const isSignature = variant === 'signature';
  const bg = isSignature
    ? c.surfaceSignature
    : variant === 'secondary' || elevated
      ? c.surfaceSecondary
      : c.surface;
  const borderCol = isSignature ? c.surfaceSignatureBorder : c.borderSubtle;

  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderRadius: isSignature ? radius.feature : radius.surface,
          borderWidth: bordered ? 1 : 0,
          borderColor: borderCol,
          padding: padded ? spacing.lg : 0,
          overflow: 'hidden',
        },
        !elevated && bordered ? elevation(c, isSignature ? 'md' : 'sm') : undefined,
        style,
      ]}
    >
      {children}
    </View>
  );
}

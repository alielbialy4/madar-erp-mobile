import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider, type SurfaceTier } from '@/providers/SurfaceContext';
import { elevation } from '@/constants/elevation';
import { radius, spacing } from '@/constants/spacing';

type Props = {
  children: React.ReactNode;
  elevated?: boolean;
  padded?: boolean;
  bordered?: boolean;
  variant?: 'default' | 'secondary' | 'signature' | 'navy' | 'navyElevated' | 'light';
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
  const isNavy = variant === 'navy';
  const isNavyElevated = variant === 'navyElevated';
  const tier: SurfaceTier = isSignature
    ? 'signature'
    : isNavy
      ? 'navy'
      : isNavyElevated
        ? 'navyElevated'
        : variant === 'secondary'
          ? 'lightSubtle'
          : 'light';

  const bg = isSignature
    ? c.surfaceSignature
    : isNavy
      ? c.surfaceNavy
      : isNavyElevated
        ? c.surfaceNavyElevated
        : variant === 'secondary' || elevated
          ? c.surfaceSecondary
          : c.surface;

  const borderCol = isSignature
    ? c.surfaceSignatureBorder
    : isNavy || isNavyElevated
      ? c.surfaceNavyBorder
      : c.borderSubtle;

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
        !elevated && bordered ? elevation(c, isSignature || isNavy ? 'md' : 'sm') : undefined,
        style,
      ]}
    >
      <SurfaceProvider tier={tier}>{children}</SurfaceProvider>
    </View>
  );
}

import React from 'react';
import { RefreshControl, type RefreshControlProps } from 'react-native';
import { useColors } from '@/hooks/useColors';

type Props = Omit<
  RefreshControlProps,
  'tintColor' | 'colors' | 'progressBackgroundColor' | 'titleColor'
> & {
  tintColor?: string;
  colors?: string[];
  progressBackgroundColor?: string;
  titleColor?: string;
};

/**
 * Unified MADAR pull-to-refresh control.
 * Standardizes brand accent colors and light/dark spinner surface contrast across Android & iOS.
 */
export function AppRefreshControl({
  tintColor,
  colors,
  progressBackgroundColor,
  titleColor,
  ...rest
}: Props) {
  const c = useColors();
  return (
    <RefreshControl
      tintColor={tintColor ?? c.accent}
      colors={colors ?? [c.accent]}
      progressBackgroundColor={progressBackgroundColor ?? c.surface}
      titleColor={titleColor ?? c.textMuted}
      {...rest}
    />
  );
}

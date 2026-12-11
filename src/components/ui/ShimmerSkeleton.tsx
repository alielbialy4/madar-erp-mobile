import React from 'react';
import { type ViewStyle } from 'react-native';
import { AppSkeleton } from './AppSkeleton';
import { radius as radiusTokens } from '@/constants/spacing';

interface ShimmerSkeletonProps {
  width?: number | string;
  height?: number;
  radius?: number;
  style?: ViewStyle | ViewStyle[];
}

export function ShimmerSkeleton({
  width = '100%',
  height = 20,
  radius = radiusTokens.control - 2,
  style,
}: ShimmerSkeletonProps) {
  return (
    <AppSkeleton
      width={width as number | `${number}%`}
      height={height}
      style={[{ borderRadius: radius }, ...(Array.isArray(style) ? style : style ? [style] : [])] as unknown as ViewStyle}
    />
  );
}

export function ShimmerSkeletonList({ count = 5 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <ShimmerSkeleton
          key={i}
          height={72}
          radius={radiusTokens.card}
          style={{ marginBottom: 10 }}
        />
      ))}
    </>
  );
}

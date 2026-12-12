import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import type { ComponentProps } from 'react';
import { DenseRow, type DenseRowProps } from './DenseRow';
import { FinancialValue } from './FinancialValue';
import { AppBadge } from '@/components/ui/AppBadge';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { radius, rowHeight } from '@/constants/spacing';

type Props = Omit<DenseRowProps, 'trailing' | 'height' | 'leading'> & {
  imageUri?: string | null;
  fallback?: React.ReactNode;
  amount?: string | number;
  currency?: string;
  badgeLabel?: string;
  badgeTone?: NonNullable<ComponentProps<typeof AppBadge>['tone']>;
};

export function EntityRow({
  imageUri,
  fallback,
  amount,
  currency,
  badgeLabel,
  badgeTone,
  status,
  ...rest
}: Props) {
  const c = useColors();
  const s = useSurface();
  const { width } = useWindowDimensions();
  const compactPhone = width < 520;
  const resolvedBadge = status ?? (badgeLabel ? <AppBadge label={badgeLabel} tone={badgeTone} /> : undefined);
  const leading = imageUri ? (
    <Image
      source={{ uri: imageUri }}
      style={[
        styles.image,
        {
          backgroundColor: s.isDark ? s.nestedBg : c.surfaceMuted,
          borderColor: s.borderSubtle,
        },
      ]}
      contentFit="cover"
      transition={140}
      cachePolicy="memory-disk"
    />
  ) : fallback ? (
    <View
      style={[
        styles.image,
        {
          backgroundColor: s.isDark ? s.nestedBg : c.surfaceMuted,
          borderColor: s.borderSubtle,
          alignItems: 'center',
          justifyContent: 'center',
        },
      ]}
    >
      {fallback}
    </View>
  ) : undefined;

  return (
    <DenseRow
      {...rest}
      height={rowHeight.entity}
      leading={leading}
      inlineStatus={compactPhone && amount != null ? resolvedBadge : undefined}
      status={compactPhone && amount != null ? undefined : resolvedBadge}
      trailing={
        amount != null ? (
          <FinancialValue amount={amount} currency={currency} level="inline" />
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  image: {
    width: 42,
    height: 42,
    borderRadius: radius.control,
    borderWidth: 1,
    overflow: 'hidden',
  },
});

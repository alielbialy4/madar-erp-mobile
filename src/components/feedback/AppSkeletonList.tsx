import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppSkeleton, AppSkeletonCard } from '@/components/ui/AppSkeleton';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

type Props = {
  rows?: number;
  variant?: 'rows' | 'cards';
  tone?: 'navy' | 'light';
};

export function AppSkeletonList({ rows = 6, variant = 'rows', tone = 'light' }: Props) {
  const c = useColors();

  if (variant === 'cards') {
    return (
      <View style={styles.cardsWrap}>
        {Array.from({ length: Math.min(rows, 4) }).map((_, i) => (
          <AppSkeletonCard key={`sk-card-${i}`} />
        ))}
      </View>
    );
  }

  const isNavy = tone === 'navy';

  return (
    <SurfaceProvider tier={isNavy ? 'navy' : 'light'}>
      <View style={styles.rowsWrap}>
        {Array.from({ length: rows }).map((_, i) => (
          <View
            key={`sk-row-${i}`}
            style={[
              styles.rowCard,
              {
                backgroundColor: isNavy ? c.surfaceNavy : c.surface,
                borderColor: isNavy ? c.surfaceNavyBorder : c.borderSubtle,
              },
            ]}
          >
            <AppSkeleton width={40} height={40} />
            <View style={styles.rowCopy}>
              <AppSkeleton height={15} width={i % 2 === 0 ? '58%' : '46%'} />
              <AppSkeleton height={12} width={i % 2 === 0 ? '78%' : '64%'} />
            </View>
            <View style={styles.rowTrailing}>
              <AppSkeleton height={16} width={68} />
              <AppSkeleton height={20} width={52} rounded />
            </View>
          </View>
        ))}
      </View>
    </SurfaceProvider>
  );
}

const styles = StyleSheet.create({
  cardsWrap: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  rowsWrap: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm + 2,
  },
  rowCard: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
  },
  rowCopy: {
    flex: 1,
    gap: spacing.xs + 2,
  },
  rowTrailing: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
});

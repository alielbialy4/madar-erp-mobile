import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppSkeleton, AppSkeletonCard } from '@/components/ui/AppSkeleton';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

/** KPI row skeleton for dashboard / report heroes */
export function AppSkeletonKpiRow({ count = 3 }: { count?: number }) {
  const c = useColors();
  return (
    <SurfaceProvider tier="light">
      <View style={styles.kpiRow}>
        {Array.from({ length: count }).map((_, i) => (
          <View
            key={`kpi-sk-${i}`}
            style={[styles.kpiCard, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}
          >
            <AppSkeleton height={11} width="54%" />
            <AppSkeleton height={24} width="78%" />
            <AppSkeleton height={10} width="42%" />
          </View>
        ))}
      </View>
    </SurfaceProvider>
  );
}

/** Form section card skeleton */
export function AppSkeletonFormSection() {
  const c = useColors();
  return (
    <SurfaceProvider tier="light">
      <View style={styles.formWrap}>
        {[0, 1].map((sec) => (
          <View
            key={`form-sk-${sec}`}
            style={[styles.formCard, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}
          >
            <AppSkeleton height={16} width="36%" />
            <View style={styles.fieldBlock}>
              <AppSkeleton height={12} width="28%" />
              <AppSkeleton height={48} width="100%" />
            </View>
            <View style={styles.fieldBlock}>
              <AppSkeleton height={12} width="34%" />
              <AppSkeleton height={48} width="100%" />
            </View>
          </View>
        ))}
      </View>
    </SurfaceProvider>
  );
}

/** Detail hero skeleton */
export function AppSkeletonDetailHero() {
  const c = useColors();
  return (
    <View style={styles.detailWrap}>
      <SurfaceProvider tier="light">
        <View style={[styles.detailCard, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}>
          <View style={styles.detailTop}>
            <View style={{ flex: 1, gap: spacing.xs + 2 }}>
              <AppSkeleton height={20} width={72} rounded />
              <AppSkeleton height={24} width="64%" />
            </View>
            <AppSkeleton height={28} width={108} />
          </View>
          <View style={styles.detailActions}>
            <AppSkeleton height={40} width={110} />
            <AppSkeleton height={40} width={110} />
          </View>
        </View>
      </SurfaceProvider>
      <AppSkeletonCard />
    </View>
  );
}

/** Dashboard content-matched skeleton */
export function AppSkeletonDashboard() {
  const c = useColors();
  return (
    <View style={styles.dashboardWrap}>
      <SurfaceProvider tier="signature">
        <View style={[styles.heroBannerSk, { backgroundColor: c.surfaceSignature, borderColor: c.surfaceSignatureBorder }]}>
          <AppSkeleton height={13} width="32%" />
          <AppSkeleton height={32} width="54%" />
          <View style={styles.chipRow}>
            <AppSkeleton height={32} width={68} rounded />
            <AppSkeleton height={32} width={68} rounded />
            <AppSkeleton height={32} width={86} rounded />
          </View>
        </View>
      </SurfaceProvider>
      <AppSkeletonKpiRow count={3} />
      <SurfaceProvider tier="light">
        <View style={[styles.chartSk, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}>
          <AppSkeleton height={16} width="40%" />
          <AppSkeleton height={148} width="100%" />
        </View>
      </SurfaceProvider>
    </View>
  );
}

/** POS catalog grid skeleton */
export function AppSkeletonPosCatalog({ columns = 2, count = 6 }: { columns?: number; count?: number }) {
  const c = useColors();
  const cardWidth = columns >= 4 ? '23.5%' : columns === 3 ? '31.5%' : '48%';
  return (
    <View style={styles.posWrap}>
      <View style={styles.chipRow}>
        {[0, 1, 2, 3].map((idx) => (
          <AppSkeleton key={`pos-cat-${idx}`} height={36} width={78} rounded />
        ))}
      </View>
      <View style={styles.posGrid}>
        {Array.from({ length: count }).map((_, i) => (
          <View
            key={`pos-item-${i}`}
            style={[
              styles.posCard,
              {
                width: cardWidth,
                backgroundColor: c.surface,
                borderColor: c.borderSubtle,
              },
            ]}
          >
            <AppSkeleton height={86} width="100%" />
            <AppSkeleton height={14} width="76%" />
            <View style={styles.posPriceRow}>
              <AppSkeleton height={16} width="46%" />
              <AppSkeleton height={30} width={30} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Report KPI + chart + rows skeleton */
export function AppSkeletonReport() {
  const c = useColors();
  return (
    <View style={styles.dashboardWrap}>
      <AppSkeletonKpiRow count={3} />
      <SurfaceProvider tier="light">
        <View style={[styles.chartSk, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}>
          <AppSkeleton height={16} width="44%" />
          <AppSkeleton height={132} width="100%" />
        </View>
      </SurfaceProvider>
      <AppSkeletonCard />
      <AppSkeletonCard />
    </View>
  );
}

/** Kitchen ticket cards skeleton */
export function AppSkeletonKitchenTickets({ count = 4 }: { count?: number }) {
  const c = useColors();
  return (
    <SurfaceProvider tier="light">
      <View style={styles.kitchenGrid}>
        {Array.from({ length: count }).map((_, i) => (
          <View
            key={`kds-sk-${i}`}
            style={[styles.kitchenCard, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}
          >
            <View style={styles.posPriceRow}>
              <AppSkeleton height={18} width="42%" />
              <AppSkeleton height={22} width={64} rounded />
            </View>
            <AppSkeleton height={14} width="84%" />
            <AppSkeleton height={14} width="68%" />
            <AppSkeleton height={44} width="100%" />
          </View>
        ))}
      </View>
    </SurfaceProvider>
  );
}

const styles = StyleSheet.create({
  kpiRow: {
    ...flexRow,
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  kpiCard: {
    flex: 1,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.xs + 2,
  },
  formWrap: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  formCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  fieldBlock: {
    gap: spacing.xs,
  },
  detailWrap: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  detailCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  detailTop: {
    ...flexRow,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  detailActions: {
    ...flexRow,
    gap: spacing.sm,
  },
  dashboardWrap: {
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  heroBannerSk: {
    marginHorizontal: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm + 2,
  },
  chipRow: {
    ...flexRow,
    gap: spacing.xs + 2,
  },
  chartSk: {
    marginHorizontal: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  posWrap: {
    padding: spacing.md,
    gap: spacing.md,
  },
  posGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
  },
  posCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.sm + 2,
    gap: spacing.sm,
  },
  posPriceRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  kitchenGrid: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  kitchenCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm + 2,
  },
});

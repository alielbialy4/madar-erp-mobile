import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { AppBadge, AppIcon } from '@/components/ui';
import { Text } from '@/components/ui/AppText';
import { MadarSurface } from '@/components/madar';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { resolveMediaUrl } from '@/utils/media';
import { backArrowIcon } from '@/utils/rtl';
import { numberText } from '@/utils/format';
import type { InsightsProduct, ViewMode } from '@/types/productInsights';
import { deriveStockHeroLabel, deriveStockHeroTone } from './productInsightsUtils';

type Props = {
  product: InsightsProduct;
  viewMode: ViewMode;
  branchName?: string | null;
  totalQuantity?: number;
  onRefresh?: () => void;
  isLoading?: boolean;
  loading?: boolean;
  lastUpdatedAt?: Date | null;
  edgeInset?: boolean;
  onBack?: () => void;
};

export function ProductInsightsHero({
  product,
  viewMode,
  branchName,
  totalQuantity,
  onRefresh,
  isLoading,
  loading,
  lastUpdatedAt,
  onBack,
}: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const isTablet = width >= 900;
  const styles = useMemo(() => createStyles(c, isTablet), [c, isTablet]);
  const thumb = resolveMediaUrl(product.image);
  const showThumbSkeleton = loading && !thumb;

  const modeLabel =
    viewMode === 'global'
      ? 'عرض عام · كل الفروع'
      : branchName
        ? branchName.trim().startsWith('فرع')
          ? branchName.trim()
          : `فرع · ${branchName.trim()}`
        : 'عرض الفرع';

  const qty = totalQuantity ?? 0;
  const stockLabel = deriveStockHeroLabel(product.track_inventory, qty, product.min_stock_alert);
  const stockTone = deriveStockHeroTone(product.track_inventory, qty, product.min_stock_alert);

  const lastUpdatedLabel = useMemo(
    () =>
      lastUpdatedAt
        ? `آخر تحديث ${lastUpdatedAt.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}`
        : undefined,
    [lastUpdatedAt],
  );

  return (
    <View style={styles.container}>
      <View style={styles.topNavRow}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="رجوع"
            style={({ pressed }) => [
              styles.backBtn,
              { backgroundColor: pressed ? c.surfaceElement : c.surface, borderColor: c.border },
            ]}
          >
            <AppIcon name={backArrowIcon()} size={18} color={c.text} />
          </Pressable>
        ) : <View />}

        <View style={styles.topNavRight}>
          {lastUpdatedLabel ? <Text style={styles.meta}>{lastUpdatedLabel}</Text> : null}
          {onRefresh ? (
            <Pressable
              onPress={onRefresh}
              disabled={isLoading}
              style={({ pressed }) => [styles.refreshChip, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel="تحديث البيانات"
            >
              {isLoading ? (
                <ActivityIndicator size="small" color={c.textMuted} />
              ) : (
                <AppIcon name="refresh" size={16} color={c.textMuted} />
              )}
              {isTablet ? <Text style={styles.refreshLabel}>تحديث البيانات</Text> : null}
            </Pressable>
          ) : null}
        </View>
      </View>

      <MadarSurface style={styles.heroCard}>
        {showThumbSkeleton ? (
          <View style={[styles.thumbWrap, styles.thumbSkeleton]} />
        ) : thumb ? (
          <View style={styles.thumbWrap}>
            <Image source={{ uri: thumb }} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" />
          </View>
        ) : (
          <View style={[styles.thumbWrap, styles.thumbPlaceholder, { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder }]}>
            <AppIcon name="insights" size={isTablet ? 30 : 24} color={c.primary} weight="duotone" />
          </View>
        )}

        <View style={styles.copy}>
          <View style={styles.badgesRow}>
            <Text style={styles.eyebrow}>تحليلات المنتج</Text>
            <AppBadge label={modeLabel} tone={viewMode === 'global' ? 'info' : 'neutral'} dot />
            {stockLabel ? (
              <AppBadge
                label={stockLabel}
                tone={stockTone === 'danger' ? 'danger' : stockTone === 'warning' ? 'warning' : 'success'}
                dot
              />
            ) : null}
            {product.is_promotional ? <AppBadge label="عرض ترويجي" tone="success" dot /> : null}
          </View>

          <Text style={styles.title} numberOfLines={2}>{product.name}</Text>

          <Text style={styles.subtitle} numberOfLines={2}>
            {[
              product.category?.name ? `التصنيف: ${product.category.name}` : null,
              product.barcode ? `الباركود: \u2066${product.barcode}\u2069` : null,
              product.track_inventory ? `حد التنبيه: ${numberText(product.min_stock_alert)}` : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'مبيعات ومشتريات ومخزون وحركات ضمن الفترة المحددة'}
          </Text>
        </View>
      </MadarSurface>
    </View>
  );
}

function createStyles(c: ReturnType<typeof useColors>, isTablet: boolean) {
  const thumbSize = isTablet ? 72 : 60;
  return StyleSheet.create({
    container: {
      gap: spacing.sm,
    },
    topNavRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    topNavRight: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: radius.button,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    refreshChip: {
      ...flexRow,
      height: 36,
      paddingHorizontal: spacing.md,
      gap: spacing.xs,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.button,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
    },
    refreshLabel: {
      fontFamily: fonts.bold,
      fontSize: typography.caption,
      color: c.textSecondary,
    },
    meta: {
      ...textStart,
      fontSize: typography.caption,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    heroCard: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.md,
      borderRadius: radius.card,
    },
    thumbWrap: {
      width: thumbSize,
      height: thumbSize,
      borderRadius: radius.lg,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surfaceMuted,
      flexShrink: 0,
    },
    thumb: { width: '100%', height: '100%' },
    thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
    thumbSkeleton: { backgroundColor: c.surfaceMuted, opacity: 0.7 },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    badgesRow: {
      ...flexRow,
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.xs,
    },
    eyebrow: {
      ...textStart,
      fontFamily: fonts.bold,
      fontSize: typography.caption,
      color: c.accent,
    },
    title: {
      ...textStart,
      fontFamily: fonts.extraBold,
      fontSize: isTablet ? typography.h3 : typography.h4,
      color: c.text,
    },
    subtitle: {
      ...textStart,
      fontFamily: fonts.medium,
      fontSize: typography.small,
      color: c.textMuted,
    },
  });
}

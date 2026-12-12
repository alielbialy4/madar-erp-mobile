import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { AppBadge, AppButton, AppIcon } from '@/components/ui';
import { Text } from '@/components/ui/AppText';
import { FinancialValue, MadarSurface } from '@/components/madar';
import { flexRow, textStart } from '@/constants/layout';
import { backArrowIcon } from '@/utils/rtl';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { resolveMediaUrl } from '@/utils/media';
import { numberText } from '@/utils/format';
import type { Product } from '@/types/api';
import { getProductBadge, getProductPrices, getProductQuantity } from './productUtils';

type Props = {
  product: Product;
  canManage: boolean;
  isRawMaterial?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onInsights?: () => void;
  onBarcodePrint?: () => void;
  onRefresh?: () => void;
  onBack?: () => void;
  isLoading?: boolean;
  loading?: boolean;
  lastUpdatedAt?: Date | null;
};

export function ProductDetailHero({
  product,
  canManage,
  isRawMaterial,
  onEdit,
  onDelete,
  onInsights,
  onBarcodePrint,
  onRefresh,
  onBack,
  isLoading,
  loading,
  lastUpdatedAt,
}: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const isTablet = width >= 900;
  const styles = useMemo(() => createStyles(c, isTablet), [c, isTablet]);
  const thumb = resolveMediaUrl(product.image);
  const showThumbSkeleton = loading && !thumb;
  const badge = getProductBadge(product);
  const prices = getProductPrices(product);
  const qty = getProductQuantity(product);
  const showSellingPrice = !isRawMaterial && product.is_sellable !== false;

  const badgeTone =
    badge.tone === 'danger'
      ? 'danger'
      : badge.tone === 'warning'
        ? 'warning'
        : badge.tone === 'success'
          ? 'success'
          : badge.tone === 'info'
            ? 'info'
            : 'default';

  const lastUpdatedLabel = useMemo(
    () =>
      lastUpdatedAt
        ? `آخر تحديث ${lastUpdatedAt.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}`
        : undefined,
    [lastUpdatedAt],
  );

  const heroAmount = showSellingPrice
    ? Number(prices.display ?? 0)
    : Number(product.cost_price ?? product.avg_cost ?? 0);

  const hasActions = Boolean(onInsights || onBarcodePrint || (canManage && (onEdit || onDelete)));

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
              accessibilityLabel="تحديث"
            >
              {isLoading ? (
                <ActivityIndicator size="small" color={c.textMuted} />
              ) : (
                <AppIcon name="refresh" size={16} color={c.textMuted} />
              )}
              {isTablet ? <Text style={styles.refreshLabel}>تحديث</Text> : null}
            </Pressable>
          ) : null}
        </View>
      </View>

      <MadarSurface style={styles.heroSurface}>
        <View style={styles.identityRow}>
          {showThumbSkeleton ? (
            <View style={[styles.thumbWrap, styles.thumbSkeleton]} />
          ) : thumb ? (
            <View style={styles.thumbWrap}>
              <Image source={{ uri: thumb }} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" />
            </View>
          ) : (
            <View style={[styles.thumbWrap, styles.thumbPlaceholder, { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder }]}>
              <AppIcon
                name={isRawMaterial ? 'science' : product.inventory_mode === 'recipe_product' ? 'restaurant-menu' : 'inventory-2'}
                size={isTablet ? 32 : 26}
                color={c.primary}
                weight="duotone"
              />
            </View>
          )}

          <View style={styles.copy}>
            <View style={styles.badgesRow}>
              <Text style={styles.eyebrow}>{isRawMaterial ? 'ملف خامة مخزنية' : 'بطاقة المنتج'}</Text>
              <AppBadge label={badge.label} tone={badgeTone} dot />
              {product.featured ? <AppBadge label="مميز" tone="info" dot /> : null}
              {product.active === false ? <AppBadge label="غير نشط" tone="warning" dot /> : null}
            </View>

            <Text style={styles.title} numberOfLines={2}>
              {product.name}
            </Text>

            <Text style={styles.subtitle} numberOfLines={2}>
              {[
                product.category?.name ? `التصنيف: ${product.category.name}` : null,
                product.barcode ? `الباركود: \u2066${product.barcode}\u2069` : null,
                product.track_inventory !== false && product.inventory_mode !== 'non_stock'
                  ? `المتاح: ${numberText(qty)}`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ') || (isRawMaterial ? 'تفاصيل التكلفة والمخزون والمواصفات' : 'تفاصيل التسعير والمخزون والخيارات')}
            </Text>
          </View>

          <View style={styles.priceBlock}>
            <Text style={styles.priceCaption}>
              {showSellingPrice ? (prices.isPromo ? 'سعر العرض' : 'سعر البيع') : 'التكلفة المرجعية'}
            </Text>
            <FinancialValue
              amount={heroAmount}
              currency="ج.م"
              level="large"
              tone={prices.isPromo ? 'positive' : 'default'}
            />
          </View>
        </View>

        {hasActions ? (
          <View style={styles.actionsFooter}>
            <View style={styles.actionsRow}>
              {canManage && onEdit ? (
                <AppButton title="تعديل" leftIcon="edit" variant="primary" size="sm" onPress={onEdit} />
              ) : null}
              {onInsights ? (
                <AppButton
                  title="تحليلات المنتج"
                  leftIcon="insights"
                  variant={canManage && onEdit ? 'secondary' : 'primary'}
                  size="sm"
                  onPress={onInsights}
                />
              ) : null}
              {onBarcodePrint ? (
                <AppButton title="طباعة باركود" leftIcon="qr-code-2" variant="secondary" size="sm" onPress={onBarcodePrint} />
              ) : null}
            </View>
            {canManage && onDelete ? (
              <AppButton title="حذف" leftIcon="delete-outline" variant="dangerGhost" size="sm" onPress={onDelete} />
            ) : null}
          </View>
        ) : null}
      </MadarSurface>
    </View>
  );
}

function createStyles(c: ReturnType<typeof useColors>, isTablet: boolean) {
  const thumbSize = isTablet ? 76 : 64;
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
    heroSurface: {
      gap: spacing.md,
      borderRadius: radius.card,
    },
    identityRow: {
      ...flexRow,
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.md,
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
    thumbSkeleton: { opacity: 0.7 },
    copy: {
      flex: 1,
      minWidth: 200,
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
    priceBlock: {
      alignItems: 'flex-end',
      gap: 2,
    },
    priceCaption: {
      fontFamily: fonts.bold,
      fontSize: typography.caption,
      color: c.textMuted,
    },
    actionsFooter: {
      ...flexRow,
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.borderSubtle,
    },
    actionsRow: {
      ...flexRow,
      flexWrap: 'wrap',
      flex: 1,
      minWidth: 200,
      gap: spacing.xs,
      alignItems: 'center',
    },
  });
}

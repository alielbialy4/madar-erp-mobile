import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { AppBadge, AppButton, AppIcon } from '@/components/ui';
import { Text } from '@/components/ui/AppText';
import { MadarSurface } from '@/components/madar';
import { flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { resolveMediaUrl } from '@/utils/media';
import { backArrowIcon } from '@/utils/rtl';
import { numberText } from '@/utils/format';
import type { Category } from '@/types/api';

type Props = {
  category: Category;
  canManage: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onProducts?: () => void;
  onRefresh?: () => void;
  onBack?: () => void;
  isLoading?: boolean;
  loading?: boolean;
};

export function CategoryDetailHero({
  category,
  canManage,
  onEdit,
  onDelete,
  onProducts,
  onRefresh,
  onBack,
  isLoading,
  loading,
}: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const isTablet = width >= 900;
  const styles = useMemo(() => createStyles(c, isTablet), [c, isTablet]);
  const thumb = resolveMediaUrl(category.image);
  const showThumbSkeleton = loading && !thumb;
  const isActive = category.active !== false;
  const productCount = Number(category.products_count ?? 0);
  const badgeTone = isActive ? 'success' : 'warning';

  const hasActions = Boolean(onProducts || (canManage && (onEdit || onDelete)));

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

        {onRefresh ? (
          <Pressable
            onPress={onRefresh}
            disabled={isLoading}
            style={({ pressed }) => [styles.refreshBtn, pressed && { opacity: 0.85 }]}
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

      <MadarSurface style={styles.heroCard}>
        <View style={styles.identityRow}>
          {showThumbSkeleton ? (
            <View style={[styles.thumb, styles.thumbSkeleton]} />
          ) : thumb ? (
            <Image source={{ uri: thumb }} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" />
          ) : (
            <View style={[styles.thumb, styles.thumbPlaceholder, { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder }]}>
              <AppIcon name="category" size={isTablet ? 32 : 26} color={c.primary} weight="duotone" />
            </View>
          )}

          <View style={styles.identityText}>
            <View style={styles.badgesRow}>
              <Text style={styles.eyebrow}>بطاقة التصنيف</Text>
              <AppBadge label={isActive ? 'نشط' : 'غير نشط'} tone={badgeTone} dot />
              {category.sort_order != null ? (
                <AppBadge label={`ترتيب POS #${numberText(category.sort_order)}`} tone="neutral" />
              ) : null}
            </View>

            <Text style={styles.name} numberOfLines={2}>
              {category.name}
            </Text>

            <Text style={styles.desc} numberOfLines={2}>
              {category.description?.trim() || `${numberText(productCount)} منتج مرتبط بهذا التصنيف في الكتالوج ونقطة البيع`}
            </Text>
          </View>

          <View style={styles.countBlock}>
            <Text style={styles.countCaption}>المنتجات</Text>
            <Text numeric style={styles.countValue}>{numberText(productCount)}</Text>
          </View>
        </View>

        {hasActions ? (
          <View style={styles.actionsFooter}>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              {canManage && onEdit ? (
                <AppButton title="تعديل التصنيف" leftIcon="edit" size="sm" onPress={onEdit} />
              ) : null}
              {onProducts ? (
                <AppButton
                  title="عرض منتجات التصنيف"
                  leftIcon="inventory-2"
                  variant={canManage && onEdit ? 'secondary' : 'primary'}
                  size="sm"
                  onPress={onProducts}
                />
              ) : null}
            </View>
            {canManage && onDelete ? (
              <AppButton title="حذف" leftIcon="delete-outline" size="sm" variant="dangerGhost" onPress={onDelete} />
            ) : null}
          </View>
        ) : null}
      </MadarSurface>
    </View>
  );
}

function createStyles(c: ReturnType<typeof useColors>, isTablet: boolean) {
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
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: radius.button,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    refreshBtn: {
      ...flexRow,
      height: 36,
      paddingHorizontal: spacing.md,
      gap: spacing.xs,
      borderRadius: radius.button,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    refreshLabel: {
      fontFamily: fonts.bold,
      fontSize: typography.caption,
      color: c.textSecondary,
    },
    heroCard: {
      gap: spacing.md,
      borderRadius: radius.card,
    },
    identityRow: {
      ...flexRow,
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.md,
    },
    thumb: {
      width: isTablet ? 76 : 64,
      height: isTablet ? 76 : 64,
      borderRadius: radius.lg,
      flexShrink: 0,
    },
    thumbPlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    thumbSkeleton: { backgroundColor: c.surfaceMuted },
    identityText: { flex: 1, minWidth: 200, gap: 4 },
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
    name: {
      ...textStart,
      fontSize: isTablet ? typography.h3 : typography.h4,
      fontFamily: fonts.extraBold,
      color: c.text,
    },
    desc: {
      ...textStart,
      fontSize: typography.small,
      fontFamily: fonts.medium,
      color: c.textMuted,
      lineHeight: 20,
    },
    countBlock: {
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.md,
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    countCaption: {
      fontFamily: fonts.bold,
      fontSize: typography.caption,
      color: c.textMuted,
    },
    countValue: {
      fontFamily: fonts.extraBold,
      fontSize: typography.h3,
      color: c.text,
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
  });
}

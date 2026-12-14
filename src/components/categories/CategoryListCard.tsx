import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { AppBadge, AppIcon } from '@/components/ui';
import { elevation } from '@/constants/elevation';
import { useColors } from '@/hooks/useColors';
import { useLocaleStore } from '@/store/localeStore';
import { resolveMediaUrl } from '@/utils/media';
import { numberText } from '@/utils/format';
import { chevronForwardIcon } from '@/utils/rtl';
import { flexRow, textStart, appWritingDirection } from '@/constants/layout';
import type { Category } from '@/types/api';
import { createCategoryStyles } from './categoryStyles';
import { Text } from '@/components/ui/AppText';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';

type CardVariant = 'compact' | 'grid';

type Props = {
  category: Category;
  canManage: boolean;
  onPress: () => void;
  onEdit?: () => void;
  variant?: CardVariant;
};

export function CategoryListCard({ category, canManage, onPress, onEdit, variant = 'compact' }: Props) {
  const c = useColors();
  const language = useLocaleStore((s) => s.language);
  const styles = useMemo(() => createCategoryStyles(c), [c]);
  const extra = useMemo(() => createExtraStyles(c), [c]);
  const thumb = resolveMediaUrl(category.image);
  const isActive = category.active !== false;
  const productCount = Number(category.products_count ?? 0);
  const handleLongPress = canManage && onEdit ? onEdit : undefined;
  const activeLabel =
    language === 'fr' ? (isActive ? 'Active' : 'Inactive') : language === 'en' ? (isActive ? 'Active' : 'Inactive') : (isActive ? 'نشط' : 'غير نشط');
  const countLabel =
    language === 'fr'
      ? `${numberText(productCount)} ${productCount === 1 ? 'produit' : 'produits'}`
      : language === 'en'
        ? `${numberText(productCount)} ${productCount === 1 ? 'product' : 'products'}`
        : `${numberText(productCount)} منتج`;
  const noDescLabel = language === 'fr' ? 'Sans description' : language === 'en' ? 'No description' : 'تصنيف منتجات نقطة البيع';

  const badgeTone = isActive ? 'success' : 'warning';

  if (variant === 'grid') {
    return (
      <View style={[extra.gridCard, elevation(c, 'sm')]}>
        <Pressable
          onPress={onPress}
          onLongPress={handleLongPress}
          style={({ pressed }) => [extra.gridPressable, pressed && { opacity: 0.92 }]}
        >
          {thumb ? (
            <View style={extra.gridThumbWrap}>
              <Image source={{ uri: thumb }} style={extra.gridThumb} contentFit="cover" cachePolicy="memory-disk" />
              <View style={extra.floatingBadge}>
                <AppBadge label={activeLabel} tone={badgeTone} dot />
              </View>
            </View>
          ) : (
            <View style={extra.gridHeaderRow}>
              <View
                style={[
                  extra.gridIconWell,
                  {
                    backgroundColor: isActive ? c.softPrimary : c.softWarning,
                    borderColor: isActive ? c.softPrimaryBorder : c.softWarningBorder,
                  },
                ]}
              >
                <AppIcon
                  name="category"
                  size={20}
                  color={isActive ? c.primary : c.warning}
                  weight="duotone"
                />
              </View>
              <AppBadge label={activeLabel} tone={badgeTone} dot />
            </View>
          )}

          <View style={extra.gridCopy}>
            <Text style={extra.gridTitle} numberOfLines={2}>
              {category.name}
            </Text>
            <Text style={extra.gridDesc} numberOfLines={1}>
              {category.description?.trim() || noDescLabel}
            </Text>
          </View>

          <View style={extra.gridFooter}>
            <View style={[extra.countPill, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
              <AppIcon name="inventory-2" size={14} color={c.textMuted} />
              <Text translate={false} style={extra.gridQty}>{countLabel}</Text>
            </View>

            <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
              {category.sort_order != null ? (
                <Text style={extra.sortMeta}>{`POS #${numberText(category.sort_order)}`}</Text>
              ) : null}
              {canManage && onEdit ? (
                <Pressable
                  onPress={onEdit}
                  hitSlop={6}
                  style={[extra.quickIconBtn, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}
                  accessibilityRole="button"
                  accessibilityLabel={`تعديل ${category.name}`}
                >
                  <AppIcon name="edit" size={14} color={c.textSecondary} />
                </Pressable>
              ) : null}
            </View>
          </View>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.categoryCard}>
      <Pressable
        onPress={onPress}
        onLongPress={handleLongPress}
        style={({ pressed }) => [styles.cardPressable, extra.compactPressable, pressed && { opacity: 0.92 }]}
      >
        <View style={styles.cardTop}>
          {thumb ? (
            <Image source={{ uri: thumb }} style={[styles.thumb, extra.compactThumb]} contentFit="cover" cachePolicy="memory-disk" />
          ) : (
            <View style={[styles.thumbPlaceholder, extra.compactThumb]}>
              <AppIcon name="category" size={20} color={c.accent} weight="duotone" />
            </View>
          )}
          <View style={styles.cardBody}>
            <View style={extra.titleRow}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {category.name}
              </Text>
              <AppBadge label={activeLabel} tone={badgeTone} dot />
            </View>
            <Text translate={false} style={styles.cardDesc} numberOfLines={1}>
              {category.description?.trim() || noDescLabel}
              {` • ${countLabel}`}
            </Text>
          </View>
          <View style={styles.cardChevron}>
            <AppIcon name={chevronForwardIcon()} size={18} color={c.textCaption} />
          </View>
        </View>
      </Pressable>
    </View>
  );
}

function createExtraStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    titleRow: { ...flexRow, alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
    compactPressable: { paddingBottom: spacing.sm },
    compactThumb: { width: 48, height: 48, borderRadius: radius.md },
    gridCard: {
      flex: 1,
      marginBottom: 0,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    gridPressable: {
      padding: spacing.md,
      gap: spacing.sm + 2,
      flex: 1,
      justifyContent: 'space-between',
    },
    gridThumbWrap: {
      position: 'relative',
      width: '100%',
      height: 108,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: c.surfaceMuted,
    },
    gridThumb: { width: '100%', height: '100%' },
    floatingBadge: {
      position: 'absolute',
      top: spacing.xs,
      end: spacing.xs,
    },
    gridHeaderRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    gridIconWell: {
      width: 42,
      height: 42,
      borderRadius: radius.md,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gridCopy: {
      gap: 3,
    },
    gridTitle: {
      ...textStart,
      fontSize: typography.body,
      fontFamily: fonts.bold,
      color: c.text,
      lineHeight: 22,
    },
    gridDesc: {
      ...textStart,
      fontSize: typography.caption,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    gridFooter: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.borderSubtle,
    },
    countPill: {
      ...flexRow,
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      borderRadius: radius.pill,
      borderWidth: 1,
    },
    quickIconBtn: {
      width: 28,
      height: 28,
      borderRadius: radius.sm,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sortMeta: {
      fontSize: typography.caption,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    gridQty: {
      fontSize: typography.caption,
      fontFamily: fonts.bold,
      color: c.textSecondary,
      writingDirection: appWritingDirection,
    },
  });
}

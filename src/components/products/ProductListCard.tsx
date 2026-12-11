import React, { useMemo } from 'react';
import { Text } from '@/components/ui/AppText';
import {
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppBadge } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { resolveMediaUrl } from '@/utils/media';
import { money, numberText } from '@/utils/format';
import { chevronForwardIcon } from '@/utils/rtl';
import type { Product } from '@/types/api';
import { createCategoryStyles } from '@/components/categories/categoryStyles';
import { getProductBadge, getProductPrices, getProductQuantity } from './productUtils';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart, appWritingDirection } from '@/constants/layout';

type CardVariant = 'full' | 'compact' | 'grid';

type Props = {
  product: Product;
  canManage: boolean;
  onPress: () => void;
  onEdit?: () => void;
  onInsights?: () => void;
  variant?: CardVariant;
};

export function ProductListCard({
  product,
  canManage,
  onPress,
  onEdit,
  onInsights,
  variant = 'compact',
}: Props) {
  const c = useColors();
  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const uncategorizedLabel =
    lang === 'fr' ? 'Sans catégorie' : lang === 'en' ? 'Uncategorized' : 'بدون تصنيف';
  const availLabel =
    lang === 'fr' ? 'Stock' : lang === 'en' ? 'Avail.' : 'متاح';
  const styles = useMemo(() => createCategoryStyles(c), [c]);
  const extra = useMemo(() => createExtraStyles(c), [c]);
  const thumb = resolveMediaUrl(product.image);
  const badge = getProductBadge(product);
  const prices = getProductPrices(product);
  const qty = getProductQuantity(product);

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

  const handleLongPress = canManage && onEdit ? onEdit : undefined;

  if (variant === 'compact') {
    return (
      <EntityRow
        primary={product.name}
        secondary={`${product.category?.name ?? uncategorizedLabel} · ${availLabel} ${numberText(qty)}`}
        imageUri={thumb}
        fallback={<AppIcon name="inventory-2" size={18} color={c.accent} weight="duotone" />}
        amount={prices.display}
        currency="ج.م"
        badgeLabel={badge.label}
        badgeTone={badgeTone}
        onPress={onPress}
        onLongPress={handleLongPress}
      />
    );
  }

  if (variant === 'grid') {
    return (
      <View style={[styles.categoryCard, extra.gridCard]}>
        <Pressable
          onPress={onPress}
          onLongPress={handleLongPress}
          style={({ pressed }) => [extra.gridPressable, pressed && { opacity: 0.92 }]}
        >
          {thumb ? (
            <Image source={{ uri: thumb }} style={extra.gridThumb} contentFit="cover" cachePolicy="memory-disk" />
          ) : (
            <View style={extra.gridThumbPlaceholder}>
              <AppIcon name="inventory-2" size={30} color={c.accent} weight="duotone" />
            </View>
          )}
          <Text style={extra.gridTitle} numberOfLines={2}>
            {product.name}
          </Text>
          <Text numeric style={extra.gridPrice}>
            {product.product_role === 'raw_material' &&
            Number(prices.display) === 0 &&
            Number(product.cost_price ?? product.avg_cost ?? 0) > 0
              ? money(product.cost_price ?? product.avg_cost)
              : money(prices.display)}
          </Text>
          <View style={extra.gridFooter}>
            <AppBadge label={badge.label} tone={badgeTone} dot />
            <Text translate={false} style={extra.gridQty}>
              {`${availLabel}: ${numberText(qty)}`}
            </Text>
          </View>
        </Pressable>
      </View>
    );
  }

  const showActions = (canManage && onEdit) || onInsights;

  return (
    <View style={styles.categoryCard}>
      <Pressable
        onPress={onPress}
        onLongPress={handleLongPress}
        style={({ pressed }) => [
          styles.cardPressable,
          pressed && { opacity: 0.92 },
        ]}
      >
        <View style={styles.cardTop}>
          {thumb ? (
            <Image
              source={{ uri: thumb }}
              style={styles.thumb}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
          ) : (
            <View style={styles.thumbPlaceholder}>
              <AppIcon name="inventory-2" size={26} color={c.accent} weight="duotone" />
            </View>
          )}
          <View style={styles.cardBody}>
            <View style={extra.titleRow}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {product.name}
              </Text>
              <AppBadge label={badge.label} tone={badgeTone} dot />
            </View>
            <Text style={styles.cardDesc} numberOfLines={1}>
              {product.category?.name ?? uncategorizedLabel}
            </Text>
            <View style={extra.priceRow}>
              <Text numeric style={extra.priceMain}>
                {money(prices.display)}
              </Text>
              {prices.compare != null ? (
                <Text numeric style={extra.priceCompare}>{money(prices.compare)}</Text>
              ) : null}
            </View>
            <Text style={styles.cardMeta}>
              باركود: {(product.barcodes ?? []).filter(Boolean).join('، ') || product.barcode || '—'} • متاح: {numberText(qty)}
            </Text>
          </View>
          <View style={styles.cardChevron}>
            <AppIcon name={chevronForwardIcon()} size={18} color={c.textCaption} />
          </View>
        </View>
      </Pressable>

      {showActions ? (
        <View style={styles.cardActions}>
          {onInsights ? (
            <Pressable onPress={onInsights} style={styles.actionBtn}>
              <AppIcon name="insights" size={18} color={c.textMuted} />
              <Text style={styles.actionText}>تحليلات</Text>
            </Pressable>
          ) : null}
          {canManage && onEdit ? (
            <Pressable onPress={onEdit} style={[styles.actionBtn, styles.actionBtnPrimary]}>
              <AppIcon name="edit" size={18} color={c.accent} />
              <Text style={[styles.actionText, styles.actionTextPrimary]}>تعديل</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function createExtraStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    titleRow: { ...flexRow, alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
    priceRow: { ...textStart, ...flexRow, alignItems: 'baseline', gap: spacing.sm, marginTop: spacing.xs },
    priceMain: {
      fontSize: typography.body,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      color: c.text,
      writingDirection: appWritingDirection,
    },
    priceMainCompact: {
      fontSize: typography.body,
    },
    priceCompare: {
      fontSize: typography.tiny,
      fontFamily: fonts.medium,
      color: c.textCaption,
      textDecorationLine: 'line-through',
      writingDirection: appWritingDirection,
    },
    compactPressable: {
      minHeight: 76,
    },
    compactThumb: {
      width: 48,
      height: 48,
      borderRadius: radius.md,
    },
    gridCard: {
      flex: 1,
      marginBottom: 0,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    gridPressable: {
      padding: spacing.md,
      gap: spacing.sm,
      flex: 1,
    },
    gridThumb: {
      width: '100%',
      height: 96,
      borderRadius: radius.lg,
    },
    gridThumbPlaceholder: {
      width: '100%',
      height: 96,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surfaceMuted,
    },
    gridTitle: {
      ...textStart,
      fontSize: typography.small,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.text,
      minHeight: 36,
    },
    gridPrice: {
      ...textStart,
      fontSize: typography.body,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      color: c.text,
      writingDirection: appWritingDirection,
    },
    gridFooter: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
    },
    gridQty: {
      fontSize: typography.tiny,
      fontFamily: fonts.medium,
      color: c.textMuted,
      writingDirection: appWritingDirection,
    },
  });
}

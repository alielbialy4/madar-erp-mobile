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
import { EntityRow, FinancialValue } from '@/components/madar';
import { elevation } from '@/constants/elevation';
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
    const resolvedPrice =
      product.product_role === 'raw_material' &&
      Number(prices.display) === 0 &&
      Number(product.cost_price ?? product.avg_cost ?? 0) > 0
        ? Number(product.cost_price ?? product.avg_cost ?? 0)
        : Number(prices.display ?? 0);
    const isRaw =
      product.product_role === 'raw_material' ||
      product.product_role === 'packaging_material' ||
      product.product_role === 'semi_finished';
    const wellBg =
      badgeTone === 'danger'
        ? c.softDanger
        : badgeTone === 'warning'
          ? c.softWarning
          : badgeTone === 'info'
            ? c.softInfo
            : c.softPrimary;
    const wellBorder =
      badgeTone === 'danger'
        ? c.softDangerBorder
        : badgeTone === 'warning'
          ? c.softWarningBorder
          : badgeTone === 'info'
            ? c.softInfoBorder
            : c.softPrimaryBorder;
    const wellColor =
      badgeTone === 'danger'
        ? c.danger
        : badgeTone === 'warning'
          ? c.warning
          : badgeTone === 'info'
            ? c.info
            : c.primary;
    const subtitleLabel = isRaw
      ? product.product_role === 'packaging_material'
        ? 'مواد تعبئة وتغليف'
        : product.product_role === 'semi_finished'
          ? 'نصف مُصنّع'
          : 'خامة مخزنية'
      : product.category?.name ?? uncategorizedLabel;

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
                <AppBadge label={badge.label} tone={badgeTone} dot />
              </View>
            </View>
          ) : (
            <View style={extra.gridHeaderRow}>
              <View style={[extra.gridIconWell, { backgroundColor: wellBg, borderColor: wellBorder }]}>
                <AppIcon
                  name={isRaw ? 'science' : product.inventory_mode === 'recipe_product' ? 'restaurant-menu' : 'inventory-2'}
                  size={20}
                  color={wellColor}
                  weight="duotone"
                />
              </View>
              <AppBadge label={badge.label} tone={badgeTone} dot />
            </View>
          )}

          <View style={extra.gridCopy}>
            <Text style={extra.gridTitle} numberOfLines={2}>
              {product.name}
            </Text>
            <Text style={extra.gridSub} numberOfLines={1}>
              {subtitleLabel}
              {product.barcode ? ` · \u2066${product.barcode}\u2069` : ''}
            </Text>
          </View>

          <View style={extra.gridFooter}>
            <View style={{ gap: 2 }}>
              <FinancialValue amount={resolvedPrice} currency="ج.م" level="value" />
              {prices.compare != null ? (
                <Text numeric style={extra.priceCompare}>{money(prices.compare)}</Text>
              ) : null}
            </View>
            <View style={extra.gridMetaRight}>
              <View style={[extra.qtyPill, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                <Text translate={false} style={extra.gridQty}>
                  {`${availLabel}: ${numberText(qty)}`}
                </Text>
              </View>
              {canManage && onEdit ? (
                <Pressable
                  onPress={onEdit}
                  hitSlop={6}
                  style={[extra.quickIconBtn, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}
                  accessibilityRole="button"
                  accessibilityLabel={`تعديل ${product.name}`}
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
      height: 112,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: c.surfaceMuted,
    },
    gridThumb: {
      width: '100%',
      height: '100%',
    },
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
      width: 40,
      height: 40,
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
    gridSub: {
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
    gridMetaRight: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xxs + 2,
    },
    qtyPill: {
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
    gridQty: {
      fontSize: typography.caption,
      fontFamily: fonts.bold,
      color: c.textSecondary,
      writingDirection: appWritingDirection,
    },
  });
}

import React, { useCallback, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { PosFlexGrid, posGridColumns } from '@/components/pos/PosFlexGrid';
import { AppText as Text } from '@/components/ui/AppText';
import { AppBadge, AppButton, AppSearchField } from '@/components/ui';
import { AppEmptyState } from '@/components/feedback';
import { flexRow, rtlDirection, textLtr, textStart, appWritingDirection } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import type { Product } from '@/types/api';
import { money, numberText } from '@/utils/format';
import { priceDefiningRange, unitSellingPrice } from '@/utils/posUnitPrice';
import { channelUnitPriceFromProduct } from '@/utils/salesChannelPricing';
import { resolveMediaUrl } from '@/utils/media';
import { buildCategoryThumbnailMap } from '@/utils/posCatalogMedia';
import { chevronForwardIcon } from '@/utils/rtl';
import { usePosStore } from '@/store/posStore';
import { SalesChannelChips } from '@/components/pos/SalesChannelChips';

type CategoryItem = { id: string; name: string; image?: string | null };

function availableQty(product: Product): number | null {
  const mode = product.inventory_mode ?? (product.track_inventory === false ? 'non_stock' : 'stock_product');
  if (mode !== 'stock_product') return null;
  const raw = product.branch_available_quantity ?? product.available_quantity ?? product.stock_quantity;
  if (raw === undefined || raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

type CatalogStyles = ReturnType<typeof createStyles>;

const ProductTile = React.memo(function ProductTile({
  product,
  inCart,
  styles,
  colors,
  salesChannelId,
  onPress,
}: {
  product: Product;
  inCart: number;
  styles: CatalogStyles;
  colors: AppColors;
  salesChannelId?: string | null;
  onPress: (product: Product) => void;
}) {
  const mode = product.inventory_mode ?? (product.track_inventory === false ? 'non_stock' : 'stock_product');
  const qty = availableQty(product);
  const low = qty !== null && qty <= Number(product.min_stock_alert ?? 0);
  const hasOptions = Boolean(product.option_groups?.some((group) => group.options?.length));
  const channelPrepared = !salesChannelId || Boolean(product.sales_channel_pricing?.[salesChannelId]?.token);
  const priceRange = salesChannelId ? null : priceDefiningRange(product);
  const displayPrice = !channelPrepared
    ? 'غير مسعّر للقناة'
    : priceRange
      ? priceRange.min === priceRange.max
        ? money(priceRange.min)
        : `من ${money(priceRange.min)}`
      : money(
          salesChannelId
            ? channelUnitPriceFromProduct(product, salesChannelId)
            : unitSellingPrice(product),
        );
  const recipe = mode === 'recipe_product';
  const thumb = resolveMediaUrl(product.image);

  return (
    <Pressable
      onPress={() => (channelPrepared ? onPress(product) : undefined)}
      disabled={!channelPrepared}
      style={({ pressed }) => [
        styles.productTile,
        inCart > 0 && styles.productTileSelected,
        !channelPrepared && styles.productTileDisabled,
        pressed && channelPrepared && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !channelPrepared }}
      accessibilityLabel={`${product.name}، ${displayPrice}${inCart ? `، ${numberText(inCart)} في السلة` : ''}`}
    >
      <View style={[styles.productMedia, inCart > 0 && styles.productMediaSelected]}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={styles.productThumb} contentFit="cover" recyclingKey={thumb} />
        ) : (
          <View style={styles.productThumbPlaceholder}>
            <View style={[styles.productMonogramCircle, { backgroundColor: inCart > 0 ? colors.primary : colors.heroNavy }]}>
              <Text style={[styles.productLetter, { color: colors.onPrimary }]}>{product.name.charAt(0)}</Text>
            </View>
          </View>
        )}
        {inCart > 0 ? (
          <View style={[styles.inCartPill, { backgroundColor: colors.primary }]}>
            <Text style={[styles.inCartPillText, { color: colors.onPrimary }]}>×{numberText(inCart)}</Text>
          </View>
        ) : null}
        {(low || recipe || hasOptions) ? (
          <View style={styles.mediaBadgeTop}>
            {low ? <AppBadge label="منخفض" tone="warning" /> : null}
            {!low && recipe ? <AppBadge label="وصفة" tone="info" /> : null}
            {!low && !recipe && hasOptions ? <AppBadge label="خيارات" tone="neutral" /> : null}
          </View>
        ) : null}
      </View>
      <View style={styles.productBody}>
        <Text style={styles.productName} numberOfLines={2} translate={false}>
          {product.name}
        </Text>
        <View style={styles.productFooter}>
          <View style={styles.productValue}>
            <Text style={[styles.productPrice, inCart > 0 && { color: colors.primary }]} numberOfLines={1} translate={false}>
              {displayPrice}
            </Text>
            <Text style={styles.productQty} numberOfLines={1}>
              {qty == null ? 'غير مخزني' : `${numberText(qty)} متاح`}
            </Text>
          </View>
          <View style={[styles.addMark, inCart > 0 && styles.addMarkActive]}>
            <MaterialIcons
              name={inCart > 0 ? 'add-shopping-cart' : 'add'}
              size={18}
              color={colors.onPrimary}
            />
          </View>
        </View>
      </View>
    </Pressable>
  );
});

const CategoryTile = React.memo(function CategoryTile({
  item,
  count,
  thumb,
  styles,
  colors,
  onPress,
}: {
  item: CategoryItem;
  count: number;
  thumb: string | null;
  styles: CatalogStyles;
  colors: AppColors;
  onPress: () => void;
}) {
  const all = item.id === 'all';
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.categoryTile, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}، ${numberText(count)} منتج`}
    >
      {thumb ? (
        <Image source={{ uri: thumb }} style={styles.categoryThumb} contentFit="cover" recyclingKey={thumb} />
      ) : (
        <View style={styles.categoryThumbPlaceholder}>
          <MaterialIcons name={all ? 'apps' : 'category'} size={22} color={colors.textMuted} />
        </View>
      )}
      <View style={styles.categoryBody}>
        <Text style={styles.categoryName} numberOfLines={2} translate={false}>
          {item.name}
        </Text>
        <Text style={styles.categoryCount}>{`${numberText(count)}\u00A0منتج`}</Text>
      </View>
      <MaterialIcons name={chevronForwardIcon()} size={18} color={colors.textCaption} />
    </Pressable>
  );
});

type Props = {
  query: string;
  onQueryChange: (v: string) => void;
  categories: CategoryItem[];
  categoryId: string;
  onCategoryChange: (id: string) => void;
  showCategoryCards: boolean;
  onShowCategoryCards: () => void;
  onShowAllProducts: () => void;
  onSelectCategory: (id: string) => void;
  products: Product[];
  productQuantities?: Record<number, number>;
  onProductPress: (product: Product) => void;
  /** Return true when a scan matched and the search field should clear. */
  onBarcodeScan?: (code: string) => boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onExitCategory?: () => void;
  activeCategoryName?: string | null;
  variant?: 'default' | 'tablet';
  containerWidth?: number;
  bottomInset?: number;
};

function PosCatalogPanelInner({
  query,
  onQueryChange,
  categories,
  categoryId,
  onCategoryChange,
  showCategoryCards,
  onShowAllProducts,
  onSelectCategory,
  products,
  productQuantities = {},
  onProductPress,
  onBarcodeScan,
  refreshing,
  onRefresh,
  onExitCategory,
  activeCategoryName,
  variant = 'default',
  containerWidth = 0,
  bottomInset,
}: Props) {
  const c = useColors();
  const { width: winWidth } = useWindowDimensions();
  const salesChannelId = usePosStore((state) => state.salesChannelId);
  const tablet = variant === 'tablet';
  const styles = useMemo(() => createStyles(c, tablet), [c, tablet]);
  const gridWidth = containerWidth > 0 ? containerWidth : winWidth;
  const columns = posGridColumns(gridWidth, tablet);
  const isSearching = query.trim().length > 0;
  const showCategoryRoot = showCategoryCards && !isSearching;
  const showExitCategory = !showCategoryRoot && categoryId !== 'all' && Boolean(onExitCategory);

  const categoryCards = useMemo(() => [{ id: 'all', name: 'كل المنتجات' }, ...categories], [categories]);
  const categoryThumbnails = useMemo(() => buildCategoryThumbnailMap(categories, products), [categories, products]);
  const productCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const product of products) {
      const id = product.category_id != null ? String(product.category_id) : null;
      if (id) map[id] = (map[id] ?? 0) + 1;
    }
    return map;
  }, [products]);
  const chipItems = useMemo(() => [{ id: 'all', name: 'الكل' }, ...categories], [categories]);
  const browseTitle = isSearching
    ? 'نتائج البحث'
    : activeCategoryName ?? (categoryId === 'all' ? 'كل المنتجات' : 'المنتجات');

  const tryBarcodeSubmit = () => {
    const code = query.trim();
    if (!code || !onBarcodeScan) return;
    if (onBarcodeScan(code)) onQueryChange('');
  };

  const searchHeader = (
    <View style={styles.searchRow}>
      <View style={styles.searchSlot}>
        <AppSearchField
          value={query}
          onChangeText={onQueryChange}
          placeholder="بحث باسم المنتج أو الباركود..."
          compact
          onSubmitEditing={tryBarcodeSubmit}
          blurOnSubmit={false}
        />
      </View>
      <Pressable
        style={[styles.scanButton, Boolean(onBarcodeScan && query.trim()) && { backgroundColor: c.signatureNavy, borderColor: c.signatureNavy }]}
        accessibilityLabel="قراءة باركود"
        onPress={tryBarcodeSubmit}
        disabled={!onBarcodeScan || !query.trim()}
      >
        <MaterialIcons name="qr-code-scanner" size={22} color={onBarcodeScan && query.trim() ? c.onPrimary : c.primary} />
      </Pressable>
    </View>
  );

  const sectionHeading = (title: string, count: number) => (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionCopy}>
        <Text style={styles.sectionTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.sectionMeta}>{`${numberText(count)}\u00A0عنصر`}</Text>
      </View>
      {showExitCategory ? (
        <AppButton title="التصنيفات" variant="outline" size="sm" onPress={onExitCategory} />
      ) : null}
    </View>
  );

  const categoryHeader = (
    <View style={styles.headerBlock}>
      {searchHeader}
      {!tablet ? <SalesChannelChips showExternalReferenceInput={false} /> : null}
      {sectionHeading('التصنيفات', categoryCards.length)}
    </View>
  );

  const productHeader = (
    <View style={styles.headerBlock}>
      {searchHeader}
      {!tablet ? <SalesChannelChips showExternalReferenceInput={false} /> : null}
      {sectionHeading(browseTitle, products.length)}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled>
        <View style={[styles.chipsRow, rtlDirection]}>
          {chipItems.map((item) => {
            const active = categoryId === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => onCategoryChange(item.id)}
                style={[styles.chip, active && styles.chipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );

  const renderCategory = useCallback(
    ({ item }: { item: CategoryItem }) => {
      const all = item.id === 'all';
      const thumb = all ? null : categoryThumbnails[item.id] ?? resolveMediaUrl(item.image);
      const count = all ? products.length : productCounts[item.id] ?? 0;
      return (
        <CategoryTile
          item={item}
          count={count}
          thumb={thumb}
          styles={styles}
          colors={c}
          onPress={() => (all ? onShowAllProducts() : onSelectCategory(item.id))}
        />
      );
    },
    [c, categoryThumbnails, onSelectCategory, onShowAllProducts, productCounts, products.length, styles],
  );

  const renderProduct = useCallback(
    ({ item }: { item: Product }) => (
      <ProductTile
        product={item}
        inCart={productQuantities[item.id] ?? 0}
        styles={styles}
        colors={c}
        salesChannelId={salesChannelId}
        onPress={onProductPress}
      />
    ),
    [c, onProductPress, productQuantities, salesChannelId, styles],
  );

  if (showCategoryRoot) {
    return (
      <View style={styles.panel}>
        <PosFlexGrid
          data={categoryCards}
          columns={columns}
          containerWidth={gridWidth}
          bottomPadding={bottomInset}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={categoryHeader}
          ListEmptyComponent={<AppEmptyState title="لا توجد تصنيفات" message="لا توجد أقسام متاحة في هذا الفرع." />}
          renderItem={renderCategory}
        />
      </View>
    );
  }

  return (
    <View style={styles.panel}>
      <PosFlexGrid
        data={products}
        columns={columns}
        containerWidth={gridWidth}
        bottomPadding={bottomInset}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={productHeader}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListEmptyComponent={
          <AppEmptyState
            title={isSearching ? 'لا توجد منتجات مطابقة' : 'لا توجد منتجات'}
            message={isSearching ? 'جرّب كلمة أخرى أو امسح البحث.' : 'جرّب تصنيفاً آخر أو عدّل البحث.'}
          />
        }
        renderItem={renderProduct}
      />
    </View>
  );
}

export const PosCatalogPanel = React.memo(PosCatalogPanelInner);

function createStyles(c: AppColors, tablet: boolean) {
  return StyleSheet.create({
    panel: { flex: 1, minWidth: 0, minHeight: 0, ...rtlDirection },
    headerBlock: { gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.md },
    searchRow: { ...flexRow, alignItems: 'center', gap: spacing.sm },
    searchSlot: { flex: 1, minWidth: 0 },
    scanButton: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.softPrimary,
      borderWidth: 1,
      borderColor: c.border,
    },
    sectionHeading: { ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    sectionCopy: { flex: 1, minWidth: 0, gap: 2 },
    sectionTitle: { ...textStart, color: c.text, fontFamily: fonts.extraBold, fontWeight: '800', fontSize: tablet ? typography.sectionTitle : typography.cardTitle },
    sectionMeta: { ...textStart, color: c.textCaption, fontFamily: fonts.medium, fontSize: typography.caption },
    chipsRow: { ...flexRow, gap: spacing.xs, paddingVertical: spacing.xs },
    chip: {
      minHeight: 38,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
    },
    chipActive: { backgroundColor: c.signatureNavy, borderColor: c.signatureNavy, borderWidth: 1 },
    chipText: { color: c.textMuted, fontFamily: fonts.bold, fontSize: typography.small, writingDirection: appWritingDirection },
    chipTextActive: { color: c.onPrimary, fontFamily: fonts.bold, fontWeight: '700' },
    categoryTile: {
      ...flexRow,
      minHeight: tablet ? 90 : 82,
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      overflow: 'hidden',
    },
    categoryThumb: { width: tablet ? 48 : 42, height: tablet ? 48 : 42, borderRadius: radius.lg },
    categoryThumbPlaceholder: { width: tablet ? 48 : 42, height: tablet ? 48 : 42, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: c.softPrimary },
    categoryBody: { flex: 1, minWidth: 0, gap: 3 },
    categoryName: { ...textStart, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.small, lineHeight: 18 },
    categoryCount: { ...textStart, color: c.textCaption, fontFamily: fonts.medium, fontSize: typography.micro },
    productTile: {
      minHeight: tablet ? 196 : 184,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      overflow: 'hidden',
    },
    productTileSelected: {
      borderColor: c.primary,
      borderWidth: 2,
      backgroundColor: c.surface,
    },
    productTileDisabled: {
      opacity: 0.55,
    },
    productMedia: {
      height: tablet ? 96 : 86,
      width: '100%',
      backgroundColor: c.softPrimary,
      position: 'relative',
      overflow: 'hidden',
    },
    productMediaSelected: {
      backgroundColor: c.surfaceMuted,
    },
    productThumb: { width: '100%', height: '100%' },
    productThumbPlaceholder: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.softPrimary,
    },
    productMonogramCircle: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    productLetter: { fontFamily: fonts.extraBold, fontWeight: '800', fontSize: 18 },
    inCartPill: {
      position: 'absolute',
      top: spacing.xs,
      start: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      borderRadius: radius.pill,
    },
    inCartPillText: {
      fontFamily: fonts.extraBold,
      fontSize: 11,
      fontWeight: '800',
    },
    mediaBadgeTop: {
      position: 'absolute',
      top: spacing.xs,
      end: spacing.xs,
      gap: 4,
    },
    productBody: {
      flex: 1,
      padding: spacing.md,
      gap: spacing.sm,
      justifyContent: 'space-between',
    },
    productName: { ...textStart, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.small, lineHeight: 19, minHeight: 38 },
    productFooter: { ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    productValue: { flex: 1, minWidth: 0, gap: 2 },
    productPrice: { ...textLtr, color: c.text, fontFamily: fonts.extraBold, fontWeight: '800', fontSize: typography.body },
    productQty: { ...textStart, color: c.textCaption, fontFamily: fonts.medium, fontSize: typography.micro },
    addMark: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.primary,
    },
    addMarkActive: {
      backgroundColor: c.signatureNavy,
    },
    pressed: { opacity: 0.85 },
  });
}

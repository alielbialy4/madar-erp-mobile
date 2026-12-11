import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Image } from 'expo-image';
import { AppIcon } from '@/components/ui/AppIcon';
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
import { resolveMediaUrl } from '@/utils/media';
import { buildCategoryThumbnailMap } from '@/utils/posCatalogMedia';
import { chevronForwardIcon } from '@/utils/rtl';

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
  lang,
  onPress,
}: {
  product: Product;
  inCart: number;
  styles: CatalogStyles;
  colors: AppColors;
  lang: string;
  onPress: (product: Product) => void;
}) {
  const mode = product.inventory_mode ?? (product.track_inventory === false ? 'non_stock' : 'stock_product');
  const qty = availableQty(product);
  const low = qty !== null && qty <= Number(product.min_stock_alert ?? 0);
  const hasOptions = Boolean(product.option_groups?.some((group) => group.options?.length));
  const priceRange = priceDefiningRange(product);
  const fromWord = lang === 'fr' ? 'À partir de' : lang === 'en' ? 'From' : 'من';
  const displayPrice = priceRange
    ? priceRange.min === priceRange.max
      ? money(priceRange.min)
      : `${fromWord} ${money(priceRange.min)}`
    : money(unitSellingPrice(product));
  const recipe = mode === 'recipe_product';
  const thumb = resolveMediaUrl(product.image);
  const inCartBadge =
    lang === 'fr'
      ? `×${numberText(inCart)} panier`
      : lang === 'en'
        ? `×${numberText(inCart)} in cart`
        : `×${numberText(inCart)} في السلة`;
  const lowBadge = lang === 'fr' ? 'Stock faible' : lang === 'en' ? 'Low stock' : 'مخزون منخفض';
  const recipeBadge = lang === 'fr' ? 'Recette' : lang === 'en' ? 'Recipe' : 'وصفة';
  const optionsBadge = lang === 'fr' ? 'Options' : lang === 'en' ? 'Options' : 'خيارات';
  const qtyText =
    qty == null
      ? lang === 'fr'
        ? 'Hors stock'
        : lang === 'en'
          ? 'Non-stock'
          : 'غير مخزني'
      : lang === 'fr'
        ? `${numberText(qty)} dispo`
        : lang === 'en'
          ? `${numberText(qty)} avail.`
          : `${numberText(qty)} متاح`;

  return (
    <Pressable
      onPress={() => onPress(product)}
      style={({ pressed }) => [styles.productTile, inCart > 0 && styles.productTileSelected, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${product.name}, ${displayPrice}${inCart ? `, ${inCartBadge}` : ''}`}
    >
      <View style={styles.productTop}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={styles.productThumb} contentFit="cover" recyclingKey={thumb} />
        ) : (
          <View style={styles.productThumbPlaceholder}>
            <Text style={styles.productLetter}>{product.name.charAt(0)}</Text>
          </View>
        )}
        <View style={styles.productState}>
          {inCart > 0 ? <AppBadge label={inCartBadge} tone="info" /> : null}
          {low ? <AppBadge label={lowBadge} tone="warning" /> : null}
          {!low && recipe ? <AppBadge label={recipeBadge} tone="warning" /> : null}
          {!low && !recipe && hasOptions ? <AppBadge label={optionsBadge} tone="neutral" /> : null}
        </View>
      </View>
      <Text style={styles.productName} numberOfLines={2} translate={false}>
        {product.name}
      </Text>
      <View style={styles.productFooter}>
        <View style={styles.productValue}>
          <Text numeric style={styles.productPrice} numberOfLines={1} translate={false}>
            {displayPrice}
          </Text>
          <Text translate={false} style={styles.productQty} numberOfLines={1}>
            {qtyText}
          </Text>
        </View>
        <View style={[styles.addMark, inCart > 0 && styles.addMarkActive]}>
          <AppIcon
            name={inCart > 0 ? 'add-shopping-cart' : 'add'}
            size={17}
            color={inCart > 0 ? colors.onPrimary : colors.text}
            weight={inCart > 0 ? 'fill' : 'bold'}
          />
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
  lang,
  onPress,
}: {
  item: CategoryItem;
  count: number;
  thumb: string | null;
  styles: CatalogStyles;
  colors: AppColors;
  lang: string;
  onPress: () => void;
}) {
  const all = item.id === 'all';
  const countLabel =
    lang === 'fr'
      ? `${numberText(count)} ${count === 1 ? 'produit' : 'produits'}`
      : lang === 'en'
        ? `${numberText(count)} ${count === 1 ? 'product' : 'products'}`
        : `${numberText(count)} منتج`;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.categoryTile, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${countLabel}`}
    >
      {thumb ? (
        <Image source={{ uri: thumb }} style={styles.categoryThumb} contentFit="cover" recyclingKey={thumb} />
      ) : (
        <View style={styles.categoryThumbPlaceholder}>
          <AppIcon name={all ? 'apps' : 'category'} size={22} color={colors.accent} weight="duotone" />
        </View>
      )}
      <View style={styles.categoryBody}>
        <Text style={styles.categoryName} numberOfLines={2} translate={false}>
          {item.name}
        </Text>
        <Text translate={false} style={styles.categoryCount}>{countLabel}</Text>
      </View>
      <AppIcon name={chevronForwardIcon()} size={16} color={colors.textCaption} />
    </Pressable>
  );
});

type Props = {
  query: string;
  onQueryChange: (v: string) => void;
  onSubmitBarcode?: (code: string) => void;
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
  refreshing?: boolean;
  onRefresh?: () => void;
  onExitCategory?: () => void;
  activeCategoryName?: string | null;
  variant?: 'default' | 'tablet';
  containerWidth?: number;
};

function PosCatalogPanelInner({
  query,
  onQueryChange,
  onSubmitBarcode,
  categories,
  categoryId,
  onCategoryChange,
  showCategoryCards,
  onShowCategoryCards,
  onShowAllProducts,
  onSelectCategory,
  products,
  productQuantities = {},
  onProductPress,
  refreshing,
  onRefresh,
  onExitCategory,
  activeCategoryName,
  variant = 'default',
  containerWidth = 0,
}: Props) {
  const c = useColors();
  const tablet = variant === 'tablet';
  const styles = useMemo(() => createStyles(c, tablet), [c, tablet]);
  const { width: windowWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const gridWidth =
    containerWidth > 0 ? containerWidth : measuredWidth > 0 ? measuredWidth : windowWidth;
  const columns = posGridColumns(gridWidth, tablet);
  const isSearching = query.trim().length > 0;
  const showCategoryRoot = showCategoryCards && !isSearching;
  const showExitCategory = !showCategoryRoot && categoryId !== 'all' && Boolean(onExitCategory);

  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const allProductsLabel = lang === 'fr' ? 'Tous les produits' : lang === 'en' ? 'All products' : 'كل المنتجات';
  const allChipLabel = lang === 'fr' ? 'Tout' : lang === 'en' ? 'All' : 'الكل';
  const searchResultsLabel = lang === 'fr' ? 'Résultats de recherche' : lang === 'en' ? 'Search results' : 'نتائج البحث';
  const productsLabel = lang === 'fr' ? 'Produits' : lang === 'en' ? 'Products' : 'المنتجات';
  const categoryCards = useMemo(() => [{ id: 'all', name: allProductsLabel }, ...categories], [allProductsLabel, categories]);
  const categoryThumbnails = useMemo(() => buildCategoryThumbnailMap(categories, products), [categories, products]);
  const productCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const product of products) {
      const id = product.category_id != null ? String(product.category_id) : null;
      if (id) map[id] = (map[id] ?? 0) + 1;
    }
    return map;
  }, [products]);
  const chipItems = useMemo(() => [{ id: 'all', name: allChipLabel }, ...categories], [allChipLabel, categories]);
  const browseTitle = isSearching
    ? searchResultsLabel
    : activeCategoryName ?? (categoryId === 'all' ? allProductsLabel : productsLabel);

  const searchPlaceholder =
    lang === 'fr'
      ? 'Rechercher par nom ou code-barres...'
      : lang === 'en'
        ? 'Search by product name or barcode...'
        : 'بحث باسم المنتج أو الباركود...';
  const categoriesLabel = lang === 'fr' ? 'Catégories' : lang === 'en' ? 'Categories' : 'التصنيفات';
  const countItemsText = (count: number) =>
    lang === 'fr'
      ? `${numberText(count)} ${count === 1 ? 'article' : 'articles'}`
      : lang === 'en'
        ? `${numberText(count)} ${count === 1 ? 'item' : 'items'}`
        : `${numberText(count)} عنصر`;

  const searchHeader = (
    <View style={styles.searchRow}>
      <View style={styles.searchSlot}>
        <AppSearchField
          value={query}
          onChangeText={onQueryChange}
          onSubmitEditing={() => {
            if (query.trim() && onSubmitBarcode) onSubmitBarcode(query);
          }}
          placeholder={searchPlaceholder}
          compact
        />
      </View>
      <Pressable
        onPress={() => onSubmitBarcode?.(query)}
        style={({ pressed }) => [
          styles.scanButton,
          query.trim().length > 0 && { borderColor: c.primary, backgroundColor: c.softPrimary },
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={lang === 'fr' ? 'Scanner code-barres' : lang === 'en' ? 'Scan barcode' : 'قراءة باركود'}
      >
        <AppIcon
          name="qr-code-scanner"
          size={21}
          color={query.trim().length > 0 ? c.accent : c.textMuted}
          weight={query.trim().length > 0 ? 'duotone' : 'regular'}
        />
      </Pressable>
    </View>
  );

  const sectionHeading = (title: string, count: number) => (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionCopy}>
        <Text style={styles.sectionTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text translate={false} style={styles.sectionMeta}>{countItemsText(count)}</Text>
      </View>
      {showExitCategory ? (
        <AppButton title={categoriesLabel} variant="secondary" size="sm" onPress={onExitCategory} />
      ) : !showCategoryRoot && categories.length > 0 ? (
        <AppButton title={categoriesLabel} variant="secondary" size="sm" leftIcon="grid-view" onPress={onShowCategoryCards} />
      ) : null}
    </View>
  );

  const categoryHeader = (
    <View style={styles.headerBlock}>
      {searchHeader}
      {sectionHeading(categoriesLabel, categoryCards.length)}
    </View>
  );

  const productHeader = (
    <View style={styles.headerBlock}>
      {searchHeader}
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
          lang={lang}
          onPress={() => (all ? onShowAllProducts() : onSelectCategory(item.id))}
        />
      );
    },
    [c, categoryThumbnails, lang, onSelectCategory, onShowAllProducts, productCounts, products.length, styles],
  );

  const renderProduct = useCallback(
    ({ item }: { item: Product }) => (
      <ProductTile
        product={item}
        inCart={productQuantities[item.id] ?? 0}
        styles={styles}
        colors={c}
        lang={lang}
        onPress={onProductPress}
      />
    ),
    [c, lang, onProductPress, productQuantities, styles],
  );

  const handlePanelLayout = useCallback(
    (e: { nativeEvent: { layout: { width: number } } }) => {
      const w = Math.floor(e.nativeEvent.layout.width);
      if (w > 0) setMeasuredWidth((prev) => (prev === w ? prev : w));
    },
    [],
  );

  if (showCategoryRoot) {
    return (
      <View style={styles.panel} onLayout={handlePanelLayout}>
        <PosFlexGrid
          data={categoryCards}
          columns={columns}
          containerWidth={gridWidth}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={categoryHeader}
          ListEmptyComponent={<AppEmptyState title="لا توجد تصنيفات" message="لا توجد أقسام متاحة في هذا الفرع." />}
          renderItem={renderCategory}
        />
      </View>
    );
  }

  return (
    <View style={styles.panel} onLayout={handlePanelLayout}>
      <PosFlexGrid
        data={products}
        columns={columns}
        containerWidth={gridWidth}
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
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    sectionHeading: { ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    sectionCopy: { flex: 1, minWidth: 0, gap: 2 },
    sectionTitle: { ...textStart, color: c.text, fontFamily: fonts.extraBold, fontWeight: '800', fontSize: tablet ? typography.sectionTitle : typography.cardTitle },
    sectionMeta: { ...textStart, color: c.textCaption, fontFamily: fonts.medium, fontSize: typography.caption },
    chipsRow: { ...flexRow, gap: spacing.sm, paddingVertical: spacing.xs },
    chip: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    chipActive: { backgroundColor: c.primary, borderColor: c.primary, borderWidth: 1 },
    chipText: { color: c.textMuted, fontFamily: fonts.medium, fontSize: typography.small, writingDirection: appWritingDirection },
    chipTextActive: { color: c.primaryForeground, fontFamily: fonts.bold, fontWeight: '700' },
    categoryTile: {
      ...flexRow,
      minHeight: tablet ? 94 : 88,
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
      overflow: 'hidden',
    },
    categoryThumb: { width: tablet ? 48 : 42, height: tablet ? 48 : 42, borderRadius: radius.input },
    categoryThumbPlaceholder: { width: tablet ? 48 : 42, height: tablet ? 48 : 42, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceMuted },
    categoryBody: { flex: 1, minWidth: 0, gap: 3 },
    categoryName: { ...textStart, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.small, lineHeight: 18 },
    categoryCount: { ...textStart, color: c.textCaption, fontFamily: fonts.medium, fontSize: typography.micro },
    productTile: {
      minHeight: tablet ? 164 : 150,
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.surface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
      overflow: 'hidden',
    },
    productTileSelected: {
      borderColor: c.accent,
      borderWidth: 1.5,
      backgroundColor: c.selectedSurface,
    },
    productTop: { ...flexRow, alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
    productThumb: { width: 48, height: 48, borderRadius: radius.input },
    productThumbPlaceholder: { width: 48, height: 48, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceMuted },
    productLetter: { color: c.textMuted, fontFamily: fonts.extraBold, fontWeight: '800', fontSize: typography.cardTitle },
    productState: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: spacing.xs },
    productName: { ...textStart, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.small, lineHeight: 19, minHeight: 38 },
    productFooter: { ...flexRow, alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.sm, marginTop: 'auto' },
    productValue: { flex: 1, minWidth: 0, gap: 2 },
    productPrice: { ...textLtr, color: c.text, fontFamily: fonts.extraBold, fontWeight: '800', fontSize: typography.body },
    productQty: { ...textStart, color: c.textCaption, fontFamily: fonts.medium, fontSize: typography.micro },
    addMark: { width: 34, height: 34, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceMuted, borderWidth: 1, borderColor: c.borderSubtle },
    addMarkActive: { backgroundColor: c.accent, borderColor: c.accent },
    pressed: { opacity: 0.78 },
  });
}

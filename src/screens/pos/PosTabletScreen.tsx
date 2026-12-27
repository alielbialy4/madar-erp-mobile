import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { PosCatalogPanel, PosOrderPanel, PosTabletSplit, PosTabletTopBar } from '@/components/pos';
import { OfflinePrintIndicators } from '@/components/printing/OfflinePrintIndicators';
import { spacing } from '@/constants/spacing';
import type { Branch, Product } from '@/types/api';
import type { CartLine } from '@/store/posStore';

type CategoryItem = { id: string; name: string; image?: string | null };

type CartPanelProps = {
  cart: CartLine[];
  effectiveTotal: number;
  subtotal: number;
  selectedTableId?: string | null;
  selectedTableName?: string | null;
  onSelectTakeaway: () => void;
  onSelectDineIn: () => void;
  orderModeDisabled?: boolean;
  shiftError: string | null;
  hasShift: boolean;
  pendingCount: number;
  selectedCustomerName?: string | null;
  taxLabel?: string | null;
  serviceChargeLabel?: string | null;
  deliveryFeeLabel?: string | null;
  splitPaid?: number | null;
  splitRemaining?: number | null;
  onSelectCustomer: () => void;
  onClearCart: () => void;
  onCheckout: () => void;
  onSaveHoldCart?: () => void;
  onOpenHoldCarts?: () => void;
  onOpenPendingTakeaways?: () => void;
  onCashMovement?: () => void;
  onOpenTables?: () => void;
  onUpdateQty: (lineKey: string, delta: number) => void;
  onRemoveLine: (lineKey: string) => void;
  onPrintKitchen?: () => void;
  onReprintKitchen?: () => void;
  pendingTakeawayActive?: boolean;
  kitchenPrintEnabled?: boolean;
  allowManualDiscount?: boolean;
  manualDiscount?: string;
  manualDiscountPercent?: string;
  onManualDiscountChange?: (v: string) => void;
  onManualDiscountPercentChange?: (v: string) => void;
  onOpenDiscountSheet?: () => void;
  allowCoupons?: boolean;
  couponCode?: string;
  onCouponCodeChange?: (v: string) => void;
  appliedCoupon?: { coupon: { code: string }; discount: number } | null;
  onValidateCoupon?: () => void;
  onRemoveCoupon?: () => void;
  onOpenCouponSheet?: () => void;
  orderNotes?: string;
  onOrderNotesChange?: (v: string) => void;
  onUpdateLineNotes?: (lineKey: string, notes: string) => void;
  couponMessage?: string | null;
};

type Props = {
  shiftLabel: string;
  hasShift?: boolean;
  cashierName?: string | null;
  registerLabel?: string | null;
  lastSyncedLabel?: string | null;
  onExitPos: () => void;
  onCashMovement: () => void;
  onOpenTables: () => void;
  onOpenHoldCarts?: () => void;
  onSaveHoldCart?: () => void;
  onOpenPendingTakeaways?: () => void;
  onShiftSummary?: () => void;
  onCloseShift?: () => void;
  onCloseRegisterSession?: () => void;
  onOpenDrawer?: () => void;
  openDrawerBusy?: boolean;
  activeBranch: Branch | null;
  loading: boolean;
  products: Product[];
  error: string | null;
  onRetryCatalog: () => void;
  query: string;
  onQueryChange: (v: string) => void;
  categories: CategoryItem[];
  categoryId: string;
  onCategoryChange: (id: string) => void;
  showCategoryCards: boolean;
  onShowCategoryCards: () => void;
  onShowAllProducts: () => void;
  onSelectCategory: (id: string) => void;
  onExitCategory: () => void;
  activeCategoryName: string | null;
  filteredProducts: Product[];
  productQuantities?: Record<number, number>;
  onProductPress: (product: Product) => void;
  onBarcodeScan?: (code: string, source?: 'wedge' | 'camera') => boolean;
  catalogRefreshing: boolean;
  onRefreshCatalog: () => void;
  cartPanelProps: CartPanelProps;
};

export function PosTabletScreenInner({
  shiftLabel,
  hasShift,
  cashierName,
  registerLabel,
  lastSyncedLabel,
  onExitPos,
  onCashMovement,
  onOpenTables,
  onOpenHoldCarts,
  onSaveHoldCart,
  onShiftSummary,
  onCloseShift,
  onCloseRegisterSession,
  onOpenDrawer,
  openDrawerBusy,
  onOpenPendingTakeaways,
  activeBranch,
  loading,
  products,
  error,
  onRetryCatalog,
  query,
  onQueryChange,
  categories,
  categoryId,
  onCategoryChange,
  showCategoryCards,
  onShowCategoryCards,
  onShowAllProducts,
  onSelectCategory,
  onExitCategory,
  activeCategoryName,
  filteredProducts,
  productQuantities,
  onProductPress,
  onBarcodeScan,
  catalogRefreshing,
  onRefreshCatalog,
  cartPanelProps,
}: Props) {
  const [catalogWidth, setCatalogWidth] = useState(0);

  const handleCatalogWidthChange = useCallback((width: number) => {
    setCatalogWidth((prev) => (prev === width ? prev : width));
  }, []);

  const handleRefresh = useCallback(() => {
    void onRefreshCatalog();
  }, [onRefreshCatalog]);

  return (
    <>
      <PosTabletTopBar
        shiftLabel={shiftLabel}
        hasShift={hasShift}
        cashierName={cashierName}
        registerLabel={registerLabel}
        lastSyncedLabel={lastSyncedLabel}
        onExitPos={onExitPos}
        onCashMovement={onCashMovement}
        onOpenTables={onOpenTables}
        onOpenHoldCarts={onOpenHoldCarts}
        onSaveHoldCart={onSaveHoldCart}
        onOpenPendingTakeaways={onOpenPendingTakeaways ?? cartPanelProps.onOpenPendingTakeaways}
        onShiftSummary={onShiftSummary}
        onCloseShift={onCloseShift}
        onCloseRegisterSession={onCloseRegisterSession}
        onOpenDrawer={onOpenDrawer}
        openDrawerBusy={openDrawerBusy}
      />

      <OfflinePrintIndicators compact />

      {!activeBranch ? (
        <View style={styles.centered}>
          <AppEmptyState title="اختر فرعاً أولاً" message="نقطة البيع تحتاج فرعاً نشطاً." />
        </View>
      ) : loading && products.length === 0 ? (
        <View style={styles.centered}>
          <AppLoadingState variant="skeleton" skeletonRows={6} />
        </View>
      ) : error && products.length === 0 ? (
        <View style={styles.centered}>
          <AppErrorState
            title="تعذر تحميل كتالوج البيع"
            message={error}
            onRetry={onRetryCatalog}
            retryLabel="إعادة تحميل الكتالوج"
          />
        </View>
      ) : (
        <View style={styles.workspace}>
          <PosTabletSplit
            onCatalogWidthChange={handleCatalogWidthChange}
            cart={<PosOrderPanel variant="tablet" {...cartPanelProps} />}
            catalog={
              <PosCatalogPanel
                variant="tablet"
                containerWidth={catalogWidth}
                query={query}
                onQueryChange={onQueryChange}
                categories={categories}
                categoryId={categoryId}
                onCategoryChange={onCategoryChange}
                showCategoryCards={showCategoryCards}
                onShowCategoryCards={onShowCategoryCards}
                onShowAllProducts={onShowAllProducts}
                onSelectCategory={onSelectCategory}
                onExitCategory={onExitCategory}
                activeCategoryName={activeCategoryName}
                products={filteredProducts}
                productQuantities={productQuantities}
                onProductPress={onProductPress}
                onBarcodeScan={onBarcodeScan}
                refreshing={catalogRefreshing}
                onRefresh={handleRefresh}
              />
            }
          />
        </View>
      )}
    </>
  );
}

export const PosTabletScreen = React.memo(PosTabletScreenInner);

const styles = StyleSheet.create({
  workspace: { flex: 1, minHeight: 0 },
  centered: { flex: 1, minHeight: 0, padding: spacing.lg, justifyContent: 'center' },
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppIcon, AppSearchField, AppSectionHeader } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { AppText as Text } from '@/components/ui/AppText';
import { AppEmptyState, AppErrorState, AppSkeletonPosCatalog, useAppDialog, useToast } from '@/components/feedback';
import { notifyPostCheckoutPrint } from '@/services/pos/notifyPostCheckoutPrint';
import {
  PosCatalogPanel,
  PosOrderPanel,
  PosTopBar,
} from '@/components/pos';
import { PosTabletScreen } from './PosTabletScreen';
import { OfflinePrintIndicators } from '@/components/printing/OfflinePrintIndicators';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { POS_HOLD_CARTS_ENABLED } from '@/constants/posFeatures';
import { rootRtl, textStart } from '@/constants/layout';
import { responsive } from '@/constants/responsive';
import { spacing } from '@/constants/spacing';
import { useTabBarBottomInset } from '@/hooks/useTabBarBottomInset';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTu } from '@/i18n/useTu';
import { couponsAPI } from '@/api/coupons';
import { revalidateAppliedCoupon, validateCouponOffline } from '@/api/couponOffline';
import { giftCardsAPI } from '@/api/giftCards';
import { pendingTakeawayAPI, type PendingTakeawaySale } from '@/api/pendingTakeaway';
import { cashDrawerAPI } from '@/api/cashDrawer';
import { shiftsAPI } from '@/api/shifts';
import { walletAPI } from '@/api/wallet';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useNetworkStore } from '@/store/networkStore';
import { cartTotals, usePosStore } from '@/store/posStore';
import type { ActiveShift, CartLineSelectedOption, Customer, Coupon, Product, PosCheckoutPaymentType, SaleCustomerSnapshot, SalePayload, LayawayTerms } from '@/types/api';
import type { ReceiptPrintPayload } from '@/types/printing';
import { computePosCheckoutTotals, posAllowsCoupon, posAllowsDiscount, type PosOrderType } from '@/utils/posTotals';
import {
  normalizeMaxPosManualDiscountPercent,
  remainingInvoiceManualDiscount,
} from '@/utils/posManualDiscountCap';
import { resolveProductScanMatch } from '@/utils/posBarcodeScan';
import { storageDelete, storageGet, storageSet } from '@/services/storage';
import { dateText, money } from '@/utils/format';
import { createUuid } from '@/utils/uuid';
import { ModifierPickerSheet } from './ModifierPickerSheet';
import { CartLineEditorSheet } from './CartLineEditorSheet';
import { PendingTakeawaysSheet } from './PendingTakeawaysSheet';
import { PosReceiptPreviewSheet } from './PosReceiptPreviewSheet';
import type { SplitLine } from './SplitPaymentSheet';
import { PosPaymentModal } from './PosPaymentModal';
import { VariantPickerSheet } from './VariantPickerSheet';
import { QuickCustomerSheet } from './QuickCustomerSheet';
import { CashMovementSheet } from './CashMovementSheet';
import { PosTablesModal } from './PosTablesModal';
import { resolveActiveTableOrderId, syncPosTableDraftBeforeCheckout } from '@/hooks/usePosTableDraftSync';
import { HoldCartsSheet } from './HoldCartsSheet';
import { CloseShiftSheet } from '@/components/shifts/CloseShiftSheet';
import { OpenShiftSheet } from '@/components/shifts/OpenShiftSheet';
import { ShiftSummarySheet } from '@/components/shifts/ShiftSummarySheet';
import { RegisterSessionGateSheet } from './RegisterSessionGateSheet';
import { CloseRegisterSessionSheet } from './CloseRegisterSessionSheet';
import {
  assertActiveRegisterSessionForSale,
  getActiveRegisterSessionId,
  getCachedSessionDrawerFaId,
  getSelectedPosRegisterId,
  setActiveRegisterSessionId,
} from '@/services/storage/registerSessionContext';
import { posRegistersAPI } from '@/api/posRegisters';
import { loadPosCatalog } from '@/services/offline/catalogCache';
import { defaultPaymentAccount, resolvePosCashTarget } from '@/utils/paymentAccounts';
import { usePosDiningTable } from '@/hooks/usePosDiningTable';
import { diningAPI } from '@/api/dining';
import { buildTableOrderDraftPayload, cartContextFromSale, saleMetaFromServer } from '@/utils/posDining';
import {
  getTableOrderConflictSale,
  isTableOrderConflictError,
  normalizeApiError,
} from '@/utils/errors';
import { getLocallyOccupiedTables, markTableLocallyOccupied } from '@/services/pos/locallyOccupiedTables';
import { isKitchenPrintEnabled, isServerKitchenPrintQueueEnabled, printKitchenFromCart } from '@/services/pos/posKitchenPrint';
import {
  buildPendingTakeawayDraft,
  isUnpaidTakeawayKitchenEnabled,
  pendingTakeawayOrderRef,
} from '@/services/pos/pendingTakeawayPayload';
import { printTablePreInvoiceFromCart } from '@/services/pos/posTablePreInvoicePrint';
import { openCashDrawer } from '@/services/printing/openCashDrawer';
import { hasPermission } from '@/utils/permissions';
import { cashierMayCloseBranchShift } from '@/utils/branchShiftCloseVisibility';
import type { ActiveShiftExtended } from '@/types/shifts';

type ProductVariantSelection = { id: string; name?: string | null };

function productHasOptions(product: Product | null): boolean {
  return Boolean(product?.option_groups?.some((g) => g.options && g.options.length > 0));
}

function productHasVariants(product: Product | null): boolean {
  return Boolean(product?.variants?.length);
}

function isCashierRole(user: { roles?: string[] } | null | undefined): boolean {
  return Boolean(user?.roles?.some((role) => String(role).toLowerCase() === 'cashier'));
}

function toExtendedShift(shift: ActiveShift): ActiveShiftExtended {
  return {
    id: shift.id,
    mode: shift.mode,
    shift_no: shift.shift_no,
    branch_id: shift.branch_id,
    vault_id: shift.vault_id,
    vault: shift.vault,
    opened_at: shift.opened_at,
    starting_cash: shift.starting_cash,
    expected_cash: shift.expected_cash,
    drawer_ledger_enabled: shift.drawer_ledger_enabled,
    accounting_model: shift.accounting_model,
    status: shift.status,
  };
}

export function POSScreen({ navigation }: { navigation: any }) {
  const tx = useTu();
  const c = useColors();
  const toast = useToast();
  const dialog = useAppDialog();
  const { width } = useWindowDimensions();
  const isTablet = width >= responsive.tabletMinSplit;
  const tabBarInset = useTabBarBottomInset(spacing.sm);
  const user = useAuthStore((s) => s.user);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const products = usePosStore((state) => state.products);
  const categories = usePosStore((state) => state.categories);
  const customers = usePosStore((state) => state.customers);
  const cart = usePosStore((state) => state.cart);
  const loading = usePosStore((state) => state.loading);
  const error = usePosStore((state) => state.error);
  const lastSyncedAt = usePosStore((state) => state.lastSyncedAt);
  const pendingOrders = usePosStore((state) => state.pendingOrders);
  const selectedCustomer = usePosStore((state) => state.selectedCustomer);
  const walletBalance = usePosStore((state) => state.walletBalance);
  const pointsBalance = usePosStore((state) => state.pointsBalance);
  const appliedCoupon = usePosStore((state) => state.appliedCoupon);
  const coupons = usePosStore((state) => state.coupons);
  const promotions = usePosStore((state) => state.promotions);
  const deliveryZones = usePosStore((state) => state.deliveryZones);
  const deliveryZonesKnown = usePosStore((state) => state.deliveryZonesKnown);
  const financialAccounts = usePosStore((state) => state.financialAccounts);
  const salesChannels = usePosStore((state) => state.salesChannels);
  const salesChannelsEnabled = usePosStore((state) => state.salesChannelsEnabled);
  const selectedSalesChannelId = usePosStore((state) => state.selectedSalesChannelId);
  const setSelectedSalesChannelId = usePosStore((state) => state.setSelectedSalesChannelId);
  const catalogSettings = usePosStore((state) => state.catalogSettings);
  const loadCatalog = usePosStore((state) => state.loadCatalog);
  const addProduct = usePosStore((state) => state.addProduct);
  const updateQuantity = usePosStore((state) => state.updateQuantity);
  const updateLineDetails = usePosStore((state) => state.updateLineDetails);
  const removeLine = usePosStore((state) => state.removeLine);
  const clearCart = usePosStore((state) => state.clearCart);
  const setCustomer = usePosStore((state) => state.setCustomer);
  const submitSale = usePosStore((state) => state.submitSale);
  const setWalletBalance = usePosStore((state) => state.setWalletBalance);
  const setPointsBalance = usePosStore((state) => state.setPointsBalance);
  const setAppliedCoupon = usePosStore((state) => state.setAppliedCoupon);
  const restoreCartFromHold = usePosStore((state) => state.restoreCartFromHold);

  const isOnline = useNetworkStore((s) => s.isOnline);

  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [showCategoryCards, setShowCategoryCards] = useState(false);
  const [mobileTab, setMobileTab] = useState<'catalog' | 'cart'>('catalog');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [paid, setPaid] = useState('');
  const [paymentType, setPaymentType] = useState<PosCheckoutPaymentType | ''>('cash');
  const [loyaltyPointsInput, setLoyaltyPointsInput] = useState('');
  const [giftCardCode, setGiftCardCode] = useState('');
  const [giftCardMessage, setGiftCardMessage] = useState<string | null>(null);
  const [appliedGiftCard, setAppliedGiftCard] = useState<{ id: number; code: string; balance: number; amount: number } | null>(null);
  const [notes, setNotes] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [manualDiscount, setManualDiscount] = useState('');
  const [manualDiscountPercent, setManualDiscountPercent] = useState('');
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [layawayTermMonths, setLayawayTermMonths] = useState('');
  const [layawayMarkupPercent, setLayawayMarkupPercent] = useState('0');
  const [layawayFirstDueDate, setLayawayFirstDueDate] = useState('');
  const [needsDelivery, setNeedsDelivery] = useState(false);
  const [deliveryZoneId, setDeliveryZoneId] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryPhone, setDeliveryPhone] = useState('');
  const [customerAddressId, setCustomerAddressId] = useState<string | null>(null);
  const [offlineCustomerSnapshot, setOfflineCustomerSnapshot] = useState<SaleCustomerSnapshot | null>(null);
  const [manualDeliveryFee, setManualDeliveryFee] = useState('');
  const [deliveryFeeOverrideReason, setDeliveryFeeOverrideReason] = useState('');
  const [externalOrderReference, setExternalOrderReference] = useState('');
  const [deliveryCollectionMethod, setDeliveryCollectionMethod] = useState<'cashier' | 'driver'>('cashier');
  const [checkoutMessage, setCheckoutMessage] = useState<string | null>(null);
  const [posNotice, setPosNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const checkoutLockRef = useRef(false);
  const checkoutClientUuidRef = useRef<string | null>(null);
  const [shift, setShift] = useState<ActiveShift | null>(null);
  const [shiftError, setShiftError] = useState<string | null>(null);
  const [shiftLoading, setShiftLoading] = useState(true);
  const [modifierProduct, setModifierProduct] = useState<Product | null>(null);
  const [modifierVariant, setModifierVariant] = useState<ProductVariantSelection | null>(null);
  const [modifierUnitId, setModifierUnitId] = useState<number | null>(null);
  const [modifierOpen, setModifierOpen] = useState(false);
  const [variantProduct, setVariantProduct] = useState<Product | null>(null);
  const [variantUnitId, setVariantUnitId] = useState<number | null>(null);
  const [variantOpen, setVariantOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<{ key: string; line: import('@/store/posStore').CartLine } | null>(null);
  const [pendingTakeawaysOpen, setPendingTakeawaysOpen] = useState(false);
  const [pendingTakeaways, setPendingTakeaways] = useState<PendingTakeawaySale[]>([]);
  const [pendingTakeawaysLoading, setPendingTakeawaysLoading] = useState(false);
  const [pendingTakeawayBusy, setPendingTakeawayBusy] = useState(false);
  const [activePendingTakeaway, setActivePendingTakeaway] = useState<PendingTakeawaySale | null>(null);
  const [pendingOpenCheckout, setPendingOpenCheckout] = useState(false);
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<ReceiptPrintPayload | null>(null);
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);
  const [cashMovementOpen, setCashMovementOpen] = useState(false);
  const [shiftSummaryOpen, setShiftSummaryOpen] = useState(false);
  const [closeShiftOpen, setCloseShiftOpen] = useState(false);
  const [registerSessionReady, setRegisterSessionReady] = useState(false);
  const [sessionDrawerAccountId, setSessionDrawerAccountId] = useState<string | null>(null);
  const [closeRegisterOpen, setCloseRegisterOpen] = useState(false);
  const [registerLabel, setRegisterLabel] = useState<string | null>(null);
  const [sessionLabel, setSessionLabel] = useState<string | null>(null);
  const [drawerBusy, setDrawerBusy] = useState(false);
  const [tablesOpen, setTablesOpen] = useState(false);
  const [holdCartsOpen, setHoldCartsOpen] = useState(false);
  const [holdCartsMode, setHoldCartsMode] = useState<'list' | 'save'>('list');
  const [locallyOccupiedIds, setLocallyOccupiedIds] = useState<string[]>([]);
  const tableDraftSyncGenerationRef = useRef(0);
  const selectedTableIdRef = useRef<string | null>(null);
  const lastDraftErrorRef = useRef<string | null>(null);
  const [splitLines, setSplitLines] = useState<SplitLine[]>([]);
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [paymentReference, setPaymentReference] = useState('');

  const debouncedQuery = useDebouncedValue(query);
  const totals = useMemo(() => cartTotals(cart), [cart]);

  useEffect(() => {
    void getLocallyOccupiedTables().then(setLocallyOccupiedIds).catch(() => {});
  }, []);

  useEffect(() => {
    if (!tablesOpen) return;
    void getLocallyOccupiedTables().then(setLocallyOccupiedIds).catch(() => {});
  }, [tablesOpen]);

  const tenantSlug = useAuthStore((s) => s.tenantSlug);
  const pendingTakeawayStorageKey = useMemo(
    () =>
      activeBranch?.id && user?.id
        ? `madar.pos.pending_takeaway_working.${tenantSlug ?? 'default'}.${activeBranch.id}.${user.id}`
        : null,
    [activeBranch?.id, tenantSlug, user?.id],
  );

  useEffect(() => {
    if (!pendingTakeawayStorageKey) return;
    let cancelled = false;
    void storageGet<PendingTakeawaySale>(pendingTakeawayStorageKey)
      .then((saved) => {
        if (cancelled || !saved?.id) return;
        setActivePendingTakeaway((curr) => curr ?? saved);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pendingTakeawayStorageKey]);

  useEffect(() => {
    if (!pendingTakeawayStorageKey) return;
    if (activePendingTakeaway?.id) {
      void storageSet(pendingTakeawayStorageKey, activePendingTakeaway).catch(() => {});
    } else {
      void storageDelete(pendingTakeawayStorageKey).catch(() => {});
    }
  }, [activePendingTakeaway, pendingTakeawayStorageKey]);

  const clearCartContext = useCallback(() => {
    clearCart();
    setManualDiscount('');
    setManualDiscountPercent('');
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponMessage(null);
    setActivePendingTakeaway(null);
    setCustomerAddressId(null);
    setOfflineCustomerSnapshot(null);
    setManualDeliveryFee('');
    setDeliveryFeeOverrideReason('');
    setExternalOrderReference('');
  }, [clearCart, setAppliedCoupon]);

  const restoreCartContext = useCallback(
    (snapshot: {
      lines: typeof cart;
      cartDiscount: number;
      customer: Customer | null;
      appliedCoupon: { coupon: Coupon; discount: number } | null;
    }) => {
      restoreCartFromHold(snapshot.lines, snapshot.customer, snapshot.cartDiscount, snapshot.appliedCoupon);
      setManualDiscount(snapshot.cartDiscount > 0 ? String(snapshot.cartDiscount) : '');
      setManualDiscountPercent('');
      setCouponCode('');
      setCouponMessage(null);
    },
    [restoreCartFromHold],
  );

  const {
    selectedTable,
    selectedTableName,
    switching: tableSwitching,
    setDiningTable,
    updateTableMeta,
    releaseLocalTable,
    transferDiningTable,
    mergeDiningTable,
  } = usePosDiningTable({
    online: isOnline,
    lines: cart,
    cartDiscount: Number(manualDiscount) || 0,
    selectedCustomer,
    appliedCoupon,
    clearCartContext,
    restoreCart: restoreCartContext,
    onLocallyOccupiedChange: setLocallyOccupiedIds,
    onError: setPosNotice,
  });

  const orderType: PosOrderType = selectedTable ? 'dine_in' : needsDelivery ? 'delivery' : 'takeaway';
  const allowManualDiscount = posAllowsDiscount(catalogSettings);
  const allowCoupons = posAllowsCoupon(catalogSettings);
  const selectedSalesChannel = useMemo(
    () => (selectedSalesChannelId ? salesChannels.find((ch) => ch.id === selectedSalesChannelId) ?? null : null),
    [salesChannels, selectedSalesChannelId],
  );
  const platformManagedDelivery =
    Boolean(selectedSalesChannel) &&
    orderType === 'delivery' &&
    selectedSalesChannel?.delivery_responsibility !== 'restaurant';
  const manualDiscountCapPercent = useMemo(
    () => normalizeMaxPosManualDiscountPercent(catalogSettings.max_pos_manual_discount_percent),
    [catalogSettings.max_pos_manual_discount_percent],
  );
  const deliveryFee = useMemo(() => {
    if (selectedTable || !needsDelivery || platformManagedDelivery) return 0;
    if (manualDeliveryFee.trim() !== '') {
      const parsed = Number(manualDeliveryFee);
      if (Number.isFinite(parsed) && parsed >= 0) return Math.round(parsed * 100) / 100;
    }
    if (!deliveryZoneId) return 0;
    const zone = deliveryZones.find((z) => String(z.id) === deliveryZoneId);
    return zone ? Number(zone.delivery_fee ?? 0) || 0 : 0;
  }, [selectedTable, needsDelivery, platformManagedDelivery, manualDeliveryFee, deliveryZoneId, deliveryZones]);
  const maxManualDiscountable = useMemo(() => {
    if (!allowManualDiscount) return 0;
    const preview = computePosCheckoutTotals({
      lines: cart,
      products,
      promotions,
      settings: catalogSettings,
      branchId: activeBranch?.id ?? null,
      manualDiscount: 0,
      couponDiscount: appliedCoupon?.discount ?? 0,
      loyaltyDiscount: 0,
      orderType,
      deliveryFee,
    });
    const subtotalLimit = Math.max(0, preview.gross - preview.promotionDiscount - preview.couponDiscount);
    const capRemaining = remainingInvoiceManualDiscount({
      eligibleBase: preview.lineGross,
      capPercent: manualDiscountCapPercent,
      lineManualDiscount: preview.lineDiscount,
    });
    return capRemaining != null ? Math.min(subtotalLimit, capRemaining) : subtotalLimit;
  }, [
    allowManualDiscount,
    cart,
    products,
    promotions,
    catalogSettings,
    activeBranch?.id,
    appliedCoupon,
    orderType,
    deliveryFee,
    manualDiscountCapPercent,
  ]);

  const handleManualDiscountPercentChange = useCallback(
    (val: string) => {
      const num = Number(val);
      if (!Number.isFinite(num) || num < 0) {
        setManualDiscountPercent('');
        setManualDiscount('');
        return;
      }
      const clampedPct = Math.min(num, 100);
      setManualDiscountPercent(clampedPct === 0 ? '' : String(clampedPct));
      const amount =
        Math.min(Math.round(((maxManualDiscountable * clampedPct) / 100) * 100) / 100, maxManualDiscountable);
      setManualDiscount(amount > 0 ? String(amount) : '');
    },
    [maxManualDiscountable],
  );

  const handleManualDiscountAmountChange = useCallback(
    (val: string) => {
      const num = Number(val);
      if (!Number.isFinite(num) || num < 0) {
        setManualDiscount('');
        setManualDiscountPercent('');
        return;
      }
      const clamped = Math.min(num, maxManualDiscountable);
      setManualDiscount(clamped === 0 ? '' : String(clamped));
      const pct =
        maxManualDiscountable > 0 ? Math.round((clamped / maxManualDiscountable) * 10000) / 100 : 0;
      setManualDiscountPercent(pct > 0 ? String(pct) : '');
    },
    [maxManualDiscountable],
  );

  const manualDiscountAmount = useMemo(() => {
    const value = Number(manualDiscount) || 0;
    if (!allowManualDiscount) return 0;
    return Math.min(Math.max(value, 0), maxManualDiscountable);
  }, [allowManualDiscount, manualDiscount, maxManualDiscountable]);
  const loyaltyEgpPerPoint = useMemo(() => {
    const raw = catalogSettings?.loyalty_egp_per_point_redeem;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : 0.5;
  }, [catalogSettings]);

  const loyaltyPointsNum = useMemo(() => {
    const n = parseInt(loyaltyPointsInput, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [loyaltyPointsInput]);

  const loyaltyDiscount = useMemo(() => {
    if (!isOnline || loyaltyPointsNum <= 0) return 0;
    return Math.round(loyaltyPointsNum * loyaltyEgpPerPoint * 100) / 100;
  }, [isOnline, loyaltyPointsNum, loyaltyEgpPerPoint]);

  const checkoutTotals = useMemo(
    () =>
      computePosCheckoutTotals({
        lines: cart,
        products,
        promotions,
        settings: catalogSettings,
        branchId: activeBranch?.id ?? null,
        manualDiscount: manualDiscountAmount,
        couponDiscount: appliedCoupon?.discount ?? 0,
        loyaltyDiscount,
        orderType,
        deliveryFee,
      }),
    [
      cart,
      products,
      promotions,
      catalogSettings,
      activeBranch?.id,
      manualDiscountAmount,
      appliedCoupon,
      loyaltyDiscount,
      orderType,
      deliveryFee,
    ],
  );

  const effectiveTotal = checkoutTotals.total;
  const prevEffectiveTotalRef = useRef(effectiveTotal);

  useEffect(() => {
    const prevTotal = prevEffectiveTotalRef.current;
    prevEffectiveTotalRef.current = effectiveTotal;
    if (appliedGiftCard) {
      const clampedAmount = Math.min(appliedGiftCard.balance, effectiveTotal);
      if (Math.abs(clampedAmount - appliedGiftCard.amount) > 0.005) {
        setAppliedGiftCard((prev) => (prev ? { ...prev, amount: clampedAmount } : null));
      }
      if (paymentType === 'gift_card') {
        const remainder = Math.max(0, Math.round((effectiveTotal - clampedAmount) * 100) / 100);
        setPaid(remainder > 0.01 ? String(remainder) : '0');
        return;
      }
    }
    if (!checkoutOpen) return;
    if (paymentType === 'credit' || paymentType === 'layaway' || paymentType === 'split') return;
    if (Math.abs(prevTotal - effectiveTotal) > 0.005) {
      const currentPaid = Number(paid);
      if (paymentType !== 'cash' || !Number.isFinite(currentPaid) || Math.abs(currentPaid - prevTotal) <= 0.01) {
        setPaid(String(effectiveTotal));
      }
    }
  }, [appliedGiftCard, checkoutOpen, effectiveTotal, paid, paymentType]);

  useEffect(() => {
    selectedTableIdRef.current = selectedTable?.id ?? null;
  }, [selectedTable?.id]);

  const cancelPendingTableDraftSync = useCallback(() => {
    tableDraftSyncGenerationRef.current += 1;
  }, []);

  useEffect(() => {
    if (!selectedTable?.id || !isOnline || cart.length === 0) return;
    const tableId = selectedTable.id;
    const tableSnapshot = selectedTable;
    const syncGen = tableDraftSyncGenerationRef.current;

    const timer = setTimeout(() => {
      const payload = buildTableOrderDraftPayload({
        cart,
        table: tableSnapshot,
        subtotal: checkoutTotals.gross,
        tax: checkoutTotals.tax,
        invoiceDiscount: checkoutTotals.invoiceDiscount,
        promotionDiscount: checkoutTotals.promotionDiscount,
        couponId: allowCoupons ? appliedCoupon?.coupon?.id ?? null : null,
        couponDiscount: checkoutTotals.couponDiscount,
        serviceCharge: checkoutTotals.serviceCharge,
        total: effectiveTotal,
        customerId: selectedCustomer?.id ?? null,
        notes: notes.trim() || null,
        allowDiscount: allowManualDiscount,
      });

      void diningAPI
        .syncOrderDraft(tableId, payload)
        .then((response) => {
          if (
            syncGen !== tableDraftSyncGenerationRef.current ||
            tableId !== selectedTableIdRef.current
          ) {
            return;
          }
          lastDraftErrorRef.current = null;
          void markTableLocallyOccupied(tableId).then(setLocallyOccupiedIds);
          const data = response.data as Record<string, unknown> | undefined;
          const rawGen = (response as unknown as { table_draft_generation?: unknown })?.table_draft_generation;
          const draftGen = typeof rawGen === 'number' && Number.isFinite(rawGen) ? Math.trunc(rawGen) : null;
          if (data) {
            updateTableMeta(saleMetaFromServer(data, draftGen));
          } else if (draftGen !== null) {
            updateTableMeta({ draftGeneration: draftGen });
          }
        })
        .catch((err) => {
          if (
            syncGen !== tableDraftSyncGenerationRef.current ||
            tableId !== selectedTableIdRef.current
          ) {
            return;
          }
          if (isTableOrderConflictError(err)) {
            const sale = getTableOrderConflictSale(err);
            const rawConflictGen = (err as { response?: { data?: { table_draft_generation?: unknown } } })
              ?.response?.data?.table_draft_generation;
            const conflictGen =
              typeof rawConflictGen === 'number' && Number.isFinite(rawConflictGen)
                ? Math.trunc(rawConflictGen)
                : null;
            if (sale) {
              restoreCartContext(cartContextFromSale(sale));
              updateTableMeta(saleMetaFromServer(sale, conflictGen));
            } else if (conflictGen !== null) {
              updateTableMeta({ draftGeneration: conflictGen });
            }
            const msg =
              (err as { response?: { data?: { message?: string } } }).response?.data?.message ||
              tx('تم تعديل الطلب من جهاز آخر. تمت مزامنة السلة من السيرفر.');
            if (lastDraftErrorRef.current !== 'table-order-conflict') {
              lastDraftErrorRef.current = 'table-order-conflict';
              setPosNotice(msg);
            }
            return;
          }
          const normalized = normalizeApiError(err);
          const signature = `${tableId}:${normalized.message}`;
          if (lastDraftErrorRef.current !== signature) {
            lastDraftErrorRef.current = signature;
            setPosNotice(normalized.message || tx('تعذر حفظ طلب الطاولة.'));
          }
        });
    }, 600);
    return () => clearTimeout(timer);
  }, [
    selectedTable,
    cart,
    effectiveTotal,
    checkoutTotals,
    selectedCustomer?.id,
    isOnline,
    updateTableMeta,
    appliedCoupon,
    allowCoupons,
    allowManualDiscount,
    notes,
    restoreCartContext,
    tx,
  ]);

  const handleSelectTakeaway = useCallback(() => {
    if (!selectedTable) return;
    const switchToTakeaway = () => {
      void setDiningTable(null);
      setPosNotice(tx('تم التحويل إلى تيك أواي.'));
    };
    if (cart.length > 0) {
      void dialog
        .confirm({
          title: tx('تيك أواي'),
          message: tx('سيتم حفظ سلة الطاولة والتحويل إلى تيك أواي.'),
          confirmLabel: tx('متابعة'),
          cancelLabel: tx('إلغاء'),
          tone: 'warning',
          icon: 'takeout-dining',
        })
        .then((ok) => {
          if (ok) switchToTakeaway();
        });
      return;
    }
    switchToTakeaway();
  }, [selectedTable, cart.length, setDiningTable, dialog, tx]);

  const handleSelectDineIn = useCallback(() => {
    setTablesOpen(true);
  }, []);

  const handleSelectTableFromSheet = useCallback(
    async (table: {
      id: string;
      name?: string | null;
      number?: string | null;
      hallName?: string | null;
      activeOrderId?: number | string | null;
    }) => {
      await setDiningTable({
        id: table.id,
        name: table.name,
        number: table.number,
        hallName: table.hallName,
        activeOrderId: table.activeOrderId ?? null,
      });
      setNeedsDelivery(false);
      setTablesOpen(false);
      setPosNotice(tx('mobile.pos.tableSelected', { name: table.name ?? tx('mobile.pos.table') }));
    },
    [setDiningTable, tx],
  );

  const handleTransferTableFromSheet = useCallback(
    async (
      sourceId: string,
      table: {
        id: string;
        name?: string | null;
        number?: string | null;
        hallName?: string | null;
        activeOrderId?: number | string | null;
      },
    ) => {
      cancelPendingTableDraftSync();
      await diningAPI.transferOrder(sourceId, table.id);
      try {
        await transferDiningTable(sourceId, {
          id: table.id,
          name: table.name,
          number: table.number,
          hallName: table.hallName,
        });
      } catch (e) {
        try {
          await diningAPI.transferOrder(table.id, sourceId);
        } catch {
          /* best-effort rollback */
        }
        setPosNotice(normalizeApiError(e).message);
        throw e;
      }
      setLocallyOccupiedIds((prev) => {
        const withoutSource = prev.filter((id) => id !== sourceId);
        return withoutSource.includes(table.id) ? withoutSource : [...withoutSource, table.id];
      });
    },
    [cancelPendingTableDraftSync, transferDiningTable],
  );

  const handleMergeTableFromSheet = useCallback(
    async (
      sourceId: string,
      table: {
        id: string;
        name?: string | null;
        number?: string | null;
        hallName?: string | null;
        activeOrderId?: number | string | null;
      },
    ) => {
      cancelPendingTableDraftSync();
      await diningAPI.mergeOrder(sourceId, table.id);
      try {
        await mergeDiningTable(sourceId, {
          id: table.id,
          name: table.name,
          number: table.number,
          hallName: table.hallName,
        });
        setPosNotice(tx('تم دمج الطاولات بنجاح.'));
      } catch {
        let recovered = false;
        try {
          await diningAPI.unmergeOrder(table.id, sourceId);
        } catch {
          /* server merge may predate unmerge metadata */
        }
        try {
          await setDiningTable({
            id: table.id,
            name: table.name,
            number: table.number,
            hallName: table.hallName,
          });
          recovered = true;
        } catch {
          /* recovery best-effort */
        }
        setPosNotice(
          recovered
            ? tx('تم الدمج على السيرفر وتمت مزامنة السلة من الطاولة الهدف.')
            : tx('تم الدمج على السيرفر لكن تعذر مزامنة السلة. حدّث عرض الطاولات.'),
        );
      }
      setLocallyOccupiedIds((prev) => {
        const withoutSource = prev.filter((id) => id !== sourceId);
        return withoutSource.includes(table.id) ? withoutSource : [...withoutSource, table.id];
      });
    },
    [cancelPendingTableDraftSync, mergeDiningTable, setDiningTable, tx],
  );

  const cartItemCount = useMemo(() => cart.reduce((sum, line) => sum + line.quantity, 0), [cart]);
  const productQuantities = useMemo(
    () =>
      cart.reduce<Record<number, number>>((acc, line) => {
        acc[line.product_id] = (acc[line.product_id] ?? 0) + line.quantity;
        return acc;
      }, {}),
    [cart],
  );
  const prevCartCount = useRef(0);
  const [catalogRefreshing, setCatalogRefreshing] = useState(false);
  const [cartPulse, setCartPulse] = useState(false);

  useEffect(() => {
    void loadCatalog();
  }, [activeBranch?.id, loadCatalog]);

  const resolveOfflineFallbackShift = useCallback(async (branchId: string): Promise<ActiveShift | null> => {
    try {
      const cached = await loadPosCatalog();
      if (cached?.catalog?.open_shift && (!cached.branch_id || cached.branch_id === branchId)) {
        return cached.catalog.open_shift;
      }
    } catch {
      /* ignore cache read failure */
    }
    const cachedShiftId = usePosStore.getState().openShiftId;
    if (cachedShiftId) {
      return { id: cachedShiftId, branch_id: branchId, status: 'open' } as ActiveShift;
    }
    return null;
  }, []);

  const refreshShift = useCallback(async () => {
    if (!activeBranch?.id) {
      setShift(null);
      setShiftLoading(false);
      return;
    }
    if (!useNetworkStore.getState().isOnline) {
      const fallback = await resolveOfflineFallbackShift(activeBranch.id);
      setShift((prev) => (prev && (!prev.branch_id || String(prev.branch_id) === String(activeBranch.id)) ? prev : fallback));
      setShiftError(null);
      setShiftLoading(false);
      return;
    }
    setShiftLoading(true);
    try {
      const response = await shiftsAPI.current(activeBranch.id);
      setShift((response.data as ActiveShift | null) ?? null);
      setShiftError(null);
    } catch (err) {
      const normalized = normalizeApiError(err);
      const isTransientOrOffline =
        !useNetworkStore.getState().isOnline ||
        !normalized.status ||
        normalized.status >= 500;
      if (isTransientOrOffline) {
        const fallback = await resolveOfflineFallbackShift(activeBranch.id);
        setShift((prev) => {
          const retained = prev && (!prev.branch_id || String(prev.branch_id) === String(activeBranch.id)) ? prev : fallback;
          if (!retained) setShiftError(normalized.message);
          else setShiftError(null);
          return retained;
        });
      } else {
        setShift(null);
        setShiftError(normalized.message);
      }
    } finally {
      setShiftLoading(false);
    }
  }, [activeBranch, resolveOfflineFallbackShift]);

  useEffect(() => {
    let mounted = true;
    void refreshShift().finally(() => {
      if (!mounted) return;
    });
    return () => {
      mounted = false;
    };
  }, [refreshShift]);

  useEffect(() => {
    if (selectedCustomer?.id) {
      walletAPI
        .getBalance(selectedCustomer.id)
        .then((res) => {
          const d = res.data as any;
          setWalletBalance(Number(d?.wallet_balance ?? d?.balance ?? 0));
          setPointsBalance(Number(d?.points_balance ?? 0));
        })
        .catch(() => {
          setWalletBalance(null);
          setPointsBalance(null);
        });
    } else {
      setWalletBalance(null);
      setPointsBalance(null);
    }
  }, [selectedCustomer?.id, setWalletBalance, setPointsBalance]);

  useEffect(() => {
    if (cartItemCount > prevCartCount.current) {
      setCartPulse(true);
      const t = setTimeout(() => setCartPulse(false), 400);
      prevCartCount.current = cartItemCount;
      return () => clearTimeout(t);
    }
    prevCartCount.current = cartItemCount;
  }, [cartItemCount]);

  const refreshCatalog = useCallback(async () => {
    setCatalogRefreshing(true);
    try {
      await loadCatalog();
    } finally {
      setCatalogRefreshing(false);
    }
  }, [loadCatalog]);

  const filteredProducts = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const browsingCategoryId = showCategoryCards && q ? 'all' : categoryId;
    return products.filter((product) => {
      const matchesCategory =
        browsingCategoryId === 'all' || String(product.category_id ?? product.category?.id ?? '') === browsingCategoryId;
      const unitBarcodes = (product.units ?? []).map((u) => u.barcode ?? '').join(' ');
      const extraBarcodes = (product.barcodes ?? [])
        .map((b) => (b && typeof b === 'object' ? String((b as { barcode?: unknown }).barcode ?? '') : String(b ?? '')))
        .join(' ');
      const variantBarcodes = (product.variants ?? [])
        .map((v) => `${(v as { barcode?: string | null }).barcode ?? ''} ${v.sku ?? ''}`)
        .join(' ');
      const haystack = `${product.name} ${product.barcode ?? ''} ${extraBarcodes} ${unitBarcodes} ${variantBarcodes}`.toLowerCase();
      return matchesCategory && (!q || haystack.includes(q));
    });
  }, [categoryId, debouncedQuery, products, showCategoryCards]);

  const categoryItems = useMemo(
    () => categories.map((cat) => ({ id: String(cat.id), name: cat.name, image: cat.image ?? null })),
    [categories],
  );

  const lastSyncedLabel = lastSyncedAt ? dateText(lastSyncedAt) : null;

  const shiftLabel = shift ? tx('وردية نشطة') : tx('لا توجد وردية');

  const isPosFocused = useIsFocused();
  const [gateDismissed, setGateDismissed] = useState(false);
  useEffect(() => {
    if (isPosFocused) setGateDismissed(false);
  }, [isPosFocused]);

  const exitPosImmediately = useCallback(() => {
    setGateDismissed(true);
    const parent = navigation.getParent?.();
    if (parent?.navigate) {
      parent.navigate('DashboardTab');
      return;
    }
    navigation.navigate('DashboardTab');
  }, [navigation]);

  const needOpenShift = Boolean(activeBranch?.id) && !shiftLoading && !shift;
  const registerMode = String(
    (activeBranch?.settings as any)?.register_mode
    || (catalogSettings as any)?.register_mode
    || 'legacy_shared_drawer',
  );
  const needRegisterSession = registerMode === 'multi_register' && !needOpenShift && !!shift && !registerSessionReady;

  useEffect(() => {
    if (registerMode !== 'multi_register') {
      setRegisterSessionReady(true);
      setSessionDrawerAccountId(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const reg = await getSelectedPosRegisterId();
      let sess = await getActiveRegisterSessionId();
      if (isOnline && reg && sess) {
        try {
          const detail = await posRegistersAPI.getSession(sess, activeBranch?.id ?? undefined);
          const sessionOpen = detail?.status === 'open';
          const sessionBranchId = (detail as { branch_id?: string | null } | null)?.branch_id;
          const branchMatches =
            !sessionBranchId || !activeBranch?.id || String(sessionBranchId) === String(activeBranch.id);
          const cashierMatches =
            !detail?.cashier?.id || !user?.id || Number(detail.cashier.id) === Number(user.id);
          if (!sessionOpen || !cashierMatches || !branchMatches) {
            await setActiveRegisterSessionId(null);
            sess = null;
          }
        } catch (err) {
          const status = normalizeApiError(err).status;
          if (status && status >= 400 && status < 500 && status !== 429) {
            await setActiveRegisterSessionId(null);
            sess = null;
          }
        }
      }
      if (cancelled) return;
      setRegisterLabel(reg);
      setSessionLabel(sess);
      setRegisterSessionReady(Boolean(reg && sess));
      setSessionDrawerAccountId(
        reg && sess
          ? await getCachedSessionDrawerFaId({
              branchId: activeBranch?.id ?? null,
              registerId: reg,
              sessionId: sess,
            })
          : null,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [registerMode, shift?.id, activeBranch?.id, isOnline, user?.id]);

  const paymentCashTarget = useMemo(() => resolvePosCashTarget({
    registerMode,
    shiftVaultId: shift?.vault_id ?? null,
    sessionDrawerAccountId,
    hasActiveRegisterSession: registerSessionReady,
  }), [registerMode, shift?.vault_id, sessionDrawerAccountId, registerSessionReady]);

  const walletText =
    selectedCustomer && walletBalance !== null
      ? `رصيد المحفظة: ${money(walletBalance)}${pointsBalance != null && pointsBalance > 0 ? ` | نقاط: ${pointsBalance}` : ''}`
      : null;

  const serviceChargeLabel =
    checkoutTotals.serviceCharge > 0
      ? `${checkoutTotals.serviceChargeLabel}: ${money(checkoutTotals.serviceCharge)}`
      : null;
  const deliveryFeeLabel =
    checkoutTotals.deliveryFee > 0 ? `رسوم التوصيل: ${money(checkoutTotals.deliveryFee)}` : null;
  const taxLabel = checkoutTotals.tax > 0 ? `الضريبة: ${money(checkoutTotals.tax)}` : null;

  const handleProductPress = useCallback(
    (product: Product) => {
      if (productHasVariants(product)) {
        setVariantUnitId(null);
        setVariantProduct(product);
        setVariantOpen(true);
        return;
      }
      if (productHasOptions(product)) {
        setModifierUnitId(null);
        setModifierProduct(product);
        setModifierVariant(null);
        setModifierOpen(true);
        return;
      }
      addProduct(product);
    },
    [addProduct],
  );

  const handleBarcodeSubmit = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) {
        setPosNotice(tx('أدخل الباركود أو امسحه في خانة البحث للإضافة المباشرة.'));
        return;
      }

      let resolution = resolveProductScanMatch(products, code);
      if (resolution.status === 'not_found' && isOnline) {
        try {
          await loadCatalog();
          resolution = resolveProductScanMatch(usePosStore.getState().products, code);
        } catch {
          /* ignore online refresh error */
        }
      }

      if (resolution.status === 'ambiguous') {
        toast.show(tx('يوجد أكثر من منتج أو وحدة بنفس الباركود — ابحث بالاسم للاختيار الدقيق.'), 'warning');
        return;
      }
      if (resolution.status === 'not_found') {
        toast.show(tx('لم يتم العثور على منتج مطابق لهذا الباركود.'), 'warning');
        return;
      }

      const { product: matchedProduct, unitId: matchedUnitId, unitName: matchedUnitName, variant: matchedVariant } =
        resolution;
      setQuery('');

      if (productHasVariants(matchedProduct) && !matchedVariant) {
        setVariantUnitId(matchedUnitId);
        setVariantProduct(matchedProduct);
        setVariantOpen(true);
        return;
      }
      if (productHasOptions(matchedProduct)) {
        setModifierUnitId(matchedUnitId);
        setModifierProduct(matchedProduct);
        setModifierVariant(matchedVariant);
        setModifierOpen(true);
        return;
      }
      addProduct(matchedProduct, undefined, matchedVariant, matchedUnitId);
      const suffixParts = [matchedVariant?.name, matchedUnitName].filter(Boolean);
      setPosNotice(
        suffixParts.length > 0
          ? `تمت إضافة: ${matchedProduct.name} (${suffixParts.join(' · ')})`
          : `تمت إضافة: ${matchedProduct.name}`,
      );
    },
    [products, addProduct, isOnline, loadCatalog, toast, tx],
  );

  const handleVariantSelect = (variant: ProductVariantSelection) => {
    if (!variantProduct) return;
    const product = variantProduct;
    const unitIdForLine = variantUnitId;
    setVariantOpen(false);
    setVariantProduct(null);
    setVariantUnitId(null);
    if (productHasOptions(product)) {
      setModifierUnitId(unitIdForLine);
      setModifierProduct(product);
      setModifierVariant(variant);
      setModifierOpen(true);
      return;
    }
    addProduct(product, undefined, variant, unitIdForLine);
  };

  const handleModifierConfirm = (options: CartLineSelectedOption[]) => {
    if (modifierProduct) addProduct(modifierProduct, options, modifierVariant, modifierUnitId);
    setModifierOpen(false);
    setModifierProduct(null);
    setModifierVariant(null);
    setModifierUnitId(null);
  };

  const validateCoupon = async () => {
    if (!couponCode.trim()) return;
    if (!allowCoupons) {
      setCouponMessage(tx('الكوبونات غير مفعلة في إعدادات هذا الفرع.'));
      return;
    }
    setCouponMessage(null);
    const cartTotal = Math.max(0, checkoutTotals.gross - checkoutTotals.promotionDiscount - manualDiscountAmount);
    if (!isOnline) {
      const offline = validateCouponOffline(coupons, couponCode, cartTotal, activeBranch?.id ?? null);
      if (offline) {
        setAppliedCoupon(offline);
        setCouponMessage(`${tx('تم تطبيق الكوبون (بدون اتصال). الخصم:')} ${money(offline.discount)}`);
      } else {
        setCouponMessage(tx('الكوبون غير صالح أو منتهي أو لا ينطبق على هذا المبلغ.'));
      }
      return;
    }
    try {
      const response = await couponsAPI.validate({
        code: couponCode.trim(),
        cart_total: cartTotal,
        customer_id: selectedCustomer?.id ?? null,
        branch_id: activeBranch?.id ?? null,
      });
      if (response.status === 'success') {
        const coupon = (response.data as any)?.coupon;
        const discount = Number((response.data as any)?.discount ?? 0);
        if (coupon && discount > 0) {
          setAppliedCoupon({ coupon, discount });
          setCouponMessage(`${tx('تم تطبيق الكوبون. الخصم:')} ${money(discount)}`);
        } else {
          setCouponMessage(response.message || tx('الكوبون صالح'));
        }
      } else {
        setCouponMessage(response.message || tx('الكوبون غير صالح'));
      }
    } catch (err) {
      setCouponMessage(normalizeApiError(err).message);
    }
  };

  useEffect(() => {
    if (!appliedCoupon) return;
    const cartTotal = Math.max(0, checkoutTotals.gross - checkoutTotals.promotionDiscount - manualDiscountAmount);
    let cancelled = false;
    void (async () => {
      const next = await revalidateAppliedCoupon(appliedCoupon, {
        cartTotal,
        customerId: selectedCustomer?.id ?? null,
        branchId: activeBranch?.id ?? null,
        online: isOnline,
        coupons,
        validateOnline: async (params) => {
          const res = await couponsAPI.validate(params);
          return res as { status?: string; data?: { coupon?: Coupon; discount?: number } | null; message?: string };
        },
      });
      if (cancelled) return;
      if (!next) {
        setAppliedCoupon(null);
        setCouponMessage(tx('لم يعد الكوبون المطبّق صالحاً لهذا المبلغ.'));
      } else if (next.discount !== appliedCoupon.discount) {
        setAppliedCoupon(next);
        setCouponMessage(`${tx('تم تحديث خصم الكوبون:')} ${money(next.discount)}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [totals.total, manualDiscountAmount, checkoutTotals.gross, checkoutTotals.promotionDiscount, isOnline, selectedCustomer?.id, activeBranch?.id, coupons, appliedCoupon, setAppliedCoupon, tx]);

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponMessage(null);
  };

  const salePaymentType = useMemo((): SalePayload['payment_type'] => {
    if (needsDelivery && deliveryCollectionMethod === 'driver') {
      return 'credit';
    }
    if (paymentType === 'gift_card') {
      const remainder = appliedGiftCard ? Math.max(0, effectiveTotal - appliedGiftCard.amount) : effectiveTotal;
      return remainder > 0.01 ? 'cash' : 'cash';
    }
    if (paymentType === 'split') return 'split';
    if (paymentType === 'layaway') return 'layaway';
    return paymentType as SalePayload['payment_type'];
  }, [needsDelivery, deliveryCollectionMethod, paymentType, appliedGiftCard, effectiveTotal]);

  const buildLayawayTerms = useCallback((): LayawayTerms | null => {
    if (paymentType !== 'layaway') return null;
    const termMonths = parseInt(layawayTermMonths, 10);
    if (!Number.isFinite(termMonths) || termMonths < 1) return null;
    if (!layawayFirstDueDate.trim()) return null;
    return {
      base_total: Math.round((checkoutTotals.afterDiscount + checkoutTotals.tax) * 100) / 100,
      markup_percent: parseFloat(layawayMarkupPercent) || 0,
      term_months: termMonths,
      down_payment_amount: Number(paid) || 0,
      first_due_date: layawayFirstDueDate.trim(),
    };
  }, [paymentType, layawayTermMonths, layawayMarkupPercent, layawayFirstDueDate, paid, checkoutTotals.afterDiscount, checkoutTotals.tax]);

  const validateGiftCard = async () => {
    if (!isOnline) {
      setGiftCardMessage(tx('الدفع ببطاقة الهدايا يحتاج اتصالاً بالخادم للتحقق من الرصيد.'));
      return;
    }
    const code = giftCardCode.trim();
    if (!code) return;
    setGiftCardMessage(null);
    try {
      const res = await giftCardsAPI.check(code);
      const data = res.data as {
        id?: number;
        balance?: number | string;
        current_balance?: number | string;
        remaining_balance?: number | string;
        can_redeem?: boolean;
        code?: string;
        status?: string;
      } | null;
      if (res.status !== 'success' || !data?.id || data.can_redeem === false) {
        setGiftCardMessage(res.message || tx('بطاقة الهدايا غير صالحة'));
        return;
      }
      const balance = Number(data.current_balance ?? data.balance ?? data.remaining_balance ?? 0);
      if (balance <= 0) {
        setGiftCardMessage(tx('رصيد البطاقة غير كافٍ'));
        return;
      }
      const amount = Math.min(balance, effectiveTotal);
      setAppliedGiftCard({ id: data.id, code: String(data.code ?? code), balance, amount });
      setGiftCardMessage(`رصيد البطاقة: ${money(balance)}`);
      const remainder = Math.max(0, effectiveTotal - amount);
      if (remainder > 0.01) setPaid(String(remainder));
      else setPaid('0');
    } catch (err) {
      setGiftCardMessage(normalizeApiError(err).message);
    }
  };

  const handleCheckout = async () => {
    if (checkoutLockRef.current || submitting) return;
    checkoutLockRef.current = true;
    try {
    setCheckoutMessage(null);
    if (!shift) {
      setCheckoutMessage(tx('يجب فتح وردية قبل إتمام البيع.'));
      return;
    }
    try {
      await assertActiveRegisterSessionForSale(registerMode);
    } catch {
      setCheckoutMessage(tx('يجب فتح جلسة كاشير قبل إتمام البيع.'));
      setCheckoutOpen(false);
      return;
    }
    if (!isOnline && selectedTable) {
      setCheckoutMessage(tx('طلب الطاولة يحتاج اتصالاً بالخادم لحفظ حالة الطاولة ومنع تكرار الطلب.'));
      return;
    }
    let settleOrderId: number | string | null = selectedTable?.activeOrderId ?? null;
    if (selectedTable && orderType === 'dine_in' && isOnline) {
      cancelPendingTableDraftSync();
      const syncResult = await syncPosTableDraftBeforeCheckout({
        table: selectedTable,
        cart,
        checkoutTotals: {
          gross: checkoutTotals.gross,
          tax: checkoutTotals.tax,
          invoiceDiscount: checkoutTotals.invoiceDiscount,
          promotionDiscount: checkoutTotals.promotionDiscount,
          couponDiscount: checkoutTotals.couponDiscount,
          serviceCharge: checkoutTotals.serviceCharge,
          total: checkoutTotals.totalBeforeLoyalty,
        },
        effectiveTotal,
        selectedCustomerId: selectedCustomer?.id ?? null,
        notes,
        allowCoupons,
        allowManualDiscount,
        appliedCoupon,
        updateTableMeta,
        restoreCartContext,
      });
      if (!syncResult.ok) {
        setCheckoutMessage(syncResult.message || tx('تعذر حفظ طلب الطاولة'));
        return;
      }
      settleOrderId = syncResult.activeOrderId ?? selectedTable.activeOrderId ?? settleOrderId;
      if (!settleOrderId) {
        settleOrderId = await resolveActiveTableOrderId(selectedTable.id);
        if (settleOrderId) updateTableMeta({ activeOrderId: settleOrderId });
      }
      if (!settleOrderId && cart.length > 0) {
        setCheckoutMessage(tx('تعذر حفظ طلب الطاولة على الخادم قبل التحصيل. حاول مرة أخرى.'));
        return;
      }
    }
    if (!isOnline && loyaltyPointsNum > 0) {
      setCheckoutMessage(tx('استبدال النقاط يحتاج اتصالاً بالخادم للتحقق من الرصيد.'));
      return;
    }
    if (loyaltyPointsNum > 0 && pointsBalance != null && loyaltyPointsNum > pointsBalance) {
      setCheckoutMessage(tx('النقاط أكثر من الرصيد المتاح'));
      return;
    }
    if (paymentType === 'gift_card') {
      if (!isOnline) {
        setCheckoutMessage(tx('الدفع ببطاقة الهدايا يحتاج اتصالاً بالخادم للتحقق من الرصيد.'));
        return;
      }
      if (!appliedGiftCard) {
        setCheckoutMessage(tx('تحقق من بطاقة الهدايا أولاً'));
        return;
      }
    }
    if (needsDelivery && !platformManagedDelivery) {
      if (!selectedCustomer && !offlineCustomerSnapshot?.phone?.trim()) {
        setCheckoutMessage(tx('يجب اختيار عميل قبل التوصيل.'));
        return;
      }
      if (!deliveryAddress.trim()) {
        setCheckoutMessage(tx('أدخل عنوان التوصيل.'));
        return;
      }
      const deliveryPhoneReady =
        deliveryPhone.trim() ||
        (selectedCustomer?.phone ? String(selectedCustomer.phone).trim() : '') ||
        (offlineCustomerSnapshot?.phone ? offlineCustomerSnapshot.phone.trim() : '');
      if (!deliveryPhoneReady) {
        setCheckoutMessage(tx('أدخل هاتف التوصيل.'));
        return;
      }
      if (!deliveryZonesKnown) {
        setCheckoutMessage(tx('تعذر التحقق من مناطق التوصيل لهذا الفرع. حدّث الكتالوج أولاً.'));
        return;
      }
      if (deliveryZones.length > 0 && !deliveryZoneId) {
        setCheckoutMessage(tx('اختر منطقة التوصيل أولاً.'));
        return;
      }
    }
    if (paymentType === 'layaway') {
      if (!selectedCustomer) {
        setCheckoutMessage(tx('التقسيط يتطلب اختيار عميل.'));
        return;
      }
      if (!isOnline) {
        setCheckoutMessage(tx('بيع التقسيط يحتاج اتصالاً بالخادم.'));
        return;
      }
      const terms = buildLayawayTerms();
      if (!terms) {
        setCheckoutMessage(tx('أكمل شروط التقسيط (الأقساط، التاريخ، الدفعة المقدمة).'));
        return;
      }
    }
    if (appliedCoupon && allowCoupons) {
      const cartTotal = Math.max(0, checkoutTotals.gross - checkoutTotals.promotionDiscount - manualDiscountAmount);
      const next = await revalidateAppliedCoupon(appliedCoupon, {
        cartTotal,
        customerId: selectedCustomer?.id ?? null,
        branchId: activeBranch?.id ?? null,
        online: isOnline,
        coupons,
        validateOnline: async (params) => {
          const res = await couponsAPI.validate(params);
          return res as { status?: string; data?: { coupon?: Coupon; discount?: number } | null; message?: string };
        },
      });
      if (!next) {
        setAppliedCoupon(null);
        setCheckoutMessage(tx('لم يعد الكوبون المطبّق صالحاً لهذا المبلغ.'));
        return;
      }
      if (next.discount !== appliedCoupon.discount) {
        setAppliedCoupon(next);
      }
    }
    setSubmitting(true);
    const isDriverCod = needsDelivery && deliveryCollectionMethod === 'driver';
    const giftAmount = !isDriverCod && paymentType === 'gift_card' && appliedGiftCard ? appliedGiftCard.amount : 0;
    const cashDue = Math.max(0, effectiveTotal - giftAmount);
    const paidAmount = isDriverCod
      ? 0
      : paymentType === 'layaway'
        ? Number(paid) || 0
        : paymentType === 'gift_card'
        ? Math.round((giftAmount + (cashDue > 0.01 ? Math.max(cashDue, Number(paid) || cashDue) : 0)) * 100) / 100
        : Number(paid || effectiveTotal);
    const resolvedPaymentAccountId =
      isDriverCod || salePaymentType === 'split'
        ? null
        : paymentType === 'gift_card'
          ? (defaultPaymentAccount(financialAccounts, 'cash', paymentCashTarget)?.id ?? (paymentAccountId || null))
          : paymentAccountId;
    const result = await submitSale(
      salePaymentType,
      paidAmount,
      notes,
      !isDriverCod && salePaymentType === 'split' ? splitLines : undefined,
      appliedCoupon ? { coupon_id: appliedCoupon.coupon.id, coupon_discount: appliedCoupon.discount } : undefined,
      manualDiscountAmount,
      {
        loyaltyPointsRedeemed: loyaltyPointsNum > 0 ? loyaltyPointsNum : undefined,
        clientUuid: checkoutClientUuidRef.current ?? (checkoutClientUuidRef.current = createUuid()),
        loyaltyDiscount: loyaltyDiscount > 0 ? loyaltyDiscount : undefined,
        giftCard:
          !isDriverCod && paymentType === 'gift_card' && appliedGiftCard
            ? { id: appliedGiftCard.id, code: appliedGiftCard.code, amount: appliedGiftCard.amount }
            : undefined,
        layawayTerms: isDriverCod ? null : buildLayawayTerms(),
        orderType,
        paymentAccountId: resolvedPaymentAccountId,
        paymentReference: isDriverCod || salePaymentType === 'split' ? null : paymentReference.trim() || null,
        cashTendered: !isDriverCod && paymentType === 'cash' ? Math.max(paidAmount, Number(paid) || 0) : undefined,
        deliveryFee: needsDelivery ? deliveryFee : 0,
        deliveryAddress: needsDelivery ? deliveryAddress.trim() : undefined,
        deliveryPhone: needsDelivery
          ? (deliveryPhone.trim() ||
              (selectedCustomer?.phone ? String(selectedCustomer.phone).trim() : undefined) ||
              offlineCustomerSnapshot?.phone?.trim())
          : undefined,
        deliveryZoneId: needsDelivery ? deliveryZoneId || null : null,
        customerAddressId: needsDelivery ? customerAddressId : null,
        customerSnapshot: !selectedCustomer && offlineCustomerSnapshot ? offlineCustomerSnapshot : null,
        deliveryFeeOverrideReason:
          needsDelivery && manualDeliveryFee.trim() !== '' ? deliveryFeeOverrideReason.trim() || null : null,
        deliveryCollectionMethod: needsDelivery ? deliveryCollectionMethod : undefined,
        salesChannelId: selectedSalesChannelId,
        externalOrderReference: selectedSalesChannelId ? externalOrderReference.trim() || null : null,
        diningTableId: selectedTable?.id ?? null,
        tableName: selectedTable?.name ?? null,
        shiftId: shift?.id ?? null,
        shiftVaultId: shift?.vault_id ?? null,
        cashTarget: paymentCashTarget,
        settlePendingTakeaway:
          !selectedTable && activePendingTakeaway?.id
            ? {
                saleId: Number(activePendingTakeaway.id),
                expectedCartRevision: activePendingTakeaway.cart_revision ?? null,
                expectedSaleUpdatedAt: activePendingTakeaway.updated_at ?? null,
              }
            : undefined,
        settleTable:
          selectedTable && orderType === 'dine_in'
            ? { tableId: selectedTable.id, orderId: settleOrderId }
            : undefined,
        onPrintComplete: (printFeedback) => {
          void notifyPostCheckoutPrint(printFeedback, toast, () => {
            navigation.getParent?.()?.navigate('MoreTab', { screen: 'PrintQueue' });
          });
        },
      },
    );
    setCheckoutMessage(result.message);
    if (!result.ok && !result.queued && result.message) {
      toast.error(result.message);
    }
    if (result.ok || result.queued) {
      checkoutClientUuidRef.current = null;
      setPosNotice(result.message);
      if (result.receiptPayload) {
        setLastReceipt(result.receiptPayload);
        toast.show(result.message, 'success', {
          label: tx('معاينة الإيصال'),
          onPress: () => setReceiptPreviewOpen(true),
        });
      }
      if (activePendingTakeaway?.id) {
        setActivePendingTakeaway(null);
        void refreshPendingTakeaways();
      }
      setCheckoutOpen(false);
      setPaid('');
      setNotes('');
      setCouponCode('');
      setManualDiscount('');
      setManualDiscountPercent('');
      setAppliedCoupon(null);
      setCouponMessage(null);
      setLayawayTermMonths('');
      setLayawayMarkupPercent('0');
      setLayawayFirstDueDate('');
      setNeedsDelivery(false);
      setDeliveryCollectionMethod('cashier');
      if (selectedTable?.id) {
        cancelPendingTableDraftSync();
        await releaseLocalTable(selectedTable.id);
        await setDiningTable(null, { forceRelease: true, skipServerRelease: true });
      }
      setDeliveryZoneId('');
      setDeliveryAddress('');
      setDeliveryPhone('');
      setCustomerAddressId(null);
      setOfflineCustomerSnapshot(null);
      setManualDeliveryFee('');
      setDeliveryFeeOverrideReason('');
      setExternalOrderReference('');
      setSplitLines([]);
      setLoyaltyPointsInput('');
      setGiftCardCode('');
      setAppliedGiftCard(null);
      setGiftCardMessage(null);
      setPaymentAccountId('');
      setPaymentReference('');
      setPaymentType('cash');
      setCheckoutMessage(null);
      if (result.ok && isOnline) {
        void loadCatalog();
      }
    }
    } finally {
      checkoutLockRef.current = false;
      setSubmitting(false);
    }
  };

  const openCheckout = useCallback(() => {
    if (!shift) {
      setPosNotice(tx('يجب فتح وردية قبل إتمام البيع.'));
      return;
    }
    if (registerMode === 'multi_register' && !registerSessionReady) {
      setPosNotice(tx('يجب فتح جلسة كاشير قبل إتمام البيع.'));
      return;
    }
    setCheckoutMessage(null);
    setCouponMessage(null);
    setGiftCardMessage(null);
    setPaymentType((current) =>
      current === 'layaway' || current === 'split' || current === 'wallet' ? 'cash' : current,
    );
    setPaid(paymentType === 'credit' || paymentType === 'layaway' ? '0' : String(effectiveTotal));
    setCheckoutOpen(true);
  }, [effectiveTotal, paymentType, registerMode, registerSessionReady, shift, tx]);

  const handleExitCategory = useCallback(() => {
    setShowCategoryCards(true);
    setCategoryId('all');
    setQuery('');
  }, []);

  const handleCategoryChange = useCallback((id: string) => {
    setCategoryId(id);
    setShowCategoryCards(false);
  }, []);

  const handleShowAllProducts = useCallback(() => {
    setCategoryId('all');
    setShowCategoryCards(false);
  }, []);

  const handleSelectCategory = useCallback((id: string) => {
    setCategoryId(id);
    setShowCategoryCards(false);
  }, []);

  const openCustomerSheet = useCallback(() => setCustomerOpen(true), []);
  const openCashMovement = useCallback(() => setCashMovementOpen(true), []);
  const openTables = useCallback(() => setTablesOpen(true), []);
  const openHoldList = useCallback(() => {
    setHoldCartsMode('list');
    setHoldCartsOpen(true);
  }, []);
  const openHoldSave = useCallback(() => {
    setHoldCartsMode('save');
    setHoldCartsOpen(true);
  }, []);

  const activeCategoryName = useMemo(() => {
    if (showCategoryCards || categoryId === 'all') return null;
    return categoryItems.find((cat) => cat.id === categoryId)?.name ?? null;
  }, [showCategoryCards, categoryId, categoryItems]);

  const isAdmin = useMemo(
    () => Boolean(user?.is_super_admin || hasPermission(user, 'access_admin_routes')),
    [user],
  );
  const canCloseShift = hasPermission(user, 'close_shift');
  const showShiftSummaryAction = Boolean(shift && !isCashierRole(user));
  const showCloseShiftAction = Boolean(
    shift &&
      canCloseShift &&
      cashierMayCloseBranchShift({
        isCashier: isCashierRole(user),
        registerMode,
        canManageShifts:
          hasPermission(user, 'manage_shifts') || hasPermission(user, 'access_admin_routes'),
      }),
  );
  const showOpenDrawerAction = Boolean(shift);

  useEffect(() => {
    if (!showCloseShiftAction && closeShiftOpen) {
      setCloseShiftOpen(false);
    }
  }, [showCloseShiftAction, closeShiftOpen]);

  const handleOpenDrawer = useCallback(async () => {
    if (drawerBusy) return;
    setDrawerBusy(true);
    try {
      await openCashDrawer({
        branchId: activeBranch?.id ?? null,
        catalogSettings: catalogSettings ?? {},
      });
      void cashDrawerAPI.logOpen().catch(() => {});
      setPosNotice(tx('تم فتح الدرج.'));
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setDrawerBusy(false);
    }
  }, [activeBranch, catalogSettings, drawerBusy, toast, tx]);

  const shiftToolbarProps = useMemo(
    () => ({
      ...(showShiftSummaryAction ? { onShiftSummary: () => setShiftSummaryOpen(true) } : {}),
      ...(showOpenDrawerAction ? { onOpenDrawer: () => void handleOpenDrawer() } : {}),
      ...(showCloseShiftAction ? { onCloseShift: () => setCloseShiftOpen(true) } : {}),
      openDrawerBusy: drawerBusy,
    }),
    [showShiftSummaryAction, showOpenDrawerAction, showCloseShiftAction, handleOpenDrawer, drawerBusy],
  );

  const handleExitPos = useCallback(() => {
    const hasCartItems = cart.length > 0;
    const title = tx('خروج من نقطة البيع');
    const message = hasCartItems
      ? tx('توجد منتجات في السلة. هل تريد الخروج من نقطة البيع؟')
      : tx('هل تريد الخروج من شاشة نقطة البيع؟');

    void dialog
      .confirm({
        title,
        message,
        confirmLabel: tx('خروج'),
        cancelLabel: tx('إلغاء'),
        tone: 'danger',
        icon: 'logout',
      })
      .then((ok) => {
        if (!ok) return;
        const parent = navigation.getParent?.();
        if (parent?.navigate) {
          parent.navigate('DashboardTab');
          return;
        }
        if (navigation.canGoBack?.()) {
          navigation.goBack();
        }
      });
  }, [cart.length, navigation, dialog, tx]);

  const showCatalog = isTablet || mobileTab === 'catalog';
  const showCart = isTablet || mobileTab === 'cart';
  const kitchenPrintEnabled = useMemo(() => isKitchenPrintEnabled(catalogSettings), [catalogSettings]);
  const unpaidTakeawayKitchenEnabled = useMemo(
    () => isUnpaidTakeawayKitchenEnabled(catalogSettings),
    [catalogSettings],
  );
  const splitPaid = useMemo(() => splitLines.reduce((sum, line) => sum + (parseFloat(line.amount) || 0), 0), [splitLines]);
  const splitRemaining = Math.max(0, effectiveTotal - splitPaid);

  const refreshPendingTakeaways = useCallback(async () => {
    if (!isOnline || !activeBranch?.id) {
      setPendingTakeaways([]);
      return;
    }
    setPendingTakeawaysLoading(true);
    try {
      const res = await pendingTakeawayAPI.list();
      const rows = Array.isArray(res.data) ? res.data : [];
      setPendingTakeaways(rows);
    } catch {
      /* optional permission/offline */
    } finally {
      setPendingTakeawaysLoading(false);
    }
  }, [isOnline, activeBranch?.id]);

  useEffect(() => {
    void refreshPendingTakeaways();
  }, [refreshPendingTakeaways]);

  useEffect(() => {
    if (!pendingOpenCheckout || cart.length === 0) return;
    setPendingOpenCheckout(false);
    openCheckout();
  }, [pendingOpenCheckout, cart.length, openCheckout]);

  const handleOpenPendingTakeaways = useCallback(() => {
    setPendingTakeawaysOpen(true);
    void refreshPendingTakeaways();
  }, [refreshPendingTakeaways]);

  const handleOpenPendingTakeawayOrder = useCallback(
    async (sale: PendingTakeawaySale, settleAfterOpen = false) => {
      const id = Number(sale.id);
      if (!Number.isFinite(id)) return;
      const res = await pendingTakeawayAPI.get(id);
      const fresh = (res.data ?? sale) as PendingTakeawaySale;
      if (selectedTable) {
        await setDiningTable(null, { forceRelease: true });
      }
      setNeedsDelivery(false);
      restoreCartContext(cartContextFromSale(fresh));
      setNotes(typeof fresh.notes === 'string' ? fresh.notes : '');
      setActivePendingTakeaway(fresh);
      setPosNotice(`تم فتح طلب التيك أواي المعلق ${pendingTakeawayOrderRef(fresh)}.`);
      if (!isTablet) setMobileTab('cart');
      if (settleAfterOpen) {
        setPendingOpenCheckout(true);
      }
    },
    [selectedTable, setDiningTable, restoreCartContext, isTablet],
  );

  const handleCancelPendingTakeawayOrder = useCallback(
    async (sale?: PendingTakeawaySale) => {
      const target = sale ?? activePendingTakeaway;
      const id = Number(target?.id);
      if (!Number.isFinite(id) || !target) return;
      setPendingTakeawayBusy(true);
      try {
        await pendingTakeawayAPI.cancel(id, {
          client_op_id: createUuid(),
          expected_cart_revision: target.cart_revision ?? null,
        });
        if (activePendingTakeaway?.id && Number(activePendingTakeaway.id) === id) {
          clearCartContext();
          setNotes('');
        }
        setPosNotice(`تم إلغاء طلب التيك أواي ${pendingTakeawayOrderRef(target)}.`);
        await refreshPendingTakeaways();
      } catch (err) {
        toast.error(normalizeApiError(err).message);
      } finally {
        setPendingTakeawayBusy(false);
      }
    },
    [activePendingTakeaway, clearCartContext, refreshPendingTakeaways, toast],
  );

  const confirmCancelActivePendingTakeaway = useCallback(() => {
    if (!activePendingTakeaway) return;
    void dialog
      .confirm({
        title: tx('إلغاء طلب تيك أواي معلق'),
        message: `هل تريد إلغاء الطلب ${pendingTakeawayOrderRef(activePendingTakeaway)} نهائياً؟`,
        confirmLabel: tx('إلغاء الطلب'),
        cancelLabel: tx('تراجع'),
        tone: 'danger',
        icon: 'cancel',
      })
      .then((ok) => {
        if (ok) void handleCancelPendingTakeawayOrder(activePendingTakeaway);
      });
  }, [activePendingTakeaway, dialog, tx, handleCancelPendingTakeawayOrder]);

  const handleSendTakeawayToKitchen = useCallback(async () => {
    if (!activeBranch?.id) {
      setPosNotice(tx('اختر فرعاً أولاً.'));
      return;
    }
    if (!isOnline) {
      toast.show(tx('حفظ وإرسال التيك أواي للمطبخ يتطلب اتصالاً بالخادم.'), 'warning');
      return;
    }
    if (cart.length === 0 || selectedTable) return;
    setPendingTakeawayBusy(true);
    try {
      const posRegisterId = await getSelectedPosRegisterId();
      const registerSessionId = await getActiveRegisterSessionId();
      const draft = buildPendingTakeawayDraft({
        lines: cart,
        subtotal: checkoutTotals.gross,
        tax: checkoutTotals.tax,
        invoiceDiscount: checkoutTotals.invoiceDiscount,
        promotionDiscount: checkoutTotals.promotionDiscount,
        couponDiscount: checkoutTotals.couponDiscount,
        couponId: allowCoupons ? appliedCoupon?.coupon?.id ?? null : null,
        serviceCharge: checkoutTotals.serviceCharge,
        total: effectiveTotal,
        customerId: selectedCustomer?.id ?? null,
        notes,
        clientUuid: activePendingTakeaway?.client_uuid || createUuid(),
        clientOpId: createUuid(),
        expectedSaleUpdatedAt: activePendingTakeaway?.updated_at ?? null,
        expectedCartRevision: activePendingTakeaway?.cart_revision ?? null,
        posRegisterId,
        registerSessionId,
        shiftId: shift?.id ?? null,
      });

      const savedRes = activePendingTakeaway?.id
        ? await pendingTakeawayAPI.update(Number(activePendingTakeaway.id), draft)
        : await pendingTakeawayAPI.create(draft);
      const savedSale = (savedRes.data ?? {}) as PendingTakeawaySale;
      const saleId = Number(savedSale.id);
      if (Number.isFinite(saleId) && saleId > 0) {
        await pendingTakeawayAPI.dispatchKitchen(saleId, { client_op_id: createUuid() });
        const freshRes = await pendingTakeawayAPI.get(saleId);
        const freshSale = (freshRes.data ?? savedSale) as PendingTakeawaySale;
        setActivePendingTakeaway(freshSale);
        if (!isServerKitchenPrintQueueEnabled(catalogSettings) && kitchenPrintEnabled) {
          void printKitchenFromCart({
            cart,
            products,
            branchId: activeBranch.id,
            branchName: activeBranch.name,
            tableName: `تيك أواي ${pendingTakeawayOrderRef(freshSale)}`,
            catalogSettings,
          }).catch(() => {});
        }
        setPosNotice(`تم حفظ وإرسال طلب التيك أواي ${pendingTakeawayOrderRef(freshSale)} للمطبخ.`);
        toast.success(`تم إرسال ${pendingTakeawayOrderRef(freshSale)} للمطبخ`);
        await refreshPendingTakeaways();
      }
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setPendingTakeawayBusy(false);
    }
  }, [
    activeBranch,
    isOnline,
    cart,
    selectedTable,
    checkoutTotals,
    allowCoupons,
    appliedCoupon,
    effectiveTotal,
    selectedCustomer?.id,
    notes,
    activePendingTakeaway,
    shift?.id,
    catalogSettings,
    kitchenPrintEnabled,
    products,
    toast,
    tx,
    refreshPendingTakeaways,
  ]);

  const handlePrintKitchen = useCallback(async () => {
    if (!activeBranch?.id) {
      setPosNotice(tx('اختر فرعاً أولاً.'));
      return;
    }
    try {
      const result = await printKitchenFromCart({
        cart,
        products,
        branchId: activeBranch.id,
        branchName: activeBranch.name,
        tableName: selectedTableName,
        catalogSettings,
      });
      setPosNotice(result.message);
    } catch (err) {
      setPosNotice(normalizeApiError(err).message);
    }
  }, [activeBranch, cart, products, selectedTableName, catalogSettings, tx]);

  const handlePrintTableInvoice = useCallback(async () => {
    if (!activeBranch?.id) {
      setPosNotice(tx('اختر فرعاً أولاً.'));
      return;
    }
    if (!selectedTable) {
      setPosNotice(tx('اختر طاولة أولاً.'));
      return;
    }
    if (cart.length === 0) {
      setPosNotice(tx('السلة فارغة.'));
      return;
    }
    try {
      const result = await printTablePreInvoiceFromCart({
        branchId: activeBranch.id,
        branchName: activeBranch.name,
        cashierName: user?.name,
        cartLines: cart,
        products,
        categories,
        catalogSettings: catalogSettings ?? {},
        subtotal: checkoutTotals.gross,
        discount: checkoutTotals.invoiceDiscount,
        tax: checkoutTotals.tax,
        total: effectiveTotal,
        tableName: selectedTableName,
      });
      setPosNotice(result.message);
    } catch (err) {
      setPosNotice(normalizeApiError(err).message);
    }
  }, [
    activeBranch,
    cart,
    categories,
    catalogSettings,
    checkoutTotals.gross,
    checkoutTotals.invoiceDiscount,
    checkoutTotals.tax,
    effectiveTotal,
    products,
    selectedTable,
    selectedTableName,
    user,
    tx,
  ]);

  const printKitchenAction = useCallback(() => {
    void handlePrintKitchen();
  }, [handlePrintKitchen]);
  const printTableInvoiceAction = useCallback(() => {
    void handlePrintTableInvoice();
  }, [handlePrintTableInvoice]);

  const cartPanelProps = useMemo(
    () => ({
      cart,
      effectiveTotal,
      subtotal: totals.subtotal,
      selectedTableId: selectedTable?.id ?? null,
      onSelectTakeaway: handleSelectTakeaway,
      onSelectDineIn: handleSelectDineIn,
      orderModeDisabled: tableSwitching,
      shiftError,
      hasShift: !!shift,
      pendingCount: pendingOrders.length,
      selectedCustomerName: selectedCustomer?.name ?? null,
      selectedTableName,
      taxLabel,
      serviceChargeLabel,
      deliveryFeeLabel,
      splitPaid: paymentType === 'split' && splitLines.length > 0 ? splitPaid : null,
      splitRemaining: paymentType === 'split' && splitLines.length > 0 ? splitRemaining : null,
      onSelectCustomer: openCustomerSheet,
      onClearCart: clearCartContext,
      onCheckout: openCheckout,
      onCashMovement: openCashMovement,
      ...(POS_HOLD_CARTS_ENABLED
        ? {
            onOpenHoldCarts: openHoldList,
            onSaveHoldCart: openHoldSave,
          }
        : {}),
      onUpdateQty: updateQuantity,
      onEditLine: (key: string, line: import('@/store/posStore').CartLine) =>
        setEditingLine({ key, line }),
      onRemoveLine: removeLine,
      onPrintKitchen: kitchenPrintEnabled ? printKitchenAction : undefined,
      onPrintTableInvoice: selectedTable ? printTableInvoiceAction : undefined,
      kitchenPrintEnabled,
      pendingTakeawaysCount: pendingTakeaways.length,
      activePendingTakeawayRef: activePendingTakeaway ? pendingTakeawayOrderRef(activePendingTakeaway) : null,
      unpaidTakeawayKitchenEnabled,
      pendingTakeawayBusy,
      onOpenPendingTakeaways: handleOpenPendingTakeaways,
      onSendTakeawayToKitchen: handleSendTakeawayToKitchen,
      onCancelPendingTakeaway: confirmCancelActivePendingTakeaway,
      onPreviewLastReceipt: lastReceipt ? () => setReceiptPreviewOpen(true) : undefined,
    }),
    [
      cart,
      clearCartContext,
      deliveryFeeLabel,
      effectiveTotal,
      handleSelectDineIn,
      handleSelectTakeaway,
      kitchenPrintEnabled,
      openCashMovement,
      openCheckout,
      openCustomerSheet,
      openHoldList,
      openHoldSave,
      paymentType,
      pendingOrders.length,
      pendingTakeaways.length,
      activePendingTakeaway,
      unpaidTakeawayKitchenEnabled,
      pendingTakeawayBusy,
      handleOpenPendingTakeaways,
      handleSendTakeawayToKitchen,
      confirmCancelActivePendingTakeaway,
      lastReceipt,
      printKitchenAction,
      printTableInvoiceAction,
      removeLine,
      selectedCustomer?.name,
      selectedTable,
      selectedTableName,
      serviceChargeLabel,
      shift,
      shiftError,
      splitLines.length,
      splitPaid,
      splitRemaining,
      tableSwitching,
      taxLabel,
      totals.subtotal,
      updateQuantity,
    ],
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: isTablet ? c.surfaceMuted : c.background }, rootRtl]}
      edges={isTablet ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']}
    >
      {isTablet ? (
        <PosTabletScreen
          shiftLabel={shiftLabel}
          hasShift={!!shift}
          cashierName={user?.name}
          lastSyncedLabel={lastSyncedLabel}
          onExitPos={handleExitPos}
          onCashMovement={openCashMovement}
          onOpenTables={openTables}
          onOpenPendingTakeaways={handleOpenPendingTakeaways}
          pendingTakeawaysCount={pendingTakeaways.length}
          onCloseRegisterSession={
            registerMode === 'multi_register' && registerSessionReady
              ? () => setCloseRegisterOpen(true)
              : undefined
          }
          {...shiftToolbarProps}
          {...(POS_HOLD_CARTS_ENABLED
            ? {
                onOpenHoldCarts: cartPanelProps.onOpenHoldCarts,
                onSaveHoldCart: cartPanelProps.onSaveHoldCart,
              }
            : {})}
          posNotice={posNotice}
          activeBranch={activeBranch}
          loading={loading}
          products={products}
          error={error}
          onRetryCatalog={loadCatalog}
          query={query}
          onQueryChange={setQuery}
          onSubmitBarcode={handleBarcodeSubmit}
          categories={categoryItems}
          categoryId={categoryId}
          onCategoryChange={handleCategoryChange}
          showCategoryCards={showCategoryCards}
          onShowCategoryCards={handleExitCategory}
          onShowAllProducts={handleShowAllProducts}
          onSelectCategory={handleSelectCategory}
          onExitCategory={handleExitCategory}
          activeCategoryName={activeCategoryName}
          filteredProducts={filteredProducts}
          productQuantities={productQuantities}
          onProductPress={handleProductPress}
          catalogRefreshing={catalogRefreshing}
          onRefreshCatalog={refreshCatalog}
          cartPanelProps={cartPanelProps}
        />
      ) : (
        <>
          <PosTopBar
            mobileTab={mobileTab}
            onMobileTabChange={setMobileTab}
            cartCount={cartItemCount}
            cartPulse={cartPulse}
            shiftLabel={shiftLabel}
            hasShift={!!shift}
            branchName={activeBranch?.name}
            cashierName={user?.name}
            lastSyncedLabel={lastSyncedLabel}
            showMobileTabs
            onExit={handleExitPos}
            onCashMovement={openCashMovement}
            onOpenTables={openTables}
            onOpenPendingTakeaways={handleOpenPendingTakeaways}
            pendingTakeawaysCount={pendingTakeaways.length}
            registerLabel={registerMode === 'multi_register' ? registerLabel : null}
            sessionLabel={registerMode === 'multi_register' ? sessionLabel : null}
            onCloseRegisterSession={
              registerMode === 'multi_register' && registerSessionReady
                ? () => setCloseRegisterOpen(true)
                : undefined
            }
            {...shiftToolbarProps}
          />
          <OfflinePrintIndicators compact />
          {posNotice ? (
            <Text
              style={[
                styles.noticeText,
                {
                  color: c.info,
                  backgroundColor: c.surface,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: c.info,
                },
              ]}
            >
              {posNotice}
            </Text>
          ) : null}
          {!activeBranch ? (
            <View style={styles.centered}>
              <AppEmptyState title="اختر فرعاً أولاً" message="نقطة البيع تحتاج فرعاً نشطاً." />
            </View>
          ) : loading && products.length === 0 ? (
            <View style={{ flex: 1 }}>
              <AppSkeletonPosCatalog columns={2} count={6} />
            </View>
          ) : error && products.length === 0 ? (
            <View style={styles.centered}>
              <AppErrorState
                title="تعذر تحميل كتالوج البيع"
                message={error}
                onRetry={loadCatalog}
                retryLabel="إعادة تحميل الكتالوج"
              />
            </View>
          ) : (
        <View style={[styles.workspace, { paddingBottom: tabBarInset }]}>
          {showCart ? (
            <View style={[styles.cartCol, styles.fullCol]}>
              <PosOrderPanel
                {...cartPanelProps}
              />
            </View>
          ) : null}
          {showCatalog ? (
            <View style={[styles.catalogCol, styles.fullCol]}>
              <PosCatalogPanel
                query={query}
                onQueryChange={setQuery}
                onSubmitBarcode={handleBarcodeSubmit}
                categories={categoryItems}
                categoryId={categoryId}
                onCategoryChange={handleCategoryChange}
                showCategoryCards={showCategoryCards}
                onShowCategoryCards={handleExitCategory}
                onShowAllProducts={handleShowAllProducts}
                onSelectCategory={handleSelectCategory}
                onExitCategory={handleExitCategory}
                activeCategoryName={activeCategoryName}
                products={filteredProducts}
                productQuantities={productQuantities}
                onProductPress={handleProductPress}
                refreshing={catalogRefreshing}
                onRefresh={() => void refreshCatalog()}
              />
            </View>
          ) : null}
        </View>
          )}
        </>
      )}

      <PosPaymentModal
        visible={checkoutOpen}
        onClose={() => {
          checkoutClientUuidRef.current = null;
          setCheckoutOpen(false);
        }}
        amountDue={effectiveTotal}
        itemCount={cart.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0)}
        walletText={walletText}
        walletBalance={walletBalance}
        pointsBalance={pointsBalance}
        loyaltyEgpPerPoint={loyaltyEgpPerPoint}
        loyaltyPointsInput={loyaltyPointsInput}
        onLoyaltyPointsInputChange={setLoyaltyPointsInput}
        loyaltyDiscount={loyaltyDiscount}
        loyaltyBlockedOffline={!isOnline}
        isOnline={isOnline}
        paymentType={paymentType}
        onPaymentTypeChange={(value) => {
          setPaymentType(value);
          if (value === 'layaway' || value === 'credit') setPaid('0');
        }}
        paid={paid}
        onPaidChange={setPaid}
        allowManualDiscount={allowManualDiscount}
        manualDiscount={manualDiscount}
        manualDiscountPercent={manualDiscountPercent}
        onManualDiscountChange={handleManualDiscountAmountChange}
        onManualDiscountPercentChange={handleManualDiscountPercentChange}
        allowCoupons={allowCoupons}
        couponCode={couponCode}
        onCouponCodeChange={setCouponCode}
        appliedCoupon={appliedCoupon}
        onValidateCoupon={() => void validateCoupon()}
        onRemoveCoupon={removeCoupon}
        couponMessage={couponMessage}
        giftCardCode={giftCardCode}
        onGiftCardCodeChange={setGiftCardCode}
        onValidateGiftCard={() => void validateGiftCard()}
        onClearGiftCard={() => {
          setAppliedGiftCard(null);
          setGiftCardMessage(null);
        }}
        appliedGiftCard={appliedGiftCard}
        giftCardMessage={giftCardMessage}
        notes={notes}
        onNotesChange={setNotes}
        checkoutMessage={checkoutMessage}
        hasCustomer={!!selectedCustomer}
        selectedTableName={selectedTableName}
        customerName={selectedCustomer?.name ?? null}
        financialAccounts={financialAccounts}
        hasOpenShift={Boolean(shift)}
        branchSettings={activeBranch?.settings ?? null}
        shiftVaultId={shift?.vault_id ?? null}
        registerMode={registerMode}
        sessionDrawerAccountId={sessionDrawerAccountId}
        hasActiveRegisterSession={registerSessionReady}
        paymentAccountId={paymentAccountId}
        onPaymentAccountIdChange={setPaymentAccountId}
        paymentReference={paymentReference}
        onPaymentReferenceChange={setPaymentReference}
        settlingPendingTakeawayLabel={
          !selectedTable && activePendingTakeaway ? pendingTakeawayOrderRef(activePendingTakeaway) : null
        }
        splitLines={splitLines}
        onSplitLinesChange={setSplitLines}
        onConfirm={() => void handleCheckout()}
        loading={submitting}
        subtotal={checkoutTotals.gross}
        discount={checkoutTotals.invoiceDiscount}
        totalBeforeLoyalty={checkoutTotals.totalBeforeLoyalty}
        promotionDiscount={checkoutTotals.promotionDiscount}
        tax={checkoutTotals.tax}
        serviceCharge={checkoutTotals.serviceCharge}
        deliveryFeeSummary={checkoutTotals.deliveryFee}
        loyaltyPointsRedeemed={loyaltyPointsNum}
        layawayTermMonths={layawayTermMonths}
        onLayawayTermMonthsChange={setLayawayTermMonths}
        layawayMarkupPercent={layawayMarkupPercent}
        onLayawayMarkupPercentChange={setLayawayMarkupPercent}
        layawayFirstDueDate={layawayFirstDueDate}
        onLayawayFirstDueDateChange={setLayawayFirstDueDate}
        customers={customers}
        selectedCustomer={selectedCustomer}
        onSelectCustomer={setCustomer}
        branchId={activeBranch?.id ?? null}
        onCustomerCreated={(customer) => {
          setCustomer(customer);
          void loadCatalog();
        }}
        needsDelivery={needsDelivery}
        onNeedsDeliveryChange={(value) => {
          if (value && selectedTable?.id) {
            void setDiningTable(null, { forceRelease: true });
          }
          setNeedsDelivery(value);
          if (value && isOnline && deliveryZones.length === 0) {
            void loadCatalog();
          }
          if (!value) {
            setDeliveryZoneId('');
            setDeliveryAddress('');
            setDeliveryPhone('');
            setCustomerAddressId(null);
            setOfflineCustomerSnapshot(null);
            setManualDeliveryFee('');
            setDeliveryFeeOverrideReason('');
            setDeliveryCollectionMethod('cashier');
          }
        }}
        deliveryZones={deliveryZones}
        deliveryZonesKnown={deliveryZonesKnown}
        deliveryZoneId={deliveryZoneId}
        onDeliveryZoneChange={setDeliveryZoneId}
        deliveryAddress={deliveryAddress}
        onDeliveryAddressChange={setDeliveryAddress}
        deliveryPhone={deliveryPhone}
        onDeliveryPhoneChange={setDeliveryPhone}
        deliveryFee={deliveryFee}
        customerAddressId={customerAddressId}
        onCustomerAddressIdChange={setCustomerAddressId}
        offlineCustomerSnapshot={offlineCustomerSnapshot}
        onOfflineCustomerSnapshotChange={setOfflineCustomerSnapshot}
        manualDeliveryFee={manualDeliveryFee}
        onManualDeliveryFeeChange={setManualDeliveryFee}
        deliveryFeeOverrideReason={deliveryFeeOverrideReason}
        onDeliveryFeeOverrideReasonChange={setDeliveryFeeOverrideReason}
        deliveryCollectionMethod={deliveryCollectionMethod}
        onDeliveryCollectionMethodChange={(mode) => {
          setDeliveryCollectionMethod(mode);
          if (mode === 'driver') {
            setPaid('0');
          } else if (paymentType === 'credit') {
            setPaymentType('cash');
          }
        }}
        salesChannelsEnabled={salesChannelsEnabled}
        salesChannels={salesChannels}
        selectedSalesChannelId={selectedSalesChannelId}
        onSelectedSalesChannelChange={setSelectedSalesChannelId}
        externalOrderReference={externalOrderReference}
        onExternalOrderReferenceChange={setExternalOrderReference}
        manualDiscountCapPercent={manualDiscountCapPercent}
        maxInvoiceManualDiscount={maxManualDiscountable}
      />

      <ModifierPickerSheet
        visible={modifierOpen}
        product={modifierProduct}
        variant={modifierVariant}
        unitId={modifierUnitId}
        salesChannelId={selectedSalesChannelId}
        onClose={() => {
          setModifierOpen(false);
          setModifierProduct(null);
          setModifierVariant(null);
          setModifierUnitId(null);
        }}
        onConfirm={handleModifierConfirm}
      />

      <CartLineEditorSheet
        visible={Boolean(editingLine)}
        line={editingLine?.line ?? null}
        lineKey={editingLine?.key ?? null}
        product={
          editingLine
            ? products.find((p) => p.id === editingLine.line.product_id) ?? null
            : null
        }
        allowManualDiscount={allowManualDiscount}
        salesChannelId={selectedSalesChannelId}
        maxLineManualDiscount={
          editingLine && manualDiscountCapPercent != null
            ? remainingInvoiceManualDiscount({
                eligibleBase: checkoutTotals.lineGross,
                capPercent: manualDiscountCapPercent,
                lineManualDiscount:
                  Math.max(0, checkoutTotals.lineDiscount - (editingLine.line.discount || 0)) +
                  manualDiscountAmount,
              })
            : null
        }
        onClose={() => setEditingLine(null)}
        onSave={updateLineDetails}
      />

      <PendingTakeawaysSheet
        visible={pendingTakeawaysOpen}
        online={isOnline}
        loading={pendingTakeawaysLoading}
        orders={pendingTakeaways}
        currentSaleId={activePendingTakeaway?.id ? Number(activePendingTakeaway.id) : null}
        onRefresh={refreshPendingTakeaways}
        onOpenOrder={handleOpenPendingTakeawayOrder}
        onCancelOrder={(sale) => handleCancelPendingTakeawayOrder(sale)}
        onClose={() => setPendingTakeawaysOpen(false)}
      />

      <PosReceiptPreviewSheet
        visible={receiptPreviewOpen}
        receipt={lastReceipt}
        onClose={() => setReceiptPreviewOpen(false)}
      />

      <VariantPickerSheet
        visible={variantOpen}
        product={variantProduct}
        onClose={() => {
          setVariantOpen(false);
          setVariantProduct(null);
        }}
        onSelect={handleVariantSelect}
      />

      <AppBottomSheet
        visible={customerOpen}
        onClose={() => setCustomerOpen(false)}
        title="اختيار عميل"
        subtitle="ابحث بالاسم أو رقم الهاتف أو أضف عميلاً سريعاً للطلب الحالي"
        size="form"
        footer={
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <AppButton
                title="بيع بدون عميل"
                variant="secondary"
                onPress={() => {
                  setCustomer(null);
                  setCustomerOpen(false);
                }}
                fullWidth
              />
            </View>
            <View style={{ flex: 1.3 }}>
              <AppButton
                title="إضافة عميل سريع"
                variant="primary"
                leftIcon="person-add"
                onPress={() => {
                  setCustomerOpen(false);
                  setQuickCustomerOpen(true);
                }}
                fullWidth
              />
            </View>
          </View>
        }
      >
        <View style={styles.sheet}>
          <PosCustomerList
            customers={customers}
            selectedCustomerId={selectedCustomer?.id ?? null}
            onSelect={(cust) => {
              setCustomer(cust);
              setCustomerOpen(false);
            }}
          />
        </View>
      </AppBottomSheet>

      <QuickCustomerSheet
        visible={quickCustomerOpen}
        branchId={activeBranch?.id ?? null}
        onClose={() => setQuickCustomerOpen(false)}
        onCreated={(customer) => {
          setCustomer(customer);
          setQuickCustomerOpen(false);
          setPosNotice(tx('تم إضافة العميل واختياره في الطلب.'));
          void loadCatalog();
        }}
      />

      <CashMovementSheet
        visible={cashMovementOpen}
        shift={shift}
        onClose={() => setCashMovementOpen(false)}
        onSuccess={() => {
          setPosNotice(tx('تم تسجيل الحركة النقدية.'));
          void refreshShift();
        }}
      />

      <ShiftSummarySheet
        visible={shiftSummaryOpen}
        shiftId={shift?.id ?? null}
        branchId={activeBranch?.id ?? shift?.branch_id ?? null}
        onClose={() => setShiftSummaryOpen(false)}
      />

      {showCloseShiftAction ? (
      <CloseShiftSheet
        visible={closeShiftOpen}
        shift={shift ? toExtendedShift(shift) : null}
        isAdmin={isAdmin}
        onClose={() => setCloseShiftOpen(false)}
        onSuccess={() => {
          setCloseShiftOpen(false);
          void refreshShift();
        }}
      />
      ) : null}

      <OpenShiftSheet
        visible={isPosFocused && !gateDismissed && needOpenShift}
        branchId={activeBranch?.id ?? null}
        mode="required"
        registerMode={registerMode === 'multi_register' ? 'multi_register' : 'legacy_shared_drawer'}
        onExitPos={exitPosImmediately}
        onClose={() => {}}
        onSuccess={() => void refreshShift()}
      />

      <RegisterSessionGateSheet
        visible={isPosFocused && !gateDismissed && needRegisterSession}
        branchId={activeBranch?.id ?? null}
        onReady={() => {
          setRegisterSessionReady(true);
          void (async () => {
            setRegisterLabel(await getSelectedPosRegisterId());
            setSessionLabel(await getActiveRegisterSessionId());
            setSessionDrawerAccountId(await getCachedSessionDrawerFaId({
              branchId: activeBranch?.id ?? null,
            }));
          })();
        }}
        onExit={exitPosImmediately}
      />

      <CloseRegisterSessionSheet
        visible={closeRegisterOpen}
        onClose={() => setCloseRegisterOpen(false)}
        onClosed={() => {
          setRegisterSessionReady(false);
          setSessionLabel(null);
        }}
      />

      <PosTablesModal
        visible={tablesOpen}
        branchId={activeBranch?.id ?? null}
        isOnline={isOnline}
        selectedTableId={selectedTable?.id ?? null}
        locallyOccupiedIds={locallyOccupiedIds}
        onClose={() => setTablesOpen(false)}
        onSelectTable={(table) => {
          void handleSelectTableFromSheet(table);
        }}
        onTransferTable={handleTransferTableFromSheet}
        onMergeTable={handleMergeTableFromSheet}
      />

      {POS_HOLD_CARTS_ENABLED ? (
        <HoldCartsSheet
          visible={holdCartsOpen}
          initialMode={holdCartsMode}
          cart={cart}
          customer={selectedCustomer}
          manualDiscount={manualDiscountAmount}
          appliedCoupon={appliedCoupon}
          cartTotal={effectiveTotal}
          orderType={orderType}
          onClose={() => setHoldCartsOpen(false)}
          onRestore={(data) => {
            restoreCartContext({
              lines: data.lines,
              cartDiscount: data.manualDiscount,
              customer: data.customer,
              appliedCoupon: data.appliedCoupon,
            });
            setPosNotice(tx('تم استعادة السلة المحفوظة.'));
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function PosCustomerList({
  customers,
  selectedCustomerId,
  onSelect,
}: {
  customers: Customer[];
  selectedCustomerId?: string | number | null;
  onSelect: (c: Customer) => void;
}) {
  const tx = useTu();
  const c = useColors();
  const [searchQuery, setSearchQuery] = useState('');
  const visibleCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers.slice(0, 80);
    return customers
      .filter((cust) => [cust.name, cust.phone].filter(Boolean).join(' ').toLowerCase().includes(q))
      .slice(0, 80);
  }, [customers, searchQuery]);
  return (
    <View style={{ gap: spacing.sm }}>
      <AppSearchField
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="بحث بالاسم أو رقم الهاتف..."
      />
      {visibleCustomers.length > 0 ? (
        visibleCustomers.map((item) => {
          const isSelected = selectedCustomerId != null && String(selectedCustomerId) === String(item.id);
          return (
            <EntityRow
              key={String(item.id)}
              primary={item.name}
              secondary={item.phone ?? 'بدون هاتف مسجّل'}
              meta={item.wallet_balance != null ? `${tx('محفظة:')} ${money(item.wallet_balance)}` : undefined}
              fallback={
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: isSelected ? c.softPrimaryBorder : c.borderSubtle,
                    backgroundColor: isSelected ? c.softPrimary : c.surfaceMuted,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon name="person" size={18} color={isSelected ? c.accent : c.textMuted} weight="duotone" />
                </View>
              }
              onPress={() => onSelect(item)}
            />
          );
        })
      ) : (
        <AppEmptyState title="لا يوجد عملاء مطابقون" message="جرّب اسماً آخر أو أضف عميلاً سريعاً." />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, minHeight: 0 },
  centered: { flex: 1, minHeight: 0, padding: spacing.lg, justifyContent: 'center' },
  workspace: { flex: 1, minHeight: 0, padding: spacing.md, gap: spacing.md },
  catalogCol: { flex: 1, minWidth: 0 },
  cartCol: { flex: 1, minWidth: 0 },
  fullCol: { flex: 1 },
  offlineTablet: { paddingHorizontal: spacing.md },
  sheet: { gap: spacing.md },
  walletInfo: { ...textStart, fontSize: 12, fontFamily: fonts.bold, fontWeight: '700' },
  errorText: { ...textStart, fontWeight: '700', fontSize: 13, fontFamily: fonts.bold },
  couponRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  couponApplied: { ...textStart, fontWeight: '700', fontFamily: fonts.bold },
  sheetMsg: { ...textStart, fontWeight: '600', fontSize: 13, fontFamily: fonts.medium },
  noticeText: {
    ...textStart,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    fontWeight: '700',
    fontSize: 12,
    fontFamily: fonts.bold,
  },
});

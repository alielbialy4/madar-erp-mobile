import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppListItem, AppSectionHeader } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { AppEmptyState, AppErrorState, AppLoadingState, useAppDialog, useToast } from '@/components/feedback';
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
import { POS_HOLD_CARTS_ENABLED, POS_HOLD_CARTS_HEADER_VISIBLE } from '@/constants/posFeatures';
import { rootRtl, textStart } from '@/constants/layout';
import { responsive } from '@/constants/responsive';
import { spacing } from '@/constants/spacing';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTu } from '@/i18n/useTu';
import { couponsAPI } from '@/api/coupons';
import { revalidateAppliedCoupon, validateCouponOffline } from '@/api/couponOffline';
import { giftCardsAPI } from '@/api/giftCards';
import { cashDrawerAPI } from '@/api/cashDrawer';
import { shiftsAPI } from '@/api/shifts';
import { posRegistersAPI, type MobilePosRegister } from '@/api/posRegisters';
import { walletAPI } from '@/api/wallet';
import { customersAPI } from '@/api/customers';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useNetworkStore } from '@/store/networkStore';
import { cartTotals, usePosStore } from '@/store/posStore';
import { cartLineKey } from '@/utils/cartLine';
import { isIntermediateNumericText, parseLocalizedNumber, sanitizeNumericText } from '@/utils/numericInput';
import type { ActiveShift, CartLineSelectedOption, Customer, Coupon, Product, PosCheckoutPaymentType, SalePayload, LayawayTerms } from '@/types/api';
import { computePosCheckoutTotals, posAllowsCoupon, posAllowsDiscount, type PosOrderType } from '@/utils/posTotals';
import {
  DEFAULT_DELIVERY_COLLECTION_METHOD,
  isDeliveryZoneRequirementMet,
  isPlatformManagedDelivery,
  resolveDeliveryCollectionPayment,
  resolvePosDeliveryFee,
  type DeliveryCollectionMethod,
} from '@/utils/posDeliveryFee';
import { findProductByScan, looksLikeBarcodeScan } from '@/utils/posBarcodeScan';
import {
  DINE_IN_REQUIRES_DIRECT_MESSAGE_AR,
  HOLD_CART_REQUIRES_DIRECT_MESSAGE_AR,
  salesChannelBlocksDirectOps,
} from '@/utils/holdCartChannelGuard';
import { money } from '@/utils/format';
import { createUuid } from '@/utils/uuid';
import { ModifierPickerSheet } from './ModifierPickerSheet';
import type { SplitLine } from './SplitPaymentSheet';
import { PosPaymentModal } from './PosPaymentModal';
import { VariantPickerSheet } from './VariantPickerSheet';
import { QuickCustomerSheet } from './QuickCustomerSheet';
import { CashMovementSheet } from './CashMovementSheet';
import { PosTablesModal } from './PosTablesModal';
import { resolveActiveTableOrderId, syncPosTableDraftBeforeCheckout } from '@/hooks/usePosTableDraftSync';
import { HoldCartsSheet } from './HoldCartsSheet';
import { PendingTakeawaysSheet } from './PendingTakeawaysSheet';
import { PosDiscountSheet } from './PosDiscountSheet';
import { PosCouponSheet } from './PosCouponSheet';
import { pendingTakeawayAPI } from '@/api/pendingTakeaway';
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
} from '@/services/storage/registerSessionContext';
import { resolvePosCashTarget } from '@/utils/paymentAccounts';
import { usePosDiningTable } from '@/hooks/usePosDiningTable';
import { diningAPI } from '@/api/dining';
import { buildTableOrderDraftPayload, cartContextFromSale, saleMetaFromServer } from '@/utils/posDining';
import {
  getTableOrderConflictSale,
  isTableOrderConflictError,
  normalizeApiError,
} from '@/utils/errors';
import { loadCachedActiveShift, saveCachedActiveShift } from '@/services/offline/catalogCache';
import { shouldUseOfflineShiftFallback } from './offlineShiftHydration';
import { getLocallyOccupiedTables, markTableLocallyOccupied } from '@/services/pos/locallyOccupiedTables';
import { subscribeDomainInvalidation } from '@/services/cache/domainInvalidation';
import { extractData } from '@/utils/data';
import { mergeFetchedCustomerBalances, resolveInitialCustomerBalances, unwrapBalancePayload } from '@/utils/posCustomerBalance';
import { isKitchenPrintEnabled, printKitchenFromCart } from '@/services/pos/posKitchenPrint';
import { printTablePreInvoiceFromCart } from '@/services/pos/posTablePreInvoicePrint';
import { runDineInServerKitchenDispatch } from '@/services/pos/dineInKitchenDispatch';
import { openCashDrawer } from '@/services/printing/openCashDrawer';
import {
  completeIdempotencyAttempt,
  idempotencyKeyForAttempt,
  resolveIdempotencyAttemptAfterError,
} from '@/utils/idempotencyAttempt';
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
  const user = useAuthStore((s) => s.user);
  const tenantSlug = useAuthStore((s) => s.tenantSlug);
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
  const salesChannelId = usePosStore((state) => state.salesChannelId);
  const salesChannels = usePosStore((state) => state.salesChannels);
  const deliveryZones = usePosStore((state) => state.deliveryZones);
  const financialAccounts = usePosStore((state) => state.financialAccounts);
  const catalogSettings = usePosStore((state) => state.catalogSettings);
  const loadCatalog = usePosStore((state) => state.loadCatalog);
  const addProduct = usePosStore((state) => state.addProduct);
  const updateQuantity = usePosStore((state) => state.updateQuantity);
  const updateLineNotes = usePosStore((state) => state.updateLineNotes);
  const markKitchenPrintedLines = usePosStore((state) => state.markKitchenPrintedLines);
  const removeLine = usePosStore((state) => state.removeLine);
  const clearCart = usePosStore((state) => state.clearCart);
  const setCustomer = usePosStore((state) => state.setCustomer);
  const submitSale = usePosStore((state) => state.submitSale);
  const setWalletBalance = usePosStore((state) => state.setWalletBalance);
  const setPointsBalance = usePosStore((state) => state.setPointsBalance);
  const setAppliedCoupon = usePosStore((state) => state.setAppliedCoupon);
  const restoreCartFromHold = usePosStore((state) => state.restoreCartFromHold);

  const isOnline = useNetworkStore((s) => s.isOnline);
  const isFocused = useIsFocused();

  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [showCategoryCards, setShowCategoryCards] = useState(true);
  const [mobileTab, setMobileTab] = useState<'catalog' | 'cart'>('catalog');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [discountSheetOpen, setDiscountSheetOpen] = useState(false);
  const [couponSheetOpen, setCouponSheetOpen] = useState(false);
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
  /** Editable delivery fee (web cashier manual-fee). Null = use selected zone fee. */
  const [deliveryFeeManual, setDeliveryFeeManual] = useState<number | null>(null);
  const [deliveryCollectionMethod, setDeliveryCollectionMethod] =
    useState<DeliveryCollectionMethod>(DEFAULT_DELIVERY_COLLECTION_METHOD);
  const [checkoutMessage, setCheckoutMessage] = useState<string | null>(null);
  const setPosNotice = useCallback(
    (message: string | null) => {
      if (!message) return;
      const tone =
        /تعذر|فشل|خطأ|غير كافية|لا يمكن|مغلقة|يجب فتح|اختر فرعاً|اختر طاولة|السلة فارغة|تحتاج|غير مفعلة|لم يُعثر/.test(
          message,
        )
          ? 'error'
          : /محلياً|معلق|مؤقت/.test(message)
            ? 'warning'
            : /تم |بنجاح|استعادة|تحصيل/.test(message)
              ? 'success'
              : 'info';
      toast.show(message, tone);
    },
    [toast],
  );
  const [submitting, setSubmitting] = useState(false);
  const checkoutLockRef = useRef(false);
  const checkoutClientUuidRef = useRef<string | null>(null);
  const [shift, setShift] = useState<ActiveShift | null>(null);
  const [shiftError, setShiftError] = useState<string | null>(null);
  const [shiftLoading, setShiftLoading] = useState(true);
  const [modifierProduct, setModifierProduct] = useState<Product | null>(null);
  const [modifierVariant, setModifierVariant] = useState<ProductVariantSelection | null>(null);
  const [modifierOpen, setModifierOpen] = useState(false);
  const [variantProduct, setVariantProduct] = useState<Product | null>(null);
  const [variantOpen, setVariantOpen] = useState(false);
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
  const [pendingTakeawaysOpen, setPendingTakeawaysOpen] = useState(false);
  const [activePendingTakeawaySaleId, setActivePendingTakeawaySaleId] = useState<number | null>(null);
  const [activePendingTakeawayCartRevision, setActivePendingTakeawayCartRevision] = useState<number | null>(null);
  const [locallyOccupiedIds, setLocallyOccupiedIds] = useState<string[]>([]);
  const tableDraftSyncGenerationRef = useRef(0);
  const selectedTableIdRef = useRef<string | null>(null);
  const lastDraftErrorRef = useRef<string | null>(null);
  const lastSyncedDraftSigRef = useRef<string | null>(null);
  const diningStaleRef = useRef(false);
  const catalogStaleRef = useRef(false);
  const dineInKitchenOpRef = useRef<string | null>(null);
  const dineInKitchenReprintOpRef = useRef<string | null>(null);
  const pendingTakeawayKitchenReprintOpRef = useRef<string | null>(null);
  const [splitLines, setSplitLines] = useState<SplitLine[]>([]);
  const [paymentAccountId, setPaymentAccountId] = useState('');

  const debouncedQuery = useDebouncedValue(query);
  const totals = useMemo(() => cartTotals(cart), [cart]);

  useEffect(() => {
    void getLocallyOccupiedTables().then(setLocallyOccupiedIds).catch(() => {});
  }, []);

  useEffect(() => {
    if (!tablesOpen) return;
    void getLocallyOccupiedTables().then(setLocallyOccupiedIds).catch(() => {});
  }, [tablesOpen]);

  const clearCartContext = useCallback(() => {
    clearCart();
    setManualDiscount('');
    setManualDiscountPercent('');
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponMessage(null);
    setActivePendingTakeawaySaleId(null);
    setActivePendingTakeawayCartRevision(null);
    setNeedsDelivery(false);
    setDeliveryZoneId('');
    setDeliveryAddress('');
    setDeliveryPhone('');
    setDeliveryFeeManual(null);
    setDeliveryCollectionMethod(DEFAULT_DELIVERY_COLLECTION_METHOD);
  }, [clearCart, setAppliedCoupon]);

  const restoreCartContext = useCallback(
    (snapshot: {
      lines: typeof cart;
      cartDiscount: number;
      customer: Customer | null;
      appliedCoupon: { coupon: Coupon; discount: number } | null;
      salesChannelId?: string | null;
      externalOrderReference?: string | null;
    }) => {
      restoreCartFromHold(snapshot.lines, snapshot.customer, snapshot.cartDiscount, snapshot.appliedCoupon, {
        salesChannelId: snapshot.salesChannelId ?? null,
        externalOrderReference: snapshot.externalOrderReference ?? '',
      });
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
  const zoneDeliveryFee = useMemo(() => {
    if (selectedTable || !needsDelivery || !deliveryZoneId) return 0;
    const zone = deliveryZones.find((z) => String(z.id) === deliveryZoneId);
    return zone ? Number(zone.delivery_fee ?? 0) || 0 : 0;
  }, [selectedTable, needsDelivery, deliveryZoneId, deliveryZones]);
  const selectedSalesChannel = useMemo(
    () => (salesChannelId ? salesChannels.find((ch) => ch.id === salesChannelId) ?? null : null),
    [salesChannelId, salesChannels],
  );
  const platformManagedDelivery = isPlatformManagedDelivery({
    orderTypeIsDelivery: !selectedTable && needsDelivery,
    salesChannel: selectedSalesChannel,
  });
  const deliveryFee = platformManagedDelivery
    ? 0
    : resolvePosDeliveryFee({
        orderTypeIsDelivery: !selectedTable && needsDelivery,
        zoneFee: zoneDeliveryFee,
        manualFee: deliveryFeeManual,
      });
  // PERF-009: Compute base checkout totals once per cart change; reuse directly when
  // no manual/loyalty discount is active instead of calling computePosCheckoutTotals twice.
  const baseCheckoutTotals = useMemo(
    () =>
      computePosCheckoutTotals({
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
        salesChannelId,
      }),
    [
      cart,
      products,
      promotions,
      catalogSettings,
      activeBranch?.id,
      appliedCoupon,
      orderType,
      deliveryFee,
      salesChannelId,
    ],
  );

  const maxManualDiscountable = useMemo(() => {
    if (!allowManualDiscount) return 0;
    return Math.max(0, baseCheckoutTotals.gross - baseCheckoutTotals.promotionDiscount - baseCheckoutTotals.couponDiscount);
  }, [allowManualDiscount, baseCheckoutTotals]);

  const maxManualDiscountPercent = useMemo(() => {
    const raw = (catalogSettings as Record<string, unknown> | null)?.max_pos_manual_discount_percent;
    if (raw == null || String(raw).trim() === '') return 100;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 100;
  }, [catalogSettings]);

  const effectiveMaxDiscountAmount = useMemo(
    () => Math.round(((maxManualDiscountable * maxManualDiscountPercent) / 100) * 100) / 100,
    [maxManualDiscountable, maxManualDiscountPercent],
  );

  const handleManualDiscountPercentChange = useCallback(
    (val: string) => {
      const cleaned = sanitizeNumericText(val, { allowDecimal: true, maxDecimals: 2 });
      if (!cleaned) {
        setManualDiscountPercent('');
        setManualDiscount('');
        return;
      }
      if (isIntermediateNumericText(cleaned)) {
        setManualDiscountPercent(cleaned);
        return;
      }
      const num = parseLocalizedNumber(cleaned);
      if (num === null || num < 0) {
        setManualDiscountPercent('');
        setManualDiscount('');
        return;
      }
      if (num > maxManualDiscountPercent) {
        toast.error(`الحد الأقصى للخصم اليدوي في هذا الفرع هو ${maxManualDiscountPercent}%`);
      }
      const clampedPct = Math.min(num, maxManualDiscountPercent);
      setManualDiscountPercent(clampedPct === 0 ? cleaned : clampedPct === num ? cleaned : String(clampedPct));
      const amount =
        Math.min(Math.round(((maxManualDiscountable * clampedPct) / 100) * 100) / 100, effectiveMaxDiscountAmount);
      setManualDiscount(amount > 0 ? String(amount) : '');
    },
    [effectiveMaxDiscountAmount, maxManualDiscountPercent, maxManualDiscountable, toast],
  );

  const handleManualDiscountAmountChange = useCallback(
    (val: string) => {
      const cleaned = sanitizeNumericText(val, { allowDecimal: true, maxDecimals: 2 });
      if (!cleaned) {
        setManualDiscount('');
        setManualDiscountPercent('');
        return;
      }
      if (isIntermediateNumericText(cleaned)) {
        setManualDiscount(cleaned);
        return;
      }
      const num = parseLocalizedNumber(cleaned);
      if (num === null || num < 0) {
        setManualDiscount('');
        setManualDiscountPercent('');
        return;
      }
      if (num > effectiveMaxDiscountAmount + 0.001) {
        toast.error(`الحد الأقصى للخصم اليدوي في هذا الفرع هو ${maxManualDiscountPercent}%`);
      }
      const clamped = Math.min(num, effectiveMaxDiscountAmount);
      setManualDiscount(clamped === 0 ? cleaned : clamped === num ? cleaned : String(clamped));
      const pct =
        maxManualDiscountable > 0 ? Math.round((clamped / maxManualDiscountable) * 10000) / 100 : 0;
      setManualDiscountPercent(pct > 0 ? String(pct) : '');
    },
    [effectiveMaxDiscountAmount, maxManualDiscountPercent, maxManualDiscountable, toast],
  );

  const manualDiscountAmount = useMemo(() => {
    const value = Number(manualDiscount) || 0;
    if (!allowManualDiscount) return 0;
    return Math.min(Math.max(value, 0), effectiveMaxDiscountAmount);
  }, [allowManualDiscount, effectiveMaxDiscountAmount, manualDiscount]);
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

  const checkoutTotals = useMemo(() => {
    if (manualDiscountAmount === 0 && loyaltyDiscount === 0) {
      return baseCheckoutTotals;
    }
    return computePosCheckoutTotals({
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
      salesChannelId,
    });
  }, [
    baseCheckoutTotals,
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
    salesChannelId,
  ]);

  const effectiveTotal = checkoutTotals.total;

  useEffect(() => {
    selectedTableIdRef.current = selectedTable?.id ?? null;
    lastSyncedDraftSigRef.current = null;
  }, [selectedTable?.id]);

  useEffect(() => {
    return subscribeDomainInvalidation(['dining'], () => {
      diningStaleRef.current = true;
    });
  }, []);

  useEffect(() => {
    return subscribeDomainInvalidation(['delivery', 'products', 'customers', 'branches'], () => {
      catalogStaleRef.current = true;
    });
  }, []);

  const cancelPendingTableDraftSync = useCallback(() => {
    tableDraftSyncGenerationRef.current += 1;
  }, []);

  useEffect(() => {
    if (!isFocused || !catalogStaleRef.current || !isOnline) return;
    catalogStaleRef.current = false;
    void loadCatalog({ silent: true });
  }, [isFocused, isOnline, loadCatalog]);

  useEffect(() => {
    if (!isFocused || !diningStaleRef.current) return;
    diningStaleRef.current = false;
    const tableId = selectedTableIdRef.current;
    if (!tableId || !isOnline) return;
    cancelPendingTableDraftSync();
    void diningAPI
      .getActiveOrder(tableId)
      .then(async (response) => {
        if (tableId !== selectedTableIdRef.current) return;
        const sale = extractData<Record<string, unknown>>(response);
        if (!sale?.id) {
          lastSyncedDraftSigRef.current = null;
          await releaseLocalTable(tableId);
          await setDiningTable(null, { forceRelease: true, skipServerRelease: true });
          clearCartContext();
          return;
        }
        const meta = saleMetaFromServer({
          ...sale,
          table_draft_generation:
            (response as unknown as Record<string, unknown>).table_draft_generation ??
            sale.table_draft_generation,
        });
        lastSyncedDraftSigRef.current = null;
        restoreCartContext(cartContextFromSale(sale));
        updateTableMeta({
          activeOrderId: sale.id as number | string | null,
          ...meta,
        });
      })
      .catch(() => {
        /* ignore focus revalidation network failure */
      });
  }, [
    isFocused,
    isOnline,
    cancelPendingTableDraftSync,
    releaseLocalTable,
    setDiningTable,
    clearCartContext,
    restoreCartContext,
    updateTableMeta,
  ]);

  useEffect(() => {
    if (!isFocused || diningStaleRef.current || !selectedTable?.id || !isOnline || cart.length === 0) return;
    const tableId = selectedTable.id;
    const tableSnapshot = selectedTable;
    const syncGen = tableDraftSyncGenerationRef.current;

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
    const draftSig = JSON.stringify({
      tableId,
      items: payload.items,
      discount: payload.discount,
      couponId: payload.coupon_id,
      customerId: payload.customer_id,
      notes: payload.notes,
      total: payload.total,
    });
    if (draftSig === lastSyncedDraftSigRef.current) return;

    const timer = setTimeout(() => {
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
          lastSyncedDraftSigRef.current = draftSig;
          void markTableLocallyOccupied(tableId).then(setLocallyOccupiedIds);
          const data = response.data as Record<string, unknown> | undefined;
          const responseRoot = response as unknown as Record<string, unknown>;
          if (data) {
            updateTableMeta({
              activeOrderId: data.id as number | string | null,
              ...saleMetaFromServer({
                ...data,
                table_draft_generation:
                  responseRoot.table_draft_generation ?? data.table_draft_generation,
              }),
            });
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
            if (sale) {
              restoreCartContext(cartContextFromSale(sale));
              updateTableMeta({
                activeOrderId: sale.id as number | string | null,
                ...saleMetaFromServer(sale),
              });
            }
            const msg =
              (err as { response?: { data?: { message?: string } } }).response?.data?.message ||
              tx('تم تعديل الطلب من جهاز آخر. تمت مزامنة السلة من السيرفر.');
            lastSyncedDraftSigRef.current = null;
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
    isFocused,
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
  }, [selectedTable, cart.length, setDiningTable, dialog]);

  const handleSelectDineIn = useCallback(() => {
    if (salesChannelBlocksDirectOps(salesChannelId)) {
      setPosNotice(DINE_IN_REQUIRES_DIRECT_MESSAGE_AR);
      return;
    }
    setTablesOpen(true);
  }, [salesChannelId]);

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
    [setDiningTable],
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
    [cancelPendingTableDraftSync, mergeDiningTable, setDiningTable],
  );

  const cartItemCount = useMemo(() => cart.reduce((sum, line) => sum + line.quantity, 0), [cart]);
  const prevCartCount = useRef(0);
  const [catalogRefreshing, setCatalogRefreshing] = useState(false);
  const [cartPulse, setCartPulse] = useState(false);

  useEffect(() => {
    void loadCatalog();
  }, [activeBranch?.id, loadCatalog]);

  useEffect(() => {
    if (!checkoutOpen && cart.length === 0 && !selectedTable && (needsDelivery || deliveryFeeManual != null || deliveryZoneId)) {
      setNeedsDelivery(false);
      setDeliveryZoneId('');
      setDeliveryAddress('');
      setDeliveryPhone('');
      setDeliveryFeeManual(null);
      setDeliveryCollectionMethod(DEFAULT_DELIVERY_COLLECTION_METHOD);
    }
  }, [checkoutOpen, cart.length, selectedTable, needsDelivery, deliveryFeeManual, deliveryZoneId]);

  const refreshShift = useCallback(async () => {
    if (!activeBranch?.id) {
      setShift(null);
      setShiftLoading(false);
      return;
    }
    setShiftLoading(true);
    const branchId = activeBranch.id;
    if (!useNetworkStore.getState().isOnline) {
      const cached = await loadCachedActiveShift(branchId, tenantSlug);
      setShift(cached);
      setShiftError(cached ? null : 'تعذر التحقق من الوردية دون اتصال.');
      setShiftLoading(false);
      return;
    }
    try {
      const response = await shiftsAPI.current(branchId);
      const nextShift = (response.data as ActiveShift | null) ?? null;
      await saveCachedActiveShift(branchId, nextShift, tenantSlug);
      setShift(nextShift);
      setShiftError(null);
    } catch (err) {
      const norm = normalizeApiError(err);
      if (shouldUseOfflineShiftFallback(useNetworkStore.getState().isOnline, norm.status)) {
        const cached = await loadCachedActiveShift(branchId, tenantSlug);
        setShift(cached);
        setShiftError(cached ? null : norm.message);
      } else {
        await saveCachedActiveShift(branchId, null, tenantSlug);
        setShift(null);
        setShiftError(norm.message);
      }
    } finally {
      setShiftLoading(false);
    }
  }, [activeBranch?.id, tenantSlug]);

  useEffect(() => {
    let mounted = true;
    void refreshShift().finally(() => {
      if (!mounted) return;
    });
    return () => {
      mounted = false;
    };
  }, [refreshShift]);

  const selectedCustomerRef = useRef<Customer | null>(selectedCustomer);
  selectedCustomerRef.current = selectedCustomer;

  const refreshSelectedCustomerBalances = useCallback(async () => {
    const customer = selectedCustomerRef.current;
    if (!customer?.id) {
      setWalletBalance(null);
      setPointsBalance(null);
      return;
    }
    const initial = resolveInitialCustomerBalances(customer);
    if (!isOnline) {
      setWalletBalance(initial.walletBalance);
      setPointsBalance(initial.pointsBalance);
      return;
    }
    try {
      const walletRes = await walletAPI.getBalance(customer.id);
      if (selectedCustomerRef.current?.id !== customer.id) return;
      const walletPayload = unwrapBalancePayload(walletRes);
      let customerRes: unknown = null;
      if (walletPayload?.points_balance == null) {
        try {
          customerRes = await customersAPI.getById(customer.id);
        } catch {
          customerRes = null;
        }
      }
      if (selectedCustomerRef.current?.id !== customer.id) return;
      const merged = mergeFetchedCustomerBalances({
        walletResponse: walletRes,
        customerResponse: customerRes,
        fallbackCustomer: customer,
        previousWalletBalance: initial.walletBalance,
        previousPointsBalance: initial.pointsBalance,
      });
      setWalletBalance(merged.walletBalance);
      setPointsBalance(merged.pointsBalance);
    } catch {
      if (selectedCustomerRef.current?.id !== customer.id) return;
      setWalletBalance(initial.walletBalance);
      setPointsBalance(initial.pointsBalance);
    }
  }, [isOnline, setPointsBalance, setWalletBalance]);

  useEffect(() => {
    void refreshSelectedCustomerBalances();
  }, [selectedCustomer?.id, checkoutOpen, refreshSelectedCustomerBalances]);

  useEffect(() => {
    return subscribeDomainInvalidation(['customers'], () => {
      if (selectedCustomerRef.current?.id) {
        void refreshSelectedCustomerBalances();
      }
    });
  }, [refreshSelectedCustomerBalances]);

  // DEF-CACHE-001: Refresh POS catalog silently on focus re-entry and foreground resume
  // (throttled to 15s) so Web ERP price/menu updates propagate cleanly without stale prices.
  const lastCatalogCheckRef = useRef<number>(0);
  useEffect(() => {
    if (!isFocused || !isOnline || !activeBranch?.id) return;
    const now = Date.now();
    if (lastCatalogCheckRef.current > 0 && now - lastCatalogCheckRef.current >= 15_000) {
      lastCatalogCheckRef.current = now;
      void loadCatalog({ silent: true });
    } else if (lastCatalogCheckRef.current === 0) {
      lastCatalogCheckRef.current = now;
    }
  }, [isFocused, isOnline, activeBranch?.id, loadCatalog]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' || !isFocused || !activeBranch?.id) return;
      if (!useNetworkStore.getState().isOnline) return;
      const now = Date.now();
      if (now - lastCatalogCheckRef.current >= 15_000) {
        lastCatalogCheckRef.current = now;
        void loadCatalog({ silent: true });
      }
    });
    return () => sub.remove();
  }, [isFocused, activeBranch?.id, loadCatalog]);

  useEffect(() => {
    // PERF-002: Skip unused cartPulse state updates + 400ms timer on tablet layout.
    if (isTablet) {
      prevCartCount.current = cartItemCount;
      return;
    }
    if (cartItemCount > prevCartCount.current) {
      setCartPulse(true);
      const t = setTimeout(() => setCartPulse(false), 400);
      setMobileTab('cart');
      prevCartCount.current = cartItemCount;
      return () => clearTimeout(t);
    }
    prevCartCount.current = cartItemCount;
  }, [cartItemCount, isTablet]);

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
      const haystack = `${product.name} ${product.barcode ?? ''} ${(product.barcodes ?? []).join(' ')}`.toLowerCase();
      return matchesCategory && (!q || haystack.includes(q));
    });
  }, [categoryId, debouncedQuery, products, showCategoryCards]);

  const categoryItems = useMemo(
    () => categories.map((cat) => ({ id: String(cat.id), name: cat.name, image: cat.image ?? null })),
    [categories],
  );

  const lastSyncedLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString('ar-EG-u-nu-latn')
    : null;

  const shiftLabel = shift ? tx('وردية نشطة') : tx('لا توجد وردية');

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
    void (async () => {
      const reg = await getSelectedPosRegisterId();
      const sess = await getActiveRegisterSessionId();
      setRegisterLabel(reg ? reg.slice(0, 8) : null);
      setSessionLabel(sess);
      setRegisterSessionReady(Boolean(reg && sess));
      if (reg && activeBranch?.id) {
        void posRegistersAPI.list(activeBranch.id).then((list: MobilePosRegister[]) => {
          const found = list.find((r: MobilePosRegister) => r.uuid === reg);
          if (found) setRegisterLabel(found.code ? `${found.code}` : found.name);
        }).catch(() => {});
      }
      setSessionDrawerAccountId(await getCachedSessionDrawerFaId({
        branchId: activeBranch?.id ?? null,
        registerId: reg,
        sessionId: sess,
      }));
    })();
  }, [registerMode, shift?.id, activeBranch?.id]);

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
        setVariantProduct(product);
        setVariantOpen(true);
        return;
      }
      if (productHasOptions(product)) {
        setModifierProduct(product);
        setModifierVariant(null);
        setModifierOpen(true);
        return;
      }
      addProduct(product);
    },
    [addProduct],
  );

  const handleBarcodeScan = useCallback(
    (code: string, source: 'wedge' | 'camera' = 'wedge') => {
      const trimmed = code.trim();
      if (!trimmed) return false;
      const exact = findProductByScan(products, trimmed);
      if (exact) {
        handleProductPress(exact);
        return true;
      }
      if (source === 'wedge' && !looksLikeBarcodeScan(trimmed)) return false;
      setPosNotice(tx('لم يُعثر على منتج بهذا الباركود في الكاتالوج المحلي.'));
      return false;
    },
    [products, handleProductPress, tx],
  );

  const handleVariantSelect = (variant: ProductVariantSelection) => {
    if (!variantProduct) return;
    const product = variantProduct;
    setVariantOpen(false);
    setVariantProduct(null);
    if (productHasOptions(product)) {
      setModifierProduct(product);
      setModifierVariant(variant);
      setModifierOpen(true);
      return;
    }
    addProduct(product, undefined, variant);
  };

  const handleModifierClose = useCallback(() => {
    setModifierOpen(false);
    setModifierProduct(null);
    setModifierVariant(null);
  }, []);

  const handleModifierConfirm = useCallback(
    (options: CartLineSelectedOption[]) => {
      if (modifierProduct) addProduct(modifierProduct, options, modifierVariant);
      setModifierOpen(false);
      setModifierProduct(null);
      setModifierVariant(null);
    },
    [addProduct, modifierProduct, modifierVariant],
  );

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
  }, [totals.total, manualDiscountAmount, checkoutTotals.gross, checkoutTotals.promotionDiscount, isOnline, selectedCustomer?.id, activeBranch?.id, coupons, appliedCoupon, setAppliedCoupon]);

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponMessage(null);
  };

  const driverCodDelivery =
    needsDelivery && !selectedTable && !platformManagedDelivery && deliveryCollectionMethod === 'driver';

  const salePaymentType = useMemo((): SalePayload['payment_type'] => {
    if (driverCodDelivery) return 'credit';
    if (paymentType === 'gift_card') {
      const remainder = appliedGiftCard ? Math.max(0, effectiveTotal - appliedGiftCard.amount) : effectiveTotal;
      return remainder > 0.01 ? 'cash' : 'cash';
    }
    if (paymentType === 'split') return 'split';
    if (paymentType === 'layaway') return 'layaway';
    return paymentType as SalePayload['payment_type'];
  }, [driverCodDelivery, paymentType, appliedGiftCard, effectiveTotal]);

  const buildLayawayTerms = useCallback((): LayawayTerms | null => {
    if (paymentType !== 'layaway') return null;
    const termMonths = parseInt(layawayTermMonths, 10);
    if (!Number.isFinite(termMonths) || termMonths < 1) return null;
    if (!layawayFirstDueDate.trim()) return null;
    return {
      base_total: checkoutTotals.totalBeforeLoyalty,
      markup_percent: parseFloat(layawayMarkupPercent) || 0,
      term_months: termMonths,
      down_payment_amount: Number(paid) || 0,
      first_due_date: layawayFirstDueDate.trim(),
    };
  }, [paymentType, layawayTermMonths, layawayMarkupPercent, layawayFirstDueDate, paid, checkoutTotals.totalBeforeLoyalty]);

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
      const data = res.data as { id?: number; current_balance?: number | string; balance?: number | string; code?: string; status?: string; can_redeem?: boolean } | null;
      if (res.status !== 'success' || !data?.id) {
        setGiftCardMessage(res.message || tx('بطاقة الهدايا غير صالحة'));
        return;
      }
      const balance = Number(data.current_balance ?? data.balance ?? 0);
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
      settleOrderId = selectedTable.activeOrderId ?? settleOrderId;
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
      if (!selectedCustomer) {
        setCheckoutMessage(tx('يجب اختيار عميل قبل التوصيل.'));
        return;
      }
      if (!deliveryAddress.trim()) {
        setCheckoutMessage(tx('أدخل عنوان التوصيل.'));
        return;
      }
      const deliveryPhoneReady =
        deliveryPhone.trim() || (selectedCustomer.phone ? String(selectedCustomer.phone).trim() : '');
      if (!deliveryPhoneReady) {
        setCheckoutMessage(tx('أدخل هاتف التوصيل.'));
        return;
      }
      if (
        !isDeliveryZoneRequirementMet({
          zoneId: deliveryZoneId,
          zonesConfigured: deliveryZones.length > 0 ? true : false,
        })
      ) {
        setCheckoutMessage(tx('اختر منطقة التوصيل.'));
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
    const giftAmount = paymentType === 'gift_card' && appliedGiftCard ? appliedGiftCard.amount : 0;
    const cashDue = Math.max(0, effectiveTotal - giftAmount);
    const rawPaidAmount =
      paymentType === 'layaway'
        ? Number(paid) || 0
        : paymentType === 'gift_card'
        ? cashDue > 0.01
          ? Number(paid || cashDue)
          : 0
        : Number(paid || effectiveTotal);
    const { paid: paidAmount } = resolveDeliveryCollectionPayment(
      salePaymentType,
      rawPaidAmount,
      driverCodDelivery,
    );

    if (activePendingTakeawaySaleId) {
      if (!isOnline) {
        setSubmitting(false);
        setCheckoutMessage(tx('تسوية التيك أواي المعلق تحتاج اتصالاً بالشبكة.'));
        return;
      }
      if (paymentType === 'layaway' || paymentType === 'gift_card' || driverCodDelivery) {
        setSubmitting(false);
        setCheckoutMessage(
          driverCodDelivery
            ? tx('تسوية التيك أواي المعلق لا تدعم تحصيل المندوب.')
            : tx('تسوية التيك أواي المعلق لا تدعم التقسيط أو بطاقة الهدايا حالياً.'),
        );
        return;
      }
      try {
        const settleOpId = checkoutClientUuidRef.current ?? (checkoutClientUuidRef.current = createUuid());
        const paymentLines =
          salePaymentType === 'split'
            ? splitLines.map((line) => ({
                financial_account_id: line.financial_account_id,
                amount: Number(line.amount) || 0,
                payment_method: line.payment_method,
                vault_id: line.vault_id ?? null,
              }))
            : paymentAccountId && paidAmount > 0 && salePaymentType !== 'credit' && salePaymentType !== 'wallet'
              ? [
                  {
                    financial_account_id: paymentAccountId,
                    amount: paidAmount,
                    payment_method: salePaymentType,
                  },
                ]
              : undefined;
        await pendingTakeawayAPI.settle(activePendingTakeawaySaleId, {
          client_op_id: settleOpId,
          expected_cart_revision: activePendingTakeawayCartRevision,
          payment_type: salePaymentType,
          paid: paidAmount,
          ...(salePaymentType === 'cash' ? { cash_tendered: paidAmount } : {}),
          payment_lines: paymentLines,
          notes: notes || undefined,
        });
        setCheckoutMessage(tx('تم تحصيل طلب التيك أواي المعلق.'));
        setPosNotice(tx('تم تحصيل طلب التيك أواي المعلق.'));
        checkoutClientUuidRef.current = null;
        setActivePendingTakeawayCartRevision(null);
        setCheckoutOpen(false);
        setPaid('');
        setNotes('');
        setCouponCode('');
        setManualDiscount('');
        setManualDiscountPercent('');
        setAppliedCoupon(null);
        setCouponMessage(null);
        setNeedsDelivery(false);
        setSplitLines([]);
        setLoyaltyPointsInput('');
        setAppliedGiftCard(null);
        clearCartContext();
        setActivePendingTakeawaySaleId(null);
        void loadCatalog({ silent: true });
      } catch (err) {
        const msg = normalizeApiError(err).message;
        setCheckoutMessage(msg);
        toast.error(msg);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const result = await submitSale(
      salePaymentType,
      paidAmount,
      notes,
      salePaymentType === 'split' ? splitLines : undefined,
      appliedCoupon ? { coupon_id: appliedCoupon.coupon.id, coupon_discount: appliedCoupon.discount } : undefined,
      manualDiscountAmount,
      {
        loyaltyPointsRedeemed: loyaltyPointsNum > 0 ? loyaltyPointsNum : undefined,
        clientUuid: checkoutClientUuidRef.current ?? (checkoutClientUuidRef.current = createUuid()),
        loyaltyDiscount: loyaltyDiscount > 0 ? loyaltyDiscount : undefined,
        giftCard:
          paymentType === 'gift_card' && appliedGiftCard
            ? { id: appliedGiftCard.id, code: appliedGiftCard.code, amount: appliedGiftCard.amount }
            : undefined,
        layawayTerms: buildLayawayTerms(),
        orderType,
        paymentAccountId: salePaymentType === 'split' ? null : paymentAccountId,
        deliveryFee: needsDelivery && !platformManagedDelivery ? deliveryFee : 0,
        deliveryAddress:
          needsDelivery && !platformManagedDelivery ? deliveryAddress.trim() : undefined,
        deliveryPhone:
          needsDelivery && !platformManagedDelivery ? deliveryPhone.trim() : undefined,
        deliveryZoneId:
          needsDelivery && !platformManagedDelivery ? deliveryZoneId || null : null,
        deliveryCollectionMethod:
          needsDelivery && !platformManagedDelivery ? deliveryCollectionMethod : null,
        diningTableId: selectedTable?.id ?? null,
        tableName: selectedTable?.name ?? null,
        shiftId: shift?.id ?? null,
        shiftVaultId: shift?.vault_id ?? null,
        cashTarget: paymentCashTarget,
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
      setCheckoutMessage(null);
      setPosNotice(result.message);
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
      if (selectedTable?.id) {
        await releaseLocalTable(selectedTable.id);
        await setDiningTable(null, { forceRelease: true, skipServerRelease: Boolean(result.ok) });
      }
      setDeliveryZoneId('');
      setDeliveryAddress('');
      setDeliveryPhone('');
      setDeliveryFeeManual(null);
      setDeliveryCollectionMethod(DEFAULT_DELIVERY_COLLECTION_METHOD);
      setSplitLines([]);
      setLoyaltyPointsInput('');
      setGiftCardCode('');
      setAppliedGiftCard(null);
      setGiftCardMessage(null);
      setPaymentAccountId('');
      setPaymentType('cash');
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
    setPaymentType((current) =>
      current === 'layaway' || current === 'split' || current === 'wallet' ? 'cash' : current,
    );
    setPaid(paymentType === 'credit' || paymentType === 'layaway' ? '0' : String(effectiveTotal));
    checkoutClientUuidRef.current = createUuid();
    setCheckoutMessage(null);
    setCheckoutOpen(true);
  }, [effectiveTotal, paymentType, registerMode, registerSessionReady, shift]);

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
  const openTables = useCallback(() => {
    if (salesChannelBlocksDirectOps(salesChannelId)) {
      setPosNotice(DINE_IN_REQUIRES_DIRECT_MESSAGE_AR);
      return;
    }
    setTablesOpen(true);
  }, [salesChannelId]);
  const openHoldList = useCallback(() => {
    if (salesChannelBlocksDirectOps(salesChannelId)) {
      setPosNotice(HOLD_CART_REQUIRES_DIRECT_MESSAGE_AR);
      return;
    }
    setHoldCartsMode('list');
    setHoldCartsOpen(true);
  }, [salesChannelId]);
  const openHoldSave = useCallback(() => {
    if (salesChannelBlocksDirectOps(salesChannelId)) {
      setPosNotice(HOLD_CART_REQUIRES_DIRECT_MESSAGE_AR);
      return;
    }
    setHoldCartsMode('save');
    setHoldCartsOpen(true);
  }, [salesChannelId]);
  const openPendingTakeaways = useCallback(() => {
    setPendingTakeawaysOpen(true);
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
      try {
        await cashDrawerAPI.logOpen();
        setPosNotice(tx('تم فتح الدرج.'));
      } catch (logErr) {
        // Physical open may succeed while audit log fails — surface honestly.
        setPosNotice(tx('تم فتح الدرج محلياً، لكن تسجيل الفتح على الخادم فشل.'));
        toast.error(normalizeApiError(logErr).message);
      }
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setDrawerBusy(false);
    }
  }, [activeBranch?.id, catalogSettings, drawerBusy, toast, tx]);

  const shiftToolbarProps = useMemo(
    () => ({
      ...(showShiftSummaryAction ? { onShiftSummary: () => setShiftSummaryOpen(true) } : {}),
      ...(showOpenDrawerAction ? { onOpenDrawer: () => void handleOpenDrawer() } : {}),
      ...(showCloseShiftAction ? { onCloseShift: () => setCloseShiftOpen(true) } : {}),
      openDrawerBusy: drawerBusy,
    }),
    [showShiftSummaryAction, showOpenDrawerAction, showCloseShiftAction, handleOpenDrawer, drawerBusy],
  );

  const exitConfirmOpenRef = useRef(false);

  const handleExitPos = useCallback(() => {
    if (exitConfirmOpenRef.current) return;
    exitConfirmOpenRef.current = true;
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
      })
      .finally(() => {
        exitConfirmOpenRef.current = false;
      });
  }, [cart.length, navigation, dialog, tx]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !isFocused) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isTablet && mobileTab === 'cart') {
        setMobileTab('catalog');
        return true;
      }
      handleExitPos();
      return true;
    });
    return () => sub.remove();
  }, [isFocused, isTablet, mobileTab, handleExitPos]);

  const showCatalog = isTablet || mobileTab === 'catalog';
  const showCart = isTablet || mobileTab === 'cart';
  const kitchenPrintEnabled = useMemo(() => isKitchenPrintEnabled(catalogSettings), [catalogSettings]);
  const splitPaid = useMemo(() => splitLines.reduce((sum, line) => sum + (parseFloat(line.amount) || 0), 0), [splitLines]);
  const splitRemaining = Math.max(0, effectiveTotal - splitPaid);

  const handlePrintKitchen = useCallback(async () => {
    if (!activeBranch?.id) {
      setPosNotice(tx('اختر فرعاً أولاً.'));
      return;
    }
    try {
      // Dine-in: prefer server kitchen dispatch so printed quantities / jobs stay authoritative.
      if (selectedTable?.id && orderType === 'dine_in' && isOnline) {
        const server = await runDineInServerKitchenDispatch({
          tableId: selectedTable.id,
          online: isOnline,
          kind: 'send',
          clientOpId: idempotencyKeyForAttempt(dineInKitchenOpRef),
        });
        if (server.ok) {
          completeIdempotencyAttempt(dineInKitchenOpRef);
          markKitchenPrintedLines(cart.map((line) => cartLineKey(line)));
          setPosNotice(server.message);
          return;
        }
        resolveIdempotencyAttemptAfterError(dineInKitchenOpRef, { message: server.message });
        if (server.reason === 'dispatch_failed') {
          setPosNotice(server.message);
          return;
        }
      }

      const result = await printKitchenFromCart({
        cart,
        products,
        branchId: activeBranch.id,
        branchName: activeBranch.name,
        tableName: selectedTableName,
        catalogSettings,
      });
      if (result.ok && result.printedLineKeys?.length) {
        markKitchenPrintedLines(result.printedLineKeys);
      }
      setPosNotice(result.message);
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(dineInKitchenOpRef, normalized);
      setPosNotice(normalized.message);
    }
  }, [
    activeBranch?.id,
    activeBranch?.name,
    cart,
    products,
    selectedTable?.id,
    selectedTableName,
    catalogSettings,
    orderType,
    isOnline,
    markKitchenPrintedLines,
  ]);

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
    activeBranch?.id,
    activeBranch?.name,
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
    user?.name,
  ]);

  const handleReprintKitchen = useCallback(async () => {
    if (!activeBranch?.id) {
      setPosNotice(tx('اختر فرعاً أولاً.'));
      return;
    }
    try {
      if (selectedTable?.id && orderType === 'dine_in' && isOnline) {
        const server = await runDineInServerKitchenDispatch({
          tableId: selectedTable.id,
          online: isOnline,
          kind: 'reprint',
          clientOpId: idempotencyKeyForAttempt(dineInKitchenReprintOpRef),
        });
        if (server.ok) {
          completeIdempotencyAttempt(dineInKitchenReprintOpRef);
          setPosNotice(server.message);
          return;
        }
        resolveIdempotencyAttemptAfterError(dineInKitchenReprintOpRef, { message: server.message });
        setPosNotice(server.message);
        return;
      }
      if (activePendingTakeawaySaleId && isOnline) {
        await pendingTakeawayAPI.reprintKitchen(activePendingTakeawaySaleId, {
          client_op_id: idempotencyKeyForAttempt(pendingTakeawayKitchenReprintOpRef),
        });
        completeIdempotencyAttempt(pendingTakeawayKitchenReprintOpRef);
        setPosNotice(tx('تم طلب إعادة طباعة المطبخ.'));
        return;
      }
      setPosNotice(tx('إعادة طباعة المطبخ تحتاج طاولة أو تيك أواي معلّق مع اتصال.'));
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(dineInKitchenReprintOpRef, normalized);
      resolveIdempotencyAttemptAfterError(pendingTakeawayKitchenReprintOpRef, normalized);
      setPosNotice(normalized.message);
    }
  }, [
    activeBranch?.id,
    selectedTable?.id,
    orderType,
    isOnline,
    activePendingTakeawaySaleId,
    tx,
  ]);

  const printKitchenAction = useCallback(() => {
    void handlePrintKitchen();
  }, [handlePrintKitchen]);
  const reprintKitchenAction = useCallback(() => {
    void handleReprintKitchen();
  }, [handleReprintKitchen]);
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
      onOpenPendingTakeaways: openPendingTakeaways,
      ...(POS_HOLD_CARTS_ENABLED && POS_HOLD_CARTS_HEADER_VISIBLE
        ? {
            onOpenHoldCarts: openHoldList,
            onSaveHoldCart: openHoldSave,
          }
        : {}),
      onUpdateQty: updateQuantity,
      onRemoveLine: removeLine,
      onPrintKitchen: kitchenPrintEnabled ? printKitchenAction : undefined,
      onReprintKitchen: kitchenPrintEnabled ? reprintKitchenAction : undefined,
      pendingTakeawayActive: Boolean(activePendingTakeawaySaleId),
      onPrintTableInvoice: selectedTable ? printTableInvoiceAction : undefined,
      allowManualDiscount,
      manualDiscount,
      manualDiscountPercent,
      onManualDiscountChange: handleManualDiscountAmountChange,
      onManualDiscountPercentChange: handleManualDiscountPercentChange,
      onOpenDiscountSheet: () => setDiscountSheetOpen(true),
      allowCoupons,
      couponCode,
      onCouponCodeChange: setCouponCode,
      appliedCoupon,
      onValidateCoupon: () => void validateCoupon(),
      onRemoveCoupon: removeCoupon,
      onOpenCouponSheet: () => setCouponSheetOpen(true),
      orderNotes: notes,
      onOrderNotesChange: setNotes,
      onUpdateLineNotes: updateLineNotes,
      couponMessage,
      kitchenPrintEnabled,
    }),
    [
      cart,
      clearCartContext,
      deliveryFeeLabel,
      effectiveTotal,
      handleSelectDineIn,
      handleSelectTakeaway,
      kitchenPrintEnabled,
      activePendingTakeawaySaleId,
      openCashMovement,
      openCheckout,
      openCustomerSheet,
      openHoldList,
      openHoldSave,
      openPendingTakeaways,
      paymentType,
      pendingOrders.length,
      printKitchenAction,
      reprintKitchenAction,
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
      appliedCoupon,
      couponCode,
      couponMessage,
      manualDiscount,
      manualDiscountPercent,
      notes,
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
          registerLabel={registerMode === 'multi_register' ? registerLabel : null}
          lastSyncedLabel={lastSyncedLabel}
          onExitPos={handleExitPos}
          onCashMovement={openCashMovement}
          onOpenTables={openTables}
          onCloseRegisterSession={
            registerMode === 'multi_register' && registerSessionReady
              ? () => setCloseRegisterOpen(true)
              : undefined
          }
          {...shiftToolbarProps}
          {...(POS_HOLD_CARTS_ENABLED && POS_HOLD_CARTS_HEADER_VISIBLE
            ? {
                onOpenHoldCarts: cartPanelProps.onOpenHoldCarts,
                onSaveHoldCart: cartPanelProps.onSaveHoldCart,
              }
            : {})}
          activeBranch={activeBranch}
          loading={loading}
          products={products}
          error={error}
          onRetryCatalog={loadCatalog}
          query={query}
          onQueryChange={setQuery}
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
          onProductPress={handleProductPress}
          onBarcodeScan={handleBarcodeScan}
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
                onRetry={loadCatalog}
                retryLabel="إعادة تحميل الكتالوج"
              />
            </View>
          ) : (
        <View style={[styles.workspace, { paddingBottom: showCatalog && !isTablet ? 0 : spacing.sm }]}>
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
                onProductPress={handleProductPress}
                onBarcodeScan={handleBarcodeScan}
                refreshing={catalogRefreshing}
                onRefresh={refreshCatalog}
                bottomInset={spacing.xl}
              />
            </View>
          ) : null}
        </View>
          )}
        </>
      )}

      {/* PERF-002: Mount POS modals/sheets only while open so closed trees never reconcile on cart taps. */}
      {checkoutOpen ? (
      <PosPaymentModal
        visible={checkoutOpen}
        onClose={() => {
          checkoutClientUuidRef.current = null;
          setCheckoutOpen(false);
        }}
        amountDue={effectiveTotal}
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
          if (value === 'layaway' || value === 'credit') {
            setPaid('0');
          } else if (
            value &&
            value !== 'split' &&
            !(needsDelivery && !selectedTable && !platformManagedDelivery && deliveryCollectionMethod === 'driver') &&
            (parseFloat(paid) || 0) <= 0
          ) {
            setPaid(effectiveTotal > 0 ? String(effectiveTotal) : '');
          }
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
        branchSettings={
          Object.keys(catalogSettings ?? {}).length > 0
            ? { ...(activeBranch?.settings ?? {}), ...catalogSettings }
            : (activeBranch?.settings ?? null)
        }
        shiftVaultId={shift?.vault_id ?? null}
        registerMode={registerMode}
        sessionDrawerAccountId={sessionDrawerAccountId}
        hasActiveRegisterSession={registerSessionReady}
        paymentAccountId={paymentAccountId}
        onPaymentAccountIdChange={setPaymentAccountId}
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
          if (value && selectedTable) void setDiningTable(null, { forceRelease: true });
          setNeedsDelivery(value);
          if (!value) {
            setDeliveryZoneId('');
            setDeliveryAddress('');
            setDeliveryPhone('');
            setDeliveryFeeManual(null);
            setDeliveryCollectionMethod(DEFAULT_DELIVERY_COLLECTION_METHOD);
          }
        }}
        deliveryZones={deliveryZones}
        deliveryZoneId={deliveryZoneId}
        onDeliveryZoneChange={(id) => {
          setDeliveryZoneId(id);
          const zone = deliveryZones.find((z) => String(z.id) === id);
          setDeliveryFeeManual(zone ? Number(zone.delivery_fee ?? 0) || 0 : 0);
        }}
        deliveryAddress={deliveryAddress}
        onDeliveryAddressChange={setDeliveryAddress}
        deliveryPhone={deliveryPhone}
        onDeliveryPhoneChange={setDeliveryPhone}
        deliveryFee={deliveryFee}
        onDeliveryFeeChange={setDeliveryFeeManual}
        deliveryCollectionMethod={deliveryCollectionMethod}
        onDeliveryCollectionMethodChange={setDeliveryCollectionMethod}
        platformManagedDelivery={platformManagedDelivery}
      />
      ) : null}

      {modifierOpen ? (
      <ModifierPickerSheet
        visible={modifierOpen}
        product={modifierProduct}
        variant={modifierVariant}
        onClose={handleModifierClose}
        onConfirm={handleModifierConfirm}
      />
      ) : null}

      {variantOpen ? (
      <VariantPickerSheet
        visible={variantOpen}
        product={variantProduct}
        onClose={() => {
          setVariantOpen(false);
          setVariantProduct(null);
        }}
        onSelect={handleVariantSelect}
      />
      ) : null}

      {customerOpen ? (
      <AppBottomSheet visible={customerOpen} onClose={() => setCustomerOpen(false)}>
        <View style={styles.sheet}>
          <AppSectionHeader title="اختيار عميل" />
          <AppButton
            title="إضافة عميل سريع"
            variant="secondary"
            onPress={() => {
              setCustomerOpen(false);
              setQuickCustomerOpen(true);
            }}
            fullWidth
          />
          <PosCustomerList
            customers={customers}
            onSelect={(c) => {
              setCustomer(c);
              setCustomerOpen(false);
            }}
            onClear={() => {
              setCustomer(null);
              setCustomerOpen(false);
            }}
          />
        </View>
      </AppBottomSheet>
      ) : null}

      {quickCustomerOpen ? (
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
      ) : null}

      {cashMovementOpen ? (
      <CashMovementSheet
        visible={cashMovementOpen}
        shift={shift}
        onClose={() => setCashMovementOpen(false)}
        onSuccess={() => {
          setPosNotice(tx('تم تسجيل الحركة النقدية.'));
          void refreshShift();
        }}
      />
      ) : null}

      {shiftSummaryOpen ? (
      <ShiftSummarySheet
        visible={shiftSummaryOpen}
        shiftId={shift?.id ?? null}
        branchId={activeBranch?.id ?? shift?.branch_id ?? null}
        onClose={() => setShiftSummaryOpen(false)}
      />
      ) : null}

      {showCloseShiftAction && closeShiftOpen ? (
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

      {isFocused && needOpenShift ? (
      <OpenShiftSheet
        visible={isFocused && needOpenShift}
        branchId={activeBranch?.id ?? null}
        mode="required"
        registerMode={registerMode === 'multi_register' ? 'multi_register' : 'legacy_shared_drawer'}
        onExitPos={handleExitPos}
        onClose={() => {}}
        onSuccess={() => void refreshShift()}
      />
      ) : null}

      {isFocused && needRegisterSession ? (
      <RegisterSessionGateSheet
        visible={isFocused && needRegisterSession}
        branchId={activeBranch?.id ?? null}
        onExitPos={handleExitPos}
        onReady={() => {
          setRegisterSessionReady(true);
          void (async () => {
            const regId = await getSelectedPosRegisterId();
            setRegisterLabel(regId ? regId.slice(0, 8) : null);
            if (regId && activeBranch?.id) {
              void posRegistersAPI.list(activeBranch.id).then((list: MobilePosRegister[]) => {
                const found = list.find((r: MobilePosRegister) => r.uuid === regId);
                if (found) setRegisterLabel(found.code ? `${found.code}` : found.name);
              }).catch(() => {});
            }
            setSessionLabel(await getActiveRegisterSessionId());
            setSessionDrawerAccountId(await getCachedSessionDrawerFaId({
              branchId: activeBranch?.id ?? null,
            }));
          })();
        }}
      />
      ) : null}

      {closeRegisterOpen ? (
      <CloseRegisterSessionSheet
        visible={closeRegisterOpen}
        onClose={() => setCloseRegisterOpen(false)}
        onClosed={() => {
          setRegisterSessionReady(false);
          setSessionLabel(null);
        }}
      />
      ) : null}

      {tablesOpen ? (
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
      ) : null}

      {POS_HOLD_CARTS_ENABLED && holdCartsOpen ? (
        <HoldCartsSheet
          visible={holdCartsOpen}
          initialMode={holdCartsMode}
          cart={cart}
          customer={selectedCustomer}
          manualDiscount={manualDiscountAmount}
          appliedCoupon={appliedCoupon}
          promotionDiscount={checkoutTotals.promotionDiscount}
          tax={checkoutTotals.tax}
          cartTotal={effectiveTotal}
          salesChannelId={salesChannelId}
          onSaved={clearCartContext}
          onClose={() => setHoldCartsOpen(false)}
          onRestore={(data) => {
            restoreCartContext({
              lines: data.lines,
              cartDiscount: data.manualDiscount,
              customer: data.customer,
              appliedCoupon: data.appliedCoupon,
              salesChannelId: null,
              externalOrderReference: '',
            });
            setActivePendingTakeawaySaleId(null);
            setPosNotice(tx('تم استعادة السلة المحفوظة.'));
          }}
        />
      ) : null}

      {pendingTakeawaysOpen ? (
      <PendingTakeawaysSheet
        visible={pendingTakeawaysOpen}
        isOnline={isOnline}
        salesChannelId={salesChannelId}
        cart={cart}
        customer={selectedCustomer}
        manualDiscount={manualDiscountAmount}
        appliedCoupon={appliedCoupon}
        promotionDiscount={checkoutTotals.promotionDiscount}
        tax={checkoutTotals.tax}
        serviceCharge={checkoutTotals.serviceCharge}
        cartTotal={effectiveTotal}
        onClose={() => setPendingTakeawaysOpen(false)}
        onCreated={() => {
          clearCartContext();
          setActivePendingTakeawaySaleId(null);
          setActivePendingTakeawayCartRevision(null);
          setNeedsDelivery(false);
          setPosNotice(tx('تم حفظ طلب التيك أواي كمعلق.'));
        }}
        onOpenSale={(data) => {
          restoreCartContext({
            lines: data.lines,
            cartDiscount: data.manualDiscount,
            customer: data.customer,
            appliedCoupon: null,
            salesChannelId: null,
            externalOrderReference: '',
          });
          setNotes(data.notes);
          setNeedsDelivery(false);
          setActivePendingTakeawaySaleId(data.saleId);
          setActivePendingTakeawayCartRevision(data.cartRevision);
          setPosNotice(tx('تم فتح طلب التيك أواي المعلق في السلة.'));
        }}
      />
      ) : null}

      {discountSheetOpen ? (
      <PosDiscountSheet
        visible={discountSheetOpen}
        onClose={() => setDiscountSheetOpen(false)}
        allowManualDiscount={allowManualDiscount}
        maxManualDiscountPercent={maxManualDiscountPercent}
        maxDiscountable={maxManualDiscountable}
        effectiveMaxDiscountAmount={effectiveMaxDiscountAmount}
        currentPercent={manualDiscountPercent}
        currentAmount={manualDiscount}
        onApplyPercent={handleManualDiscountPercentChange}
        onApplyAmount={handleManualDiscountAmountChange}
      />
      ) : null}

      {couponSheetOpen ? (
      <PosCouponSheet
        visible={couponSheetOpen}
        onClose={() => setCouponSheetOpen(false)}
        allowCoupons={allowCoupons}
        isOnline={isOnline}
        couponCode={couponCode}
        onCouponCodeChange={setCouponCode}
        appliedCoupon={appliedCoupon}
        couponMessage={couponMessage}
        manualDiscountAmount={manualDiscountAmount}
        onValidateCoupon={validateCoupon}
        onRemoveCoupon={removeCoupon}
      />
      ) : null}
    </SafeAreaView>
  );
}

function PosCustomerList({ customers, onSelect, onClear }: { customers: Customer[]; onSelect: (c: Customer) => void; onClear: () => void }) {
  const tx = useTu();
  const visibleCustomers = customers.slice(0, 80);
  return (
    <View style={{ gap: spacing.sm }}>
      {visibleCustomers.length > 0 ? (
        visibleCustomers.map((item) => (
          <AppListItem
            key={String(item.id)}
            title={item.name}
            subtitle={item.phone ?? undefined}
            meta={[
              item.wallet_balance != null ? `${tx('محفظة:')} ${money(item.wallet_balance)}` : null,
              item.points_balance != null && Number(item.points_balance) > 0 ? `${tx('نقاط:')} ${item.points_balance}` : null,
            ]
              .filter(Boolean)
              .join(' · ') || undefined}
            onPress={() => onSelect(item)}
          />
        ))
      ) : (
        <AppEmptyState title="لا يوجد عملاء في الكاش" />
      )}
      <AppButton title="بيع بدون عميل" variant="outline" onPress={onClear} size="sm" fullWidth />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, minHeight: 0 },
  centered: { flex: 1, minHeight: 0, padding: spacing.lg, justifyContent: 'center' },
  workspace: { flex: 1, minHeight: 0, padding: spacing.md, gap: spacing.md },
  catalogCol: { flex: 1, minWidth: 0, minHeight: 0 },
  cartCol: { flex: 1, minWidth: 0, minHeight: 0 },
  fullCol: { flex: 1, minHeight: 0 },
  offlineTablet: { paddingHorizontal: spacing.md },
  sheet: { gap: spacing.md },
  walletInfo: { ...textStart, fontSize: 12, fontFamily: fonts.bold, fontWeight: '700' },
  errorText: { ...textStart, fontWeight: '700', fontSize: 13, fontFamily: fonts.bold },
  couponRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  couponApplied: { ...textStart, fontWeight: '700', fontFamily: fonts.bold },
  sheetMsg: { ...textStart, fontWeight: '600', fontSize: 13, fontFamily: fonts.medium },
});

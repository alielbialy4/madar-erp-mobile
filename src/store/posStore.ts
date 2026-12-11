import { create } from 'zustand';
import type { CartLineSelectedOption, CatalogPromotion, Category, Coupon, Customer, DeliveryZone, FinancialAccount, LayawayTerms, PosCatalogSalesChannel, Product, SaleCustomerSnapshot, SalePayload } from '@/types/api';
import { cartLineKey, type CartLine } from '@/utils/cartLine';
import { buildCatalogLinePricing, cartLineGross, lineUnitPriceWithOptions } from '@/utils/cartPricing';
import {
  branchStockInsufficientMessage,
  computeLayawayPricing,
  computePosCheckoutTotals,
  findFirstCartStockIssue,
  findRecipeIngredientIssue,
  posAllowsCoupon,
  posAllowsDiscount,
  resolvePosCatalogSettings,
  type PosOrderType,
} from '@/utils/posTotals';
import {
  combinedManualDiscountExceedsCap,
  maxManualDiscountAmount,
  normalizeMaxPosManualDiscountPercent,
} from '@/utils/posManualDiscountCap';
import {
  catalogForPricingContract,
  channelTokenClaims,
  isSignedChannelTokenExpired,
  requestedSalesChannelPricingContract,
} from '@/utils/salesChannelPricingContract';
import { unitMeta } from '@/utils/posUnitPrice';
import { giftCardsAPI } from '@/api/giftCards';
import { diningAPI } from '@/api/dining';
import { pendingTakeawayAPI } from '@/api/pendingTakeaway';
import { pullFullPosCatalog, syncAPI } from '@/api/sync';
import { posAPI } from '@/api/pos';
import { createUuid } from '@/utils/uuid';
import { loadPosCatalog, savePosCatalog } from '@/services/offline/catalogCache';
import { getPendingOrders } from '@/services/offline/posOrders';
import type { OfflinePosOrderRecord } from '@/types/offline';
import { saveOfflinePosOrder, OFFLINE_SAVE_MESSAGE } from '@/services/offline/offlineCheckout';
import { getPaymentPrintLabel } from '@/constants/printLabels';
import { buildOnlineReceiptPayload, runPostCheckoutPrint } from '@/services/pos/posCheckoutPrint';
import type { PostCheckoutPrintResult } from '@/services/pos/posCheckoutPrint';
import type { ReceiptPrintPayload } from '@/types/printing';
import { prewarmReceiptLogoFromSettings } from '@/services/printing/printLogoCache';
import { normalizeApiError } from '@/utils/errors';
import { useAuthStore } from './authStore';
import { useBranchStore } from './branchStore';
import { useNetworkStore } from './networkStore';
import { buildCanonicalPaymentLine, buildCanonicalSplitPaymentLines, type PosCashTargetContext } from '@/utils/paymentAccounts';
import { createBranchScopeRequestGuard } from '@/utils/branchScopeRequest';
import { priceDefiningOptionsCapabilityError } from '@/utils/priceDefiningOptionsCompatibility';

function triggerBackgroundSync() {
  void import('@/services/sync/syncEngine').then(({ syncAll }) => {
    void syncAll();
  });
}

export type { CartLine } from '@/utils/cartLine';
export { cartLineKey } from '@/utils/cartLine';

const catalogScopeRequests = createBranchScopeRequestGuard();

type SplitLine = {
  financial_account_id: string;
  vault_id?: string | null;
  amount: string;
  payment_method: 'cash' | 'card' | 'wallet' | 'electronic_wallet' | 'instapay' | 'bank_transfer' | 'payment_gateway';
  reference?: string;
};

type PosState = {
  products: Product[];
  categories: Pick<Category, 'id' | 'name' | 'image'>[];
  customers: Customer[];
  coupons: Coupon[];
  promotions: CatalogPromotion[];
  deliveryZones: DeliveryZone[];
  deliveryZonesKnown: boolean;
  financialAccounts: FinancialAccount[];
  salesChannels: PosCatalogSalesChannel[];
  salesChannelsEnabled: boolean;
  salesChannelCollectionModes: string[];
  selectedSalesChannelId: string | null;
  recipeIngredientBalances: Record<string, number>;
  recipeIngredientProducts: Record<string, { id?: number; name?: string; units?: Product['units'] }>;
  cart: CartLine[];
  selectedCustomer: Customer | null;
  loading: boolean;
  error: string | null;
  lastSyncedAt: string | null;
  priceDefiningOptionsVersion: number | null;
  serviceChargePolicySnapshot: string | null;
  pendingOrders: OfflinePosOrderRecord[];
  walletBalance: number | null;
  pointsBalance: number | null;
  appliedCoupon: { coupon: Coupon; discount: number } | null;
  catalogSettings: Record<string, unknown>;
  openShiftId: string | null;
  defaultWarehouseId: string | null;
  loadCatalog: () => Promise<void>;
  addProduct: (
    product: Product,
    selectedOptions?: CartLineSelectedOption[],
    variant?: { id: string; name?: string | null } | null,
    unitId?: number | null,
  ) => void;
  updateQuantity: (lineKey: string, delta: number) => void;
  updateLineDetails: (
    lineKey: string,
    updates: {
      quantity?: number;
      unitId?: number | null;
      unitName?: string | null;
      unitPrice?: number;
      selectedOptions?: CartLineSelectedOption[];
      discount?: number;
      notes?: string;
    },
  ) => void;
  setSelectedSalesChannelId: (channelId: string | null) => void;
  removeLine: (lineKey: string) => void;
  clearCart: () => void;
  setCustomer: (customer: Customer | null) => void;
  submitSale: (
    paymentType: SalePayload['payment_type'],
    paid: number,
    notes?: string,
    splitLines?: SplitLine[],
    couponData?: { coupon_id: string | null; coupon_discount: number },
    manualDiscount?: number,
    extras?: SubmitSaleExtras,
  ) => Promise<{
    ok: boolean;
    message: string;
    saleId?: number;
    queued?: boolean;
    printFeedback?: import('@/services/pos/posCheckoutPrint').PostCheckoutPrintResult;
    receiptPayload?: ReceiptPrintPayload;
  }>;
  refreshPendingOrders: () => Promise<void>;
  setWalletBalance: (balance: number | null) => void;
  setPointsBalance: (points: number | null) => void;
  setAppliedCoupon: (coupon: { coupon: Coupon; discount: number } | null) => void;
  restoreCartFromHold: (
    lines: CartLine[],
    customer: Customer | null,
    manualDiscount: number,
    appliedCoupon: { coupon: Coupon; discount: number } | null,
  ) => void;
  resetSession: () => void;
};

export type SubmitSaleExtras = {
  /** Stable across a UI retry so a lost response cannot create a second sale. */
  clientUuid?: string;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscount?: number;
  giftCard?: { id: number; code: string; amount: number };
  layawayTerms?: LayawayTerms | null;
  orderType?: PosOrderType;
  deliveryFee?: number;
  deliveryAddress?: string;
  deliveryPhone?: string;
  deliveryZoneId?: string | null;
  customerAddressId?: string | null;
  customerSnapshot?: SaleCustomerSnapshot | null;
  deliveryFeeOverrideReason?: string | null;
  deliveryCollectionMethod?: 'cashier' | 'driver';
  salesChannelId?: string | null;
  externalOrderReference?: string | null;
  diningTableId?: string | null;
  tableName?: string | null;
  shiftId?: string | null;
  posRegisterId?: string | null;
  registerSessionId?: string | null;
  /** Physical cash drawer vault linked to the active shift. */
  shiftVaultId?: string | null;
  cashTarget?: PosCashTargetContext;
  /** Canonical financial account selected for a non-split sale payment. */
  paymentAccountId?: string | null;
  paymentReference?: string | null;
  cashTendered?: number;
  warehouseId?: string | null;
  /** When set, settle an existing table order instead of creating a new sale. */
  settleTable?: { tableId: string; orderId?: number | string | null };
  /** When set, settle an existing pending takeaway order instead of creating a new sale. */
  settlePendingTakeaway?: {
    saleId: number;
    expectedCartRevision?: number | null;
    expectedSaleUpdatedAt?: string | null;
  };
  /** Called when background post-checkout printing finishes. */
  onPrintComplete?: (result: PostCheckoutPrintResult) => void;
};

async function triggerPostCheckoutPrint(input: {
  branchId: string;
  saleId?: number;
  invoiceNumber?: string | null;
  printSequence?: number | string | null;
  cart: CartLine[];
  catalogSettings: Record<string, unknown>;
  subtotal: number;
  discount: number;
  tax: number;
  deliveryFee?: number;
  total: number;
  paid: number;
  change?: number;
  balance?: number;
  paymentType: string;
  paymentBreakdown?: { label: string; amount: number }[];
  couponCode?: string | null;
  couponDiscount?: number;
  notes?: string | null;
  customerName?: string | null;
  orderType?: string | null;
  tableName?: string | null;
  products: Product[];
  categories?: { id: number; name: string }[];
}): Promise<PostCheckoutPrintResult | null> {
  const branch = useBranchStore.getState().activeBranch;
  const user = useAuthStore.getState().user;
  try {
    return await runPostCheckoutPrint({
      branchId: input.branchId,
      branchName: branch?.name,
      cashierName: user?.name,
      customerName: input.customerName,
      saleId: input.saleId,
      invoiceNumber: input.invoiceNumber,
      printSequence: input.printSequence,
      cartLines: input.cart,
      products: input.products.map((p) => ({ id: p.id, name: p.name, category_id: p.category_id ?? null })),
      categories: input.categories,
      catalogSettings: input.catalogSettings,
      orderType: input.orderType,
      tableName: input.tableName,
      receipt: {
        subtotal: input.subtotal,
        discount: input.discount,
        tax: input.tax,
        deliveryFee: input.deliveryFee,
        total: input.total,
        paid: input.paid,
        change: input.change,
        balance: input.balance,
        payment_type: input.paymentType,
        payment_breakdown: input.paymentBreakdown,
        coupon_code: input.couponCode,
        coupon_discount: input.couponDiscount,
        notes: input.notes,
      },
    });
  } catch {
    return null;
  }
}

function schedulePostCheckoutPrint(
  input: Parameters<typeof triggerPostCheckoutPrint>[0],
  onComplete?: (result: PostCheckoutPrintResult) => void,
): void {
  void triggerPostCheckoutPrint(input).then((result) => {
    if (result && onComplete) onComplete(result);
  });
}

function resolveDefaultWarehouseId(catalog: import('@/types/api').PosCatalog): string | null {
  const warehouseList = Array.isArray(catalog.warehouses) ? catalog.warehouses : [];
  const activeBranchWarehouseId = (useBranchStore.getState().activeBranch as { warehouse_id?: string | null } | null)?.warehouse_id;
  if (
    activeBranchWarehouseId &&
    String(activeBranchWarehouseId).trim() !== '' &&
    (warehouseList.length === 0 || warehouseList.some((w) => String(w.id) === String(activeBranchWarehouseId)))
  ) {
    return String(activeBranchWarehouseId);
  }
  const settings = catalog.settings as Record<string, unknown> | undefined;
  const candidate =
    settings?.default_warehouse_id != null ? String(settings.default_warehouse_id).trim() : '';
  if (
    candidate !== '' &&
    (warehouseList.length === 0 || warehouseList.some((w) => String(w.id) === candidate))
  ) {
    return candidate;
  }
  const first = warehouseList[0]?.id;
  return first != null ? String(first) : null;
}

function applyCatalogToState(
  rawCatalog: import('@/types/api').PosCatalog,
  lastSyncedAt: string,
  salesChannelsSupported = true,
) {
  const contract = requestedSalesChannelPricingContract();
  const catalog = catalogForPricingContract(rawCatalog, contract) ?? rawCatalog;
  const rawZones = rawCatalog.delivery_zones;
  const zonesKnown = Array.isArray(rawZones);
  const channelsList =
    salesChannelsSupported && catalog.sales_channels?.enabled === true
      ? (catalog.sales_channels.channels ?? []).filter((ch) => ch.is_active !== false)
      : [];
  const collectionModes = catalog.sales_channels?.collection_modes ?? ['restaurant_collects'];
  return {
    products: catalog.products ?? [],
    categories: catalog.categories ?? [],
    customers: catalog.customers ?? [],
    coupons: catalog.coupons ?? [],
    promotions: (catalog.promotions ?? []) as CatalogPromotion[],
    deliveryZones: zonesKnown ? rawZones : [],
    deliveryZonesKnown: zonesKnown,
    financialAccounts: catalog.financial_accounts ?? [],
    salesChannels: channelsList,
    salesChannelsEnabled:
      salesChannelsSupported &&
      catalog.sales_channels?.enabled === true &&
      collectionModes.includes('restaurant_collects') &&
      channelsList.length > 0,
    salesChannelCollectionModes: collectionModes,
    recipeIngredientBalances: catalog.recipe_ingredient_balances ?? {},
    recipeIngredientProducts: catalog.recipe_ingredient_products ?? {},
    catalogSettings: resolvePosCatalogSettings(catalog),
    openShiftId: catalog.open_shift?.id ? String(catalog.open_shift.id) : null,
    defaultWarehouseId: resolveDefaultWarehouseId(catalog),
    lastSyncedAt,
    priceDefiningOptionsVersion: Number(catalog.price_defining_options_version ?? 0) || null,
    serviceChargePolicySnapshot:
      typeof catalog.service_charge_policy_snapshot === 'string' && catalog.service_charge_policy_snapshot.trim() !== ''
        ? catalog.service_charge_policy_snapshot
        : null,
    loading: false,
    error: null,
  };
}

export function cartTotals(lines: CartLine[]) {
  const subtotal = lines.reduce((sum, line) => sum + cartLineGross(line), 0);
  const discount = lines.reduce((sum, line) => sum + (line.discount || 0), 0);
  return { subtotal, discount, total: Math.max(0, subtotal) };
}

export const usePosStore = create<PosState>((set, get) => ({
  products: [],
  categories: [],
  customers: [],
  coupons: [],
  promotions: [],
  deliveryZones: [],
  deliveryZonesKnown: false,
  financialAccounts: [],
  salesChannels: [],
  salesChannelsEnabled: false,
  salesChannelCollectionModes: ['restaurant_collects'],
  selectedSalesChannelId: null,
  recipeIngredientBalances: {},
  recipeIngredientProducts: {},
  cart: [],
  selectedCustomer: null,
  loading: false,
  error: null,
  lastSyncedAt: null,
  priceDefiningOptionsVersion: null,
  serviceChargePolicySnapshot: null,
  pendingOrders: [],
  walletBalance: null,
  pointsBalance: null,
  appliedCoupon: null,
  catalogSettings: {},
  openShiftId: null,
  defaultWarehouseId: null,

  loadCatalog: async () => {
    set({ loading: true, error: null });
    const branchId = useBranchStore.getState().activeBranch?.id;
    const request = catalogScopeRequests.begin(branchId);
    const isCurrentScope = () => catalogScopeRequests.isCurrent(
      request,
      useBranchStore.getState().activeBranch?.id,
    );
    const online = useNetworkStore.getState().isOnline;
    try {
      if (online && branchId) {
        const requestedContract = requestedSalesChannelPricingContract() ?? 'sales_channel_price_v1';
        const [response, compatRes] = await Promise.all([
          pullFullPosCatalog(branchId, { pricingContract: requestedContract }),
          syncAPI.clientCompatibility().catch(() => null),
        ]);
        const compatData = (compatRes?.data ?? compatRes) as Record<string, unknown> | null;
        const salesChannelsSupported = compatData?.sales_channels_supported !== false;
        const catalog = response.data;
        if (catalog && response.status === 'success') {
          if (!isCurrentScope()) return;
          await savePosCatalog(catalog, branchId);
          if (!isCurrentScope()) return;
          const nextState = applyCatalogToState(
            catalog,
            catalog.generated_at ?? new Date().toISOString(),
            salesChannelsSupported,
          );
          const curChannel = get().selectedSalesChannelId;
          const keepChannel =
            curChannel && nextState.salesChannels.some((ch) => ch.id === curChannel) ? curChannel : null;
          set({ ...nextState, selectedSalesChannelId: keepChannel });
          void syncAPI.issueOfflineRecoveryIdentities(branchId).catch(() => {});
          void prewarmReceiptLogoFromSettings(nextState.catalogSettings);
          await get().refreshPendingOrders();
          return;
        }
      }
      const cached = await loadPosCatalog();
      if (!isCurrentScope()) return;
      if (cached?.catalog && (!branchId || !cached.branch_id || cached.branch_id === branchId)) {
        const nextState = applyCatalogToState(cached.catalog, cached.saved_at);
        set(nextState);
        void prewarmReceiptLogoFromSettings(nextState.catalogSettings);
      } else if (cached?.catalog && branchId && cached.branch_id && cached.branch_id !== branchId) {
        set({
          loading: false,
          error: 'الكتالوج المخزّن لفرع آخر. اتصل بالشبكة لتحميل فرعك الحالي.',
        });
      } else {
        set({ loading: false, error: branchId ? 'لا توجد بيانات مخزنة لنقطة البيع' : 'اختر فرعاً أولاً' });
      }
      await get().refreshPendingOrders();
    } catch (error) {
      const cached = await loadPosCatalog();
      if (!isCurrentScope()) return;
      if (cached?.catalog && (!branchId || !cached.branch_id || cached.branch_id === branchId)) {
        const nextState = applyCatalogToState(cached.catalog, cached.saved_at);
        set(nextState);
        void prewarmReceiptLogoFromSettings(nextState.catalogSettings);
      } else {
        set({ loading: false, error: normalizeApiError(error).message });
      }
      await get().refreshPendingOrders();
    }
  },

  addProduct: (product, selectedOptions, variant, unitId) => {
    const current = get().cart;
    const activeChannelId = get().selectedSalesChannelId;
    const variantId = variant?.id ?? null;
    const uMeta = unitMeta(product, unitId);
    const resolvedUnitId = uMeta?.id ?? null;
    const unitFactor = uMeta?.factor_to_base != null ? Number(uMeta.factor_to_base) || 1 : 1;
    const pricing = buildCatalogLinePricing(
      product,
      variantId,
      resolvedUnitId,
      selectedOptions,
      activeChannelId,
    );
    const newLineKey = cartLineKey({
      product_id: product.id,
      variant_id: variantId,
      unit_id: resolvedUnitId,
      selected_options: pricing.selectedOptions,
    });

    const existing = current.find((line) => cartLineKey(line) === newLineKey);
    if (existing) {
      set({ cart: current.map((line) => (cartLineKey(line) === newLineKey ? { ...line, quantity: line.quantity + 1 } : line)) });
      return;
    }

    set({
      cart: [
        ...current,
        {
          product_id: product.id,
          product_name: product.name,
          quantity: 1,
          unit_price: pricing.lineUnitPrice,
          discount: 0,
          unit_id: resolvedUnitId,
          unit_name: uMeta?.name ?? null,
          unit_factor: unitFactor,
          variant_id: variantId,
          variant_name: variant?.name ?? null,
          selected_options: pricing.selectedOptions,
          channel_price_token: pricing.channelPriceToken,
          channel_pricing_version: pricing.channelPricingVersion,
          pricing_channel_id: activeChannelId,
        },
      ],
    });
  },

  setSelectedSalesChannelId: (channelId) => {
    set((state) => {
      const nextChannelId =
        channelId && state.salesChannelsEnabled && state.salesChannels.some((ch) => ch.id === channelId)
          ? channelId
          : null;
      const repricedCart = state.cart.map((line) => {
        const product = state.products.find((p) => Number(p.id) === Number(line.product_id));
        if (!product) return line;
        const pricing = buildCatalogLinePricing(
          product,
          line.variant_id,
          line.unit_id,
          line.selected_options,
          nextChannelId,
        );
        return {
          ...line,
          unit_price: pricing.lineUnitPrice,
          selected_options: pricing.selectedOptions,
          channel_price_token: pricing.channelPriceToken,
          channel_pricing_version: pricing.channelPricingVersion,
          pricing_channel_id: nextChannelId,
        };
      });
      return {
        selectedSalesChannelId: nextChannelId,
        cart: repricedCart,
      };
    });
  },

  updateQuantity: (lineKey, delta) => {
    set((state) => ({
      cart: state.cart
        .map((line) => (cartLineKey(line) === lineKey ? { ...line, quantity: Math.max(0, line.quantity + delta) } : line))
        .filter((line) => line.quantity > 0),
    }));
  },

  updateLineDetails: (lineKey, updates) => {
    set((state) => {
      const idx = state.cart.findIndex((line) => cartLineKey(line) === lineKey);
      if (idx === -1) return state;
      const current = state.cart[idx];
      const product = state.products.find((p) => p.id === current.product_id);
      const nextUnitId = updates.unitId !== undefined ? updates.unitId : current.unit_id;
      const resolvedMeta = product ? unitMeta(product, nextUnitId) : null;
      const nextUnitName =
        updates.unitName !== undefined
          ? updates.unitName
          : updates.unitId !== undefined
            ? resolvedMeta?.name ?? current.unit_name ?? null
            : current.unit_name ?? resolvedMeta?.name ?? null;
      const recomputedPricing =
        updates.unitId !== undefined && product
          ? buildCatalogLinePricing(
              product,
              current.variant_id,
              nextUnitId,
              updates.selectedOptions ?? current.selected_options,
              state.selectedSalesChannelId,
            )
          : null;
      const nextUnitPrice =
        updates.unitPrice !== undefined && Number.isFinite(updates.unitPrice)
          ? Math.max(0, Math.round(updates.unitPrice * 100) / 100)
          : recomputedPricing
            ? recomputedPricing.lineUnitPrice
            : current.unit_price;
      const nextSelectedOptions =
        updates.selectedOptions !== undefined
          ? updates.selectedOptions
          : recomputedPricing
            ? recomputedPricing.selectedOptions
            : current.selected_options;
      const nextUnitFactor =
        resolvedMeta?.factor_to_base != null ? Number(resolvedMeta.factor_to_base) || 1 : current.unit_factor ?? 1;
      const nextNotes =
        updates.notes !== undefined
          ? updates.notes.trim() || undefined
          : current.notes;
      const nextDiscount =
        updates.discount !== undefined && Number.isFinite(updates.discount)
          ? Math.max(0, Math.round(updates.discount * 100) / 100)
          : current.discount;

      const nextQuantity =
        updates.quantity !== undefined && Number.isFinite(updates.quantity)
          ? Math.max(1, Math.floor(updates.quantity))
          : current.quantity;

      const updatedLine: CartLine = {
        ...current,
        quantity: nextQuantity,
        unit_id: nextUnitId ?? null,
        unit_name: nextUnitName ?? null,
        unit_factor: nextUnitFactor,
        unit_price: nextUnitPrice,
        selected_options: nextSelectedOptions,
        ...(recomputedPricing
          ? {
              channel_price_token: recomputedPricing.channelPriceToken,
              channel_pricing_version: recomputedPricing.channelPricingVersion,
              pricing_channel_id: state.selectedSalesChannelId,
            }
          : {}),
        discount: nextDiscount,
        notes: nextNotes,
      };

      const nextCart = state.cart.map((line, i) => (i === idx ? updatedLine : line));
      return { cart: nextCart };
    });
  },

  removeLine: (lineKey) => set((state) => ({ cart: state.cart.filter((line) => cartLineKey(line) !== lineKey) })),
  clearCart: () => set({ cart: [], selectedCustomer: null, appliedCoupon: null }),
  setCustomer: (customer) => set({ selectedCustomer: customer }),
  setWalletBalance: (balance) => set({ walletBalance: balance }),
  setPointsBalance: (points) => set({ pointsBalance: points }),
  setAppliedCoupon: (coupon) => set({ appliedCoupon: coupon }),

  restoreCartFromHold: (lines, customer, manualDiscount, appliedCoupon) => {
    set({ cart: lines, selectedCustomer: customer, appliedCoupon });
  },

  submitSale: async (paymentType, paid, notes, splitLines, couponData, manualDiscount = 0, extras) => {
    const cart = get().cart;
    const priceDefiningOptionsVersion = get().priceDefiningOptionsVersion;
    const compatibilityError = priceDefiningOptionsCapabilityError(cart, priceDefiningOptionsVersion);
    if (compatibilityError) {
      return {
        ok: false,
        message: compatibilityError,
      };
    }
    const branchId = useBranchStore.getState().activeBranch?.id;
    if (!branchId) return { ok: false, message: 'يجب اختيار فرع قبل إتمام البيع' };
    if (cart.length === 0) return { ok: false, message: 'السلة فارغة' };

    const settings = get().catalogSettings;
    const orderType: PosOrderType = extras?.orderType ?? 'takeaway';
    const isOnlineNow = useNetworkStore.getState().isOnline;
    const activeChannelId = extras?.salesChannelId !== undefined ? extras.salesChannelId : get().selectedSalesChannelId;
    const activeChannel = activeChannelId
      ? get().salesChannels.find((ch) => ch.id === activeChannelId) ?? null
      : null;

    if (activeChannelId) {
      const requestedContract = requestedSalesChannelPricingContract();
      if (!requestedContract || !activeChannel || !get().salesChannelsEnabled) {
        return { ok: false, message: 'قناة البيع المحددة غير متاحة أو تتطلب عقد تسعير غير مدعوم.' };
      }
      if (!get().salesChannelCollectionModes.includes('restaurant_collects')) {
        return { ok: false, message: 'وضع التحصيل المباشر غير متاح لقناة البيع هذه.' };
      }
      if (activeChannel.requires_external_reference && !extras?.externalOrderReference?.trim()) {
        return { ok: false, message: 'رقم الطلب الخارجي مطلوب لقناة البيع المحددة.' };
      }
      for (const line of cart) {
        const token = line.channel_price_token;
        const claims = channelTokenClaims(token);
        if (
          !token ||
          line.pricing_channel_id !== activeChannel.id ||
          line.channel_pricing_version == null ||
          claims?.contract !== requestedContract ||
          isSignedChannelTokenExpired(token)
        ) {
          return {
            ok: false,
            message: `انتهت صلاحية عرض سعر قناة البيع للصنف «${line.product_name}» أو لم يُجهّز. حدّث الكتالوج وأعد المحاولة.`,
          };
        }
      }
      const versions = new Set(cart.map((l) => l.channel_pricing_version));
      if (versions.size !== 1) {
        return { ok: false, message: 'نسخ تسعير قناة البيع غير متطابقة في السلة. حدّث الكتالوج وأعد المحاولة.' };
      }
    }

    const stockIssue = findFirstCartStockIssue(cart, get().products);
    if (stockIssue) {
      return {
        ok: false,
        message: `${stockIssue.productName}: ${branchStockInsufficientMessage(stockIssue.available, stockIssue.requested)}`,
      };
    }

    const offlineRecipeWarning = !isOnlineNow
      ? findRecipeIngredientIssue(
          cart,
          get().products,
          get().recipeIngredientBalances,
          get().recipeIngredientProducts,
        )
      : null;

    const platformManagedDelivery =
      Boolean(activeChannel) && orderType === 'delivery' && activeChannel?.delivery_responsibility !== 'restaurant';
    const effectiveInputDeliveryFee = platformManagedDelivery ? 0 : Math.max(0, extras?.deliveryFee ?? 0);

    const allowDiscount = posAllowsDiscount(settings);
    const allowCoupon = posAllowsCoupon(settings);
    const safeManualDiscount = allowDiscount ? Math.max(0, Number(manualDiscount) || 0) : 0;
    const couponDisc = allowCoupon ? (couponData?.coupon_discount ?? 0) : 0;
    const loyaltyPoints = Math.max(0, Math.floor(extras?.loyaltyPointsRedeemed ?? 0));
    const loyaltyDiscountInput = Math.max(0, extras?.loyaltyDiscount ?? 0);

    const checkout = computePosCheckoutTotals({
      lines: cart,
      products: get().products,
      promotions: get().promotions,
      settings,
      branchId,
      manualDiscount: safeManualDiscount,
      couponDiscount: couponDisc,
      loyaltyDiscount: loyaltyDiscountInput,
      orderType,
      deliveryFee: effectiveInputDeliveryFee,
    });

    const manualCapPercent = normalizeMaxPosManualDiscountPercent(settings.max_pos_manual_discount_percent);
    if (
      combinedManualDiscountExceedsCap({
        eligibleBase: checkout.lineGross,
        capPercent: manualCapPercent,
        lineManualDiscount: allowDiscount ? checkout.lineDiscount : 0,
        invoiceManualDiscount: safeManualDiscount,
      })
    ) {
      const maxAllowed = maxManualDiscountAmount(checkout.lineGross, manualCapPercent) ?? 0;
      return {
        ok: false,
        message: `يتجاوز الخصم اليدوي الحد الأقصى المسموح به للفرع (${manualCapPercent ?? 0}% = ${maxAllowed.toFixed(2)}).`,
      };
    }

    const layawayPricing =
      paymentType === 'layaway' && extras?.layawayTerms
        ? computeLayawayPricing({
            baseTotal: checkout.afterDiscount + checkout.tax,
            markupPercent: extras.layawayTerms.markup_percent,
            deliveryFee: checkout.deliveryFee,
            loyaltyDiscount: checkout.loyaltyDiscount,
            serviceCharge: checkout.serviceCharge,
          })
        : null;
    const layawayFinalTotal = layawayPricing ? layawayPricing.total : checkout.total;
    const saleTotal = paymentType === 'layaway' ? layawayFinalTotal : checkout.total;
    const salePaid =
      paymentType === 'layaway' && extras?.layawayTerms
        ? Math.min(Math.max(0, paid), layawayFinalTotal)
        : paymentType === 'credit'
          ? paid
          : Math.min(paid, checkout.total);

    if (!isOnlineNow && (loyaltyPoints > 0 || extras?.giftCard)) {
      return {
        ok: false,
        message: loyaltyPoints > 0
          ? 'استبدال النقاط يحتاج اتصالاً بالخادم للتحقق من الرصيد.'
          : 'الدفع ببطاقة الهدايا يحتاج اتصالاً بالخادم للتحقق من الرصيد.',
      };
    }
    if (!isOnlineNow && extras?.diningTableId) {
      return { ok: false, message: 'طلب الطاولة يحتاج اتصالاً بالخادم لحفظ حالة الطاولة ومنع تكرار الطلب.' };
    }
    if (paymentType === 'layaway') {
      if (!get().selectedCustomer?.id) {
        return { ok: false, message: 'التقسيط يتطلب اختيار عميل' };
      }
      if (!extras?.layawayTerms) {
        return { ok: false, message: 'أكمل شروط التقسيط قبل إتمام البيع' };
      }
      if (!isOnlineNow) {
        return { ok: false, message: 'بيع التقسيط يحتاج اتصالاً بالخادم' };
      }
    }
    if (orderType === 'delivery' && !platformManagedDelivery) {
      const hasCustomerIdentity =
        Boolean(get().selectedCustomer?.id) || Boolean(extras?.customerSnapshot?.phone?.trim());
      if (!hasCustomerIdentity) {
        return { ok: false, message: 'التوصيل يتطلب اختيار عميل أو إدخال بيانات العميل' };
      }
      if (!extras?.deliveryAddress?.trim()) {
        return { ok: false, message: 'عنوان التوصيل مطلوب' };
      }
      if (!get().deliveryZonesKnown) {
        return {
          ok: false,
          message: 'تعذر التحقق من مناطق التوصيل لهذا الفرع. حدّث كتالوج نقطة البيع قبل إتمام التوصيل.',
        };
      }
      if (get().deliveryZones.length > 0 && !extras?.deliveryZoneId) {
        return { ok: false, message: 'يجب اختيار منطقة التوصيل لهذا الفرع' };
      }
    }

    const clientUuid = extras?.clientUuid ?? createUuid();
    const shiftId = extras?.shiftId ?? get().openShiftId;
    const warehouseId = extras?.warehouseId ?? get().defaultWarehouseId;
    const activeBranchObj = useBranchStore.getState().activeBranch;
    const effectiveRegisterMode = String(
      (activeBranchObj?.settings as Record<string, unknown> | undefined)?.register_mode ??
        (settings as Record<string, unknown> | null | undefined)?.register_mode ??
        'legacy_shared_drawer',
    );
    const { getSelectedPosRegisterId, getActiveRegisterSessionId } = await import(
      '@/services/storage/registerSessionContext'
    );
    const posRegisterId =
      effectiveRegisterMode === 'multi_register'
        ? extras?.posRegisterId ?? (await getSelectedPosRegisterId())
        : null;
    const registerSessionId =
      effectiveRegisterMode === 'multi_register'
        ? extras?.registerSessionId ?? (await getActiveRegisterSessionId())
        : null;

    const isDriverCod =
      orderType === 'delivery' && extras?.deliveryCollectionMethod === 'driver';
    const effectivePaymentType: SalePayload['payment_type'] = isDriverCod ? 'credit' : paymentType;
    const effectiveSalePaid = isDriverCod ? 0 : salePaid;
    const cashTendered =
      !isDriverCod && effectivePaymentType === 'cash'
        ? Math.max(effectiveSalePaid, Number(extras?.cashTendered ?? paid) || 0)
        : undefined;

    const payload: SalePayload = {
      client_uuid: clientUuid,
      price_defining_options_version: 1,
      shift_id: shiftId,
      pos_register_id: posRegisterId,
      register_session_id: registerSessionId,
      warehouse_id: warehouseId,
      customer_id: get().selectedCustomer?.id ?? null,
      ...(extras?.customerSnapshot ? { customer_snapshot: extras.customerSnapshot } : {}),
      ...(orderType === 'delivery' ? { customer_address_id: extras?.customerAddressId ?? null } : {}),
      ...(activeChannel
        ? {
            sales_channel_id: activeChannel.id,
            sales_channel_pricing_version: cart[0]?.channel_pricing_version ?? null,
            sales_channel_collection_mode: 'restaurant_collects',
            external_order_reference: extras?.externalOrderReference?.trim() || null,
          }
        : {}),
      items: cart.map((line) => ({
        product_id: line.product_id,
        quantity: line.quantity,
        unit_price: lineUnitPriceWithOptions(line),
        discount: allowDiscount ? line.discount : 0,
        unit_id: line.unit_id ?? null,
        variant_id: line.variant_id ?? null,
        ...(activeChannel && line.channel_price_token
          ? { channel_price_token: line.channel_price_token }
          : {}),
        ...(line.notes?.trim() ? { notes: line.notes.trim() } : {}),
        selected_options: line.selected_options?.map((so) => ({
          product_option_group_id: so.product_option_group_id,
          option_ids: so.options.map((o) => o.product_option_id),
        })),
      })),
      subtotal: checkout.gross,
      tax: checkout.tax,
      discount: checkout.invoiceDiscount,
      promotion_discount: checkout.promotionDiscount,
      total: saleTotal,
      paid: effectiveSalePaid,
      ...(cashTendered !== undefined ? { cash_tendered: cashTendered } : {}),
      payment_type: effectivePaymentType,
      order_type: orderType,
      dining_table_id: extras?.diningTableId ?? null,
      notes,
      coupon_id: allowCoupon ? (couponData?.coupon_id ?? null) : null,
      coupon_discount: checkout.couponDiscount,
      loyalty_points_redeemed: loyaltyPoints > 0 ? loyaltyPoints : undefined,
      loyalty_discount: checkout.loyaltyDiscount > 0 ? checkout.loyaltyDiscount : undefined,
      delivery_fee: checkout.deliveryFee,
      ...(orderType === 'delivery' && extras?.deliveryFeeOverrideReason?.trim()
        ? { delivery_fee_override_reason: extras.deliveryFeeOverrideReason.trim() }
        : {}),
      delivery_address: orderType === 'delivery' ? extras?.deliveryAddress : undefined,
      delivery_phone: orderType === 'delivery' ? extras?.deliveryPhone : undefined,
      delivery_zone_id: orderType === 'delivery' ? (extras?.deliveryZoneId ?? null) : null,
      ...(orderType === 'delivery'
        ? {
            delivery_contract_version: 'delivery_pricing_v2' as const,
            delivery_collection_method: extras?.deliveryCollectionMethod ?? 'cashier',
          }
        : {}),
      service_charge: checkout.serviceCharge,
      payment_lines: isDriverCod
        ? null
        : splitLines
        ? buildCanonicalSplitPaymentLines(
          splitLines,
          get().financialAccounts,
          extras?.cashTarget ?? extras?.shiftVaultId,
        )
        : (() => {
            const line = buildCanonicalPaymentLine({
              accounts: get().financialAccounts,
              paymentMethod: effectivePaymentType,
              accountId: extras?.paymentAccountId,
              amount: effectiveSalePaid,
              shiftVaultId: extras?.shiftVaultId,
              cashTarget: extras?.cashTarget,
              reference: extras?.paymentReference,
            });
            return line ? [line] : null;
          })(),
      layaway_terms:
        effectivePaymentType === 'layaway' && extras?.layawayTerms && layawayPricing
          ? { ...extras.layawayTerms, base_total: layawayPricing.base_total }
          : null,
    };
    if (!useNetworkStore.getState().isOnline) {
      if (loyaltyPoints > 0) {
        return {
          ok: false,
          message: 'استبدال نقاط الولاء يحتاج اتصالاً مباشراً للتحقق من الرصيد وسعر التحويل. أعد الاتصال قبل إتمام البيع.',
        };
      }
      try {
        const user = useAuthStore.getState().user;
        const tenantSlug = useAuthStore.getState().tenantSlug;
        const branch = useBranchStore.getState().activeBranch;
        await saveOfflinePosOrder({
          payload,
          branchId,
          shiftId,
          cashierId: user?.id ?? null,
          ownerUserId: user?.id ?? null,
          ownerTenantSlug: tenantSlug,
          coupon: get().appliedCoupon?.coupon ?? null,
          couponDiscount: get().appliedCoupon?.discount,
          cartLines: cart,
          products: get().products.map((p) => ({ id: p.id, name: p.name, category_id: p.category_id ?? null })),
          branchName: branch?.name,
          cashierName: user?.name,
          catalogSettings: get().catalogSettings,
          serviceChargePolicySnapshot: get().serviceChargePolicySnapshot,
          priceDefiningOptionsVersion,
        });
        await get().refreshPendingOrders();
        get().clearCart();
        const warningSuffix = offlineRecipeWarning
          ? ` (تنبيه مخزون وصفة: ${offlineRecipeWarning.ingredientName} متاح ${offlineRecipeWarning.available} ومطلوب ${offlineRecipeWarning.required})`
          : '';
        return { ok: false, queued: true, message: `${OFFLINE_SAVE_MESSAGE}${warningSuffix}` };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : 'تعذر حفظ الطلب محلياً' };
      }
    }
    const finalizeOnlineSale = async (saleDataRaw: unknown, defaultMessage: string) => {
      const saleData = (saleDataRaw ?? {}) as import('@/types/api').Sale;
      const saleId = Number(saleData.id) || undefined;
      if (extras?.giftCard && saleId && extras.giftCard.amount > 0) {
        try {
          await giftCardsAPI.redeem(String(extras.giftCard.id), {
            amount: extras.giftCard.amount,
            sale_id: saleId,
            customer_id: get().selectedCustomer?.id ?? undefined,
          });
        } catch (err) {
          return {
            ok: false,
            message:
              err instanceof Error
                ? `تم إنشاء البيع #${saleId} لكن فشل خصم بطاقة الهدايا: ${err.message}`
                : `تم إنشاء البيع #${saleId} لكن فشل خصم بطاقة الهدايا`,
            saleId,
          };
        }
      }
      const tendered = cashTendered ?? salePaid;
      const change = tendered > saleTotal ? Math.round((tendered - saleTotal) * 100) / 100 : 0;
      const balance = paymentType === 'credit' ? Math.max(0, saleTotal - salePaid) : 0;
      const branch = useBranchStore.getState().activeBranch;
      const user = useAuthStore.getState().user;
      const printInput = {
        branchId,
        saleId,
        invoiceNumber: saleData.invoice_number ?? null,
        printSequence: saleData.print_sequence ?? null,
        cart,
        catalogSettings: get().catalogSettings,
        subtotal: checkout.gross,
        discount: checkout.invoiceDiscount,
        tax: checkout.tax,
        deliveryFee: checkout.deliveryFee,
        total: saleTotal,
        paid: salePaid,
        change,
        balance,
        paymentType,
        paymentBreakdown: splitLines
          ?.filter((r) => (parseFloat(r.amount) || 0) > 0)
          .map((r) => ({
            label: getPaymentPrintLabel(r.payment_method ?? 'cash'),
            amount: parseFloat(r.amount) || 0,
          })),
        couponCode: get().appliedCoupon?.coupon?.code ?? null,
        couponDiscount: checkout.couponDiscount,
        notes: notes ?? null,
        customerName: get().selectedCustomer?.name ?? null,
        orderType,
        tableName: extras?.tableName ?? null,
        products: get().products,
        categories: get().categories.map((c) => ({ id: c.id, name: c.name })),
      };
      const receiptPayload = buildOnlineReceiptPayload({
        branchId,
        branchName: branch?.name,
        cashierName: user?.name,
        customerName: printInput.customerName,
        saleId,
        invoiceNumber: printInput.invoiceNumber,
        printSequence: printInput.printSequence,
        cartLines: cart,
        products: get().products.map((p) => ({ id: p.id, name: p.name, category_id: p.category_id ?? null })),
        categories: printInput.categories,
        catalogSettings: printInput.catalogSettings,
        orderType,
        tableName: printInput.tableName,
        receipt: {
          subtotal: printInput.subtotal,
          discount: printInput.discount,
          tax: printInput.tax,
          deliveryFee: printInput.deliveryFee,
          total: printInput.total,
          paid: printInput.paid,
          change,
          balance,
          payment_type: paymentType,
          payment_breakdown: printInput.paymentBreakdown,
          coupon_code: printInput.couponCode,
          coupon_discount: printInput.couponDiscount,
          notes: printInput.notes,
        },
      });
      get().clearCart();
      schedulePostCheckoutPrint(printInput, extras?.onPrintComplete);
      void triggerBackgroundSync();
      return {
        ok: true,
        message: defaultMessage,
        saleId,
        receiptPayload,
      };
    };

    try {
      const settleTable = extras?.settleTable;
      if (settleTable?.tableId && orderType === 'dine_in') {
        let activeOrderId = settleTable.orderId ?? null;
        if (!activeOrderId) {
          try {
            const activeRes = await diningAPI.getActiveOrder(settleTable.tableId);
            activeOrderId = (activeRes.data as { id?: number | string } | undefined)?.id ?? null;
          } catch {
            activeOrderId = null;
          }
        }
        if (!activeOrderId) {
          return { ok: false, message: 'تعذر حفظ طلب الطاولة على الخادم قبل التحصيل. حاول مرة أخرى.' };
        }
        const settleRes = await diningAPI.settleOrder(settleTable.tableId, {
          client_op_id: clientUuid,
          price_defining_options_version: 1,
          payment_type: payload.payment_type,
          paid: effectiveSalePaid,
          ...(cashTendered !== undefined ? { cash_tendered: cashTendered } : {}),
          payment_lines: payload.payment_lines,
          customer_id: payload.customer_id,
          loyalty_points_redeemed: loyaltyPoints > 0 ? loyaltyPoints : undefined,
          loyalty_discount: checkout.loyaltyDiscount > 0 ? checkout.loyaltyDiscount : undefined,
          discount: checkout.invoiceDiscount,
          promotion_discount: checkout.promotionDiscount,
          coupon_id: allowCoupon ? (couponData?.coupon_id ?? null) : null,
          coupon_discount: checkout.couponDiscount,
          service_charge: checkout.serviceCharge,
          notes: payload.notes ?? undefined,
          layaway_terms: effectivePaymentType === 'layaway' ? (extras?.layawayTerms ?? null) : null,
          pos_register_id: posRegisterId,
          register_session_id: registerSessionId,
        });
        if (settleRes.status === 'success') {
          return await finalizeOnlineSale(
            settleRes.data,
            settleRes.message || 'تم تحصيل طلب الطاولة بنجاح',
          );
        }
        return { ok: false, message: settleRes.message || 'تعذر تحصيل طلب الطاولة' };
      }

      if (extras?.settlePendingTakeaway?.saleId) {
        const settlePendingRes = await pendingTakeawayAPI.settle(extras.settlePendingTakeaway.saleId, {
          client_op_id: clientUuid,
          expected_cart_revision: extras.settlePendingTakeaway.expectedCartRevision ?? null,
          expected_sale_updated_at: extras.settlePendingTakeaway.expectedSaleUpdatedAt ?? null,
          price_defining_options_version: 1,
          payment_type: payload.payment_type,
          paid: salePaid,
          ...(cashTendered !== undefined ? { cash_tendered: cashTendered } : {}),
          payment_lines: payload.payment_lines,
          customer_id: payload.customer_id,
          loyalty_points_redeemed: loyaltyPoints > 0 ? loyaltyPoints : undefined,
          loyalty_discount: checkout.loyaltyDiscount > 0 ? checkout.loyaltyDiscount : undefined,
          discount: checkout.invoiceDiscount,
          promotion_discount: checkout.promotionDiscount,
          coupon_id: allowCoupon ? (couponData?.coupon_id ?? null) : null,
          coupon_discount: checkout.couponDiscount,
          service_charge: checkout.serviceCharge,
          notes: payload.notes ?? undefined,
          pos_register_id: posRegisterId,
          register_session_id: registerSessionId,
          shift_id: shiftId,
        });
        if (settlePendingRes.status === 'success') {
          return await finalizeOnlineSale(
            settlePendingRes.data,
            settlePendingRes.message || 'تم تحصيل طلب التيك أواي المعلق',
          );
        }
        return { ok: false, message: settlePendingRes.message || 'تعذر تحصيل الطلب المعلق' };
      }

      const response = await posAPI.createSale(payload);
      if (response.status === 'success') {
        return await finalizeOnlineSale(
          response.data,
          response.message || 'تمت عملية البيع بنجاح',
        );
      }
      return { ok: false, message: response.message || 'لا يمكن تنفيذ هذه العملية حالياً' };
    } catch (error) {
      return { ok: false, message: normalizeApiError(error).message };
    }
  },

  refreshPendingOrders: async () => {
    const pendingOrders = await getPendingOrders();
    set({ pendingOrders });
  },

  resetSession: () => {
    catalogScopeRequests.invalidate();
    set({
      products: [],
      categories: [],
      customers: [],
      coupons: [],
      promotions: [],
      deliveryZones: [],
      deliveryZonesKnown: false,
      financialAccounts: [],
      salesChannels: [],
      salesChannelsEnabled: false,
      salesChannelCollectionModes: ['restaurant_collects'],
      selectedSalesChannelId: null,
      recipeIngredientBalances: {},
      recipeIngredientProducts: {},
      cart: [],
      selectedCustomer: null,
      loading: false,
      error: null,
      lastSyncedAt: null,
      serviceChargePolicySnapshot: null,
      pendingOrders: [],
      walletBalance: null,
      pointsBalance: null,
      appliedCoupon: null,
      catalogSettings: {},
      openShiftId: null,
      defaultWarehouseId: null,
    });
  },
}));

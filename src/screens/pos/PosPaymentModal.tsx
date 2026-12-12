import React, { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { tu } from '@/i18n/tu';
import { AppIcon } from '@/components/ui/AppIcon';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { AppText as Text } from '@/components/ui/AppText';
import { AppButton, AppDatePicker, AppInput, AppSelect } from '@/components/ui';
import type { Customer, FinancialAccount, PosCatalogSalesChannel, PosCheckoutPaymentType, SaleCustomerSnapshot } from '@/types/api';
import { computeLayawayPricing } from '@/utils/posTotals';
import { PosPaymentDeliverySection } from './PosPaymentDeliverySection';
import type { SplitLine } from './SplitPaymentSheet';
import {
  PosCollapsibleSection,
  PosPaymentMethodGrid,
  PosSheetSection,
  PosTotalHero,
  usePosSheetStyles,
} from '@/components/pos/posSheetUi';
import { useColors } from '@/hooks/useColors';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { money } from '@/utils/format';
import {
  availablePaymentAccounts,
  defaultPaymentAccount,
  resolvePosCashTarget,
  type PosCashTargetContext,
} from '@/utils/paymentAccounts';
import { selectMobilePaymentMethods, type MobilePaymentMethod } from '@/utils/paymentAvailability';

type CouponState = { coupon: { code: string }; discount: number } | null;

type GiftCardState = { id: number; code: string; balance: number; amount: number } | null;

const SPLIT_LINE_METHODS = new Set<SplitLine['payment_method']>([
  'cash', 'card', 'wallet', 'electronic_wallet', 'instapay', 'bank_transfer', 'payment_gateway',
]);

function isSplitLineMethod(method: MobilePaymentMethod): method is SplitLine['payment_method'] {
  return SPLIT_LINE_METHODS.has(method as SplitLine['payment_method']);
}

function InputRow({ children }: { children: ReactNode }) {
  return <View style={{ ...flexRow, gap: spacing.sm, alignItems: 'flex-start' }}>{children}</View>;
}

function InputCol({ children, flex = 1 }: { children: ReactNode; flex?: number }) {
  return <View style={{ flex, minWidth: 0 }}>{children}</View>;
}

type Props = {
  visible: boolean;
  onClose: () => void;
  amountDue: number;
  walletText: string | null;
  walletBalance: number | null;
  pointsBalance: number | null;
  loyaltyEgpPerPoint: number;
  loyaltyPointsInput: string;
  onLoyaltyPointsInputChange: (v: string) => void;
  loyaltyDiscount: number;
  loyaltyBlockedOffline?: boolean;
  hasCustomer: boolean;
  isOnline: boolean;
  paymentType: PosCheckoutPaymentType | '';
  onPaymentTypeChange: (v: PosCheckoutPaymentType | '') => void;
  paid: string;
  onPaidChange: (v: string) => void;
  allowManualDiscount: boolean;
  manualDiscount: string;
  manualDiscountPercent: string;
  onManualDiscountChange: (v: string) => void;
  onManualDiscountPercentChange: (v: string) => void;
  allowCoupons: boolean;
  couponCode: string;
  onCouponCodeChange: (v: string) => void;
  appliedCoupon: CouponState;
  onValidateCoupon: () => void;
  onRemoveCoupon: () => void;
  couponMessage: string | null;
  giftCardCode: string;
  onGiftCardCodeChange: (v: string) => void;
  onValidateGiftCard: () => void;
  onClearGiftCard: () => void;
  appliedGiftCard: GiftCardState;
  giftCardMessage: string | null;
  notes: string;
  onNotesChange: (v: string) => void;
  checkoutMessage: string | null;
  selectedTableName?: string | null;
  customerName?: string | null;
  customers: Customer[];
  selectedCustomer: Customer | null;
  onSelectCustomer: (customer: Customer | null) => void;
  branchId?: string | null;
  shiftVaultId?: string | null;
  registerMode?: string | null;
  sessionDrawerAccountId?: string | null;
  hasActiveRegisterSession?: boolean;
  hasOpenShift: boolean;
  branchSettings?: Record<string, unknown> | null;
  onCustomerCreated: (customer: Customer) => void;
  financialAccounts: FinancialAccount[];
  paymentAccountId: string;
  onPaymentAccountIdChange: (id: string) => void;
  paymentReference?: string;
  onPaymentReferenceChange?: (reference: string) => void;
  settlingPendingTakeawayLabel?: string | null;
  splitLines: SplitLine[];
  onSplitLinesChange: (lines: SplitLine[]) => void;
  onConfirm: () => void;
  loading?: boolean;
  subtotal: number;
  discount: number;
  totalBeforeLoyalty: number;
  promotionDiscount?: number;
  tax?: number;
  serviceCharge?: number;
  deliveryFeeSummary?: number;
  loyaltyPointsRedeemed?: number;
  layawayTermMonths: string;
  onLayawayTermMonthsChange: (v: string) => void;
  layawayMarkupPercent: string;
  onLayawayMarkupPercentChange: (v: string) => void;
  layawayFirstDueDate: string;
  onLayawayFirstDueDateChange: (v: string) => void;
  needsDelivery: boolean;
  onNeedsDeliveryChange: (v: boolean) => void;
  deliveryZones: { id: string; name: string; delivery_fee: number | string; branch_id?: string | null }[];
  deliveryZonesKnown?: boolean;
  deliveryZoneId: string;
  onDeliveryZoneChange: (v: string) => void;
  deliveryAddress: string;
  onDeliveryAddressChange: (v: string) => void;
  deliveryPhone: string;
  onDeliveryPhoneChange: (v: string) => void;
  deliveryFee: number;
  customerAddressId?: string | null;
  onCustomerAddressIdChange?: (id: string | null) => void;
  offlineCustomerSnapshot?: SaleCustomerSnapshot | null;
  onOfflineCustomerSnapshotChange?: (snapshot: SaleCustomerSnapshot | null) => void;
  manualDeliveryFee?: string;
  onManualDeliveryFeeChange?: (v: string) => void;
  deliveryFeeOverrideReason?: string;
  onDeliveryFeeOverrideReasonChange?: (v: string) => void;
  deliveryCollectionMethod?: 'cashier' | 'driver';
  onDeliveryCollectionMethodChange?: (v: 'cashier' | 'driver') => void;
  salesChannelsEnabled?: boolean;
  salesChannels?: PosCatalogSalesChannel[];
  selectedSalesChannelId?: string | null;
  onSelectedSalesChannelChange?: (id: string | null) => void;
  externalOrderReference?: string;
  onExternalOrderReferenceChange?: (v: string) => void;
  manualDiscountCapPercent?: number | null;
  maxInvoiceManualDiscount?: number | null;
};

export function PosPaymentModal({
  visible,
  onClose,
  amountDue,
  walletText,
  walletBalance,
  pointsBalance,
  loyaltyEgpPerPoint,
  loyaltyPointsInput,
  onLoyaltyPointsInputChange,
  loyaltyDiscount,
  loyaltyBlockedOffline,
  hasCustomer,
  isOnline,
  paymentType,
  onPaymentTypeChange,
  paid,
  onPaidChange,
  allowManualDiscount,
  manualDiscount,
  manualDiscountPercent,
  onManualDiscountChange,
  onManualDiscountPercentChange,
  allowCoupons,
  couponCode,
  onCouponCodeChange,
  appliedCoupon,
  onValidateCoupon,
  onRemoveCoupon,
  couponMessage,
  giftCardCode,
  onGiftCardCodeChange,
  onValidateGiftCard,
  onClearGiftCard,
  appliedGiftCard,
  giftCardMessage,
  notes,
  onNotesChange,
  checkoutMessage,
  selectedTableName,
  customerName,
  customers,
  selectedCustomer,
  onSelectCustomer,
  branchId,
  shiftVaultId,
  registerMode = 'legacy_shared_drawer',
  sessionDrawerAccountId = null,
  hasActiveRegisterSession = false,
  hasOpenShift,
  branchSettings,
  onCustomerCreated,
  financialAccounts,
  paymentAccountId,
  onPaymentAccountIdChange,
  paymentReference = '',
  onPaymentReferenceChange,
  settlingPendingTakeawayLabel = null,
  splitLines,
  onSplitLinesChange,
  onConfirm,
  loading,
  subtotal,
  discount,
  totalBeforeLoyalty,
  promotionDiscount = 0,
  tax = 0,
  serviceCharge = 0,
  deliveryFeeSummary = 0,
  loyaltyPointsRedeemed = 0,
  layawayTermMonths,
  onLayawayTermMonthsChange,
  layawayMarkupPercent,
  onLayawayMarkupPercentChange,
  layawayFirstDueDate,
  onLayawayFirstDueDateChange,
  needsDelivery,
  onNeedsDeliveryChange,
  deliveryZones,
  deliveryZonesKnown = true,
  deliveryZoneId,
  onDeliveryZoneChange,
  deliveryAddress,
  onDeliveryAddressChange,
  deliveryPhone,
  onDeliveryPhoneChange,
  deliveryFee,
  customerAddressId = null,
  onCustomerAddressIdChange,
  offlineCustomerSnapshot = null,
  onOfflineCustomerSnapshotChange,
  manualDeliveryFee = '',
  onManualDeliveryFeeChange,
  deliveryFeeOverrideReason = '',
  onDeliveryFeeOverrideReasonChange,
  deliveryCollectionMethod = 'cashier',
  onDeliveryCollectionMethodChange,
  salesChannelsEnabled = false,
  salesChannels = [],
  selectedSalesChannelId = null,
  onSelectedSalesChannelChange,
  externalOrderReference = '',
  onExternalOrderReferenceChange,
  manualDiscountCapPercent = null,
  maxInvoiceManualDiscount = null,
}: Props) {
  const c = useColors();
  const s = usePosSheetStyles();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const edgeInset = width >= 600 ? spacing.md : 0;
  const modalWidth = width - edgeInset * 2;
  const isLandscape = width > height;
  const isWideLayout = width >= 768;
  const useStackFooter = !isWideLayout || isLandscape;
  const androidNavFallback = Platform.OS === 'android' ? 20 : 0;
  const footerSafeBottom = Math.max(insets.bottom, androidNavFallback) + spacing.md;
  const cashTarget = useMemo<PosCashTargetContext>(() => resolvePosCashTarget({
    registerMode,
    shiftVaultId,
    sessionDrawerAccountId,
    hasActiveRegisterSession,
  }), [registerMode, shiftVaultId, sessionDrawerAccountId, hasActiveRegisterSession]);
  const accountForMethod = useCallback(
    (method: string) => defaultPaymentAccount(financialAccounts, method, cashTarget),
    [financialAccounts, cashTarget],
  );
  const accountsForMethod = useCallback(
    (method: string) => availablePaymentAccounts(financialAccounts, method, cashTarget),
    [financialAccounts, cashTarget],
  );
  const accountsEmpty = financialAccounts.length === 0;
  const isDriverCod = needsDelivery && deliveryCollectionMethod === 'driver';
  const selectedChannel = useMemo(
    () => (selectedSalesChannelId ? salesChannels.find((ch) => ch.id === selectedSalesChannelId) ?? null : null),
    [salesChannels, selectedSalesChannelId],
  );
  const platformManagedDelivery = Boolean(selectedChannel) && needsDelivery && selectedChannel?.delivery_responsibility !== 'restaurant';

  const paymentAvailability = useMemo(() => selectMobilePaymentMethods({
    branchId,
    branchSettings,
    financialAccounts,
    cashTarget,
    hasOpenShift,
    hasActiveRegisterSession,
    selectedCustomer,
    walletBalance,
    amountDue,
    online: isOnline,
    driverCod: isDriverCod,
    settlingPendingTakeaway: Boolean(settlingPendingTakeawayLabel),
    canUsePosGiftCard: false,
  }), [branchId, branchSettings, financialAccounts, cashTarget, hasOpenShift, hasActiveRegisterSession, selectedCustomer, walletBalance, amountDue, isOnline, isDriverCod, settlingPendingTakeawayLabel]);
  const orderScrollRef = useRef<ScrollView>(null);
  const combinedScrollRef = useRef<ScrollView>(null);
  const deliveryScrollY = useRef(0);

  useEffect(() => {
    if (!visible || isDriverCod || !paymentType || paymentAvailability.availableMethods.includes(paymentType)) return;
    onPaymentTypeChange('');
    onPaidChange('0');
    onPaymentAccountIdChange('');
    onSplitLinesChange([]);
  }, [visible, isDriverCod, paymentType, paymentAvailability.availableMethods, onPaymentTypeChange, onPaidChange, onPaymentAccountIdChange, onSplitLinesChange]);

  useEffect(() => {
    if (!visible || !needsDelivery) return;
    const timer = setTimeout(() => {
      const scrollRef = isWideLayout ? orderScrollRef : combinedScrollRef;
      scrollRef.current?.scrollTo({ y: Math.max(0, deliveryScrollY.current - 12), animated: true });
    }, 220);
    return () => clearTimeout(timer);
  }, [visible, needsDelivery, isWideLayout]);

  useEffect(() => {
    if (!visible || paymentType !== 'split') return;
    if (splitLines.length >= 2) return;
    const methods = paymentAvailability.availableMethods.filter(isSplitLineMethod);
    if (methods.length < 2) return;
    onSplitLinesChange(methods.slice(0, 2).map((method) => ({
      payment_method: method,
      financial_account_id: method === 'wallet' ? '' : accountForMethod(method)?.id ?? '',
      amount: '',
    })));
  }, [visible, paymentType, accountForMethod, splitLines.length, onSplitLinesChange, paymentAvailability.availableMethods]);

  useEffect(() => {
    if (!visible || paymentType !== 'split') return;
    const methods = paymentAvailability.availableMethods.filter(isSplitLineMethod);
    if (!splitLines.some((line) => !methods.includes(line.payment_method))) return;
    onSplitLinesChange(methods.length >= 2 ? methods.slice(0, 2).map((method) => ({
      payment_method: method,
      financial_account_id: method === 'wallet' ? '' : accountForMethod(method)?.id ?? '',
      amount: '',
    })) : []);
  }, [visible, paymentType, splitLines, paymentAvailability.availableMethods, onSplitLinesChange, accountForMethod]);

  useEffect(() => {
    if (!visible || paymentType === 'split' || paymentType === 'wallet' || paymentType === 'credit' || paymentType === 'layaway' || paymentType === 'gift_card') return;
    if (!paymentAccountId || !accountsForMethod(paymentType).some((account) => account.id === paymentAccountId)) {
      onPaymentAccountIdChange(accountForMethod(paymentType)?.id ?? '');
    }
  }, [visible, paymentType, accountForMethod, accountsForMethod, paymentAccountId, onPaymentAccountIdChange]);

  const splitTotalPaid = splitLines.reduce((sum, l) => sum + (parseFloat(l.amount) || 0), 0);
  const splitMismatch = Math.abs(splitTotalPaid - amountDue) > 0.02;
  const activeSplitLines = splitLines.filter((l) => (parseFloat(l.amount) || 0) > 0);

  const updateSplitLine = (index: number, field: keyof SplitLine, value: string) => {
    onSplitLinesChange(splitLines.map((l, i) => {
      if (i !== index) return l;
      if (field === 'payment_method') {
        const method = value as typeof l.payment_method;
        return { ...l, payment_method: method, financial_account_id: method === 'wallet' ? '' : accountForMethod(method)?.id ?? '' };
      }
      return { ...l, [field]: value };
    }));
  };

  const addSplitLine = () => {
    const available = paymentAvailability.availableMethods.filter(isSplitLineMethod);
    const method = available.find((candidate) => !splitLines.some((line) => line.payment_method === candidate)) ?? available[0] ?? 'cash';
    onSplitLinesChange([
      ...splitLines,
      { payment_method: method, financial_account_id: method === 'wallet' ? '' : accountForMethod(method)?.id ?? '', amount: '' },
    ]);
  };

  const removeSplitLine = (index: number) => {
    onSplitLinesChange(splitLines.filter((_, i) => i !== index));
  };
  const local = useMemo(
    () =>
      StyleSheet.create({
        couponRow: { ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
        couponApplied: { ...textStart, flex: 1, fontFamily: fonts.bold, fontSize: typography.small, color: c.success },
        msg: { ...textStart, fontSize: typography.small, fontFamily: fonts.medium, color: c.textMuted },
        hint: { ...textStart, fontSize: typography.tiny, color: c.textCaption, fontFamily: fonts.regular },
      }),
    [c],
  );

  const loyaltyPointsNum = useMemo(() => {
    const n = parseInt(loyaltyPointsInput, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [loyaltyPointsInput]);

  const allPaymentOptions = useMemo(() => {
    const base: {
      key: string;
      label: string;
      icon?: string;
      brandTile?: { backgroundColor: string; textColor: string; title: string };
    }[] = [
      { key: 'cash', label: 'نقدي', icon: 'payments' },
      { key: 'card', label: 'بطاقة', icon: 'credit-card' },
      {
        key: 'electronic_wallet',
        label: 'محافظ إلكترونية',
        brandTile: { backgroundColor: c.paymentVisaBg, textColor: c.onPrimary, title: 'محافظ\nإلكترونية' },
      },
      {
        key: 'instapay',
        label: 'إنستا باي',
        brandTile: { backgroundColor: c.paymentInstapayFg, textColor: c.onPrimary, title: 'InstaPay' },
      },
      { key: 'bank_transfer', label: 'تحويل بنكي', icon: 'account-balance' },
      { key: 'payment_gateway', label: 'بوابة دفع — تسجيل يدوي', icon: 'language' },
      { key: 'wallet', label: 'محفظة العميل', icon: 'account-balance-wallet' },
      { key: 'credit', label: 'آجل', icon: 'schedule' },
      { key: 'layaway', label: 'تقسيط', icon: 'event' },
      { key: 'split', label: 'دفع مقسم', icon: 'call-split' },
      { key: 'gift_card', label: 'بطاقة هدايا', icon: 'card-giftcard' },
    ];
    return base.map((opt) => ({
      key: opt.key,
      label: opt.label,
      icon: opt.icon,
      brandTile: opt.brandTile,
    }));
  }, [c.onPrimary, c.paymentInstapayFg, c.paymentVisaBg]);
  const paymentOptions = useMemo(
    () => allPaymentOptions.filter((option) => paymentAvailability.availableMethods.includes(option.key as MobilePaymentMethod)),
    [allPaymentOptions, paymentAvailability.availableMethods],
  );

  const cashDue = useMemo(() => {
    if (paymentType === 'gift_card' && appliedGiftCard) {
      return Math.max(0, amountDue - appliedGiftCard.amount);
    }
    return amountDue;
  }, [amountDue, paymentType, appliedGiftCard]);

  const layawayFinalTotal = useMemo(() => {
    const markup = parseFloat(layawayMarkupPercent) || 0;
    const baseTotal = Math.max(0, Math.round((subtotal - discount + tax) * 100) / 100);
    return computeLayawayPricing({
      baseTotal,
      markupPercent: markup,
      deliveryFee: deliveryFeeSummary,
      loyaltyDiscount,
      serviceCharge,
    }).total;
  }, [subtotal, discount, tax, deliveryFeeSummary, loyaltyDiscount, serviceCharge, layawayMarkupPercent]);

  const layawayDownPayment = Number(paid) || 0;
  const layawayRemaining = Math.max(0, layawayFinalTotal - layawayDownPayment);

  const splitHasInvalidAccount = activeSplitLines.some(
    (line) => line.payment_method !== 'wallet'
      && !accountsForMethod(line.payment_method).some((account) => account.id === line.financial_account_id),
  );
  const requiresAccount = ['cash', 'card', 'electronic_wallet', 'instapay', 'bank_transfer', 'payment_gateway'].includes(paymentType);
  const isElectronicMethod = ['card', 'electronic_wallet', 'instapay', 'bank_transfer', 'payment_gateway'].includes(paymentType);

  useEffect(() => {
    if (!visible || !isElectronicMethod) return;
    const normalizedDue = Math.max(0, Math.round(cashDue * 100) / 100);
    if (Math.abs((Number(paid) || 0) - normalizedDue) > 0.009 || paid.trim() === '') {
      onPaidChange(String(normalizedDue));
    }
  }, [visible, isElectronicMethod, cashDue, paid, onPaidChange]);
  const cashUnderpaid =
    paymentType === 'cash' && paid.trim() !== '' && (Number(paid) || 0) + 0.01 < cashDue;
  const electronicMismatch =
    isElectronicMethod && paid.trim() !== '' && Math.abs((Number(paid) || 0) - cashDue) > 0.02;
  const hasDeliveryCustomer = hasCustomer || Boolean(offlineCustomerSnapshot?.phone?.trim());
  const deliveryZoneMissing =
    needsDelivery &&
    !platformManagedDelivery &&
    (!deliveryZonesKnown || (deliveryZones.length > 0 && !deliveryZoneId));
  const deliveryFieldsMissing =
    needsDelivery &&
    !platformManagedDelivery &&
    (!hasDeliveryCustomer ||
      !deliveryAddress.trim() ||
      !(deliveryPhone.trim() || selectedCustomer?.phone || offlineCustomerSnapshot?.phone) ||
      deliveryZoneMissing);
  const salesChannelRefMissing = Boolean(
    selectedChannel?.requires_external_reference && !externalOrderReference.trim(),
  );

  const loyaltyCapTotal = amountDue + loyaltyDiscount;
  const loyaltyError =
    loyaltyPointsNum > 0 && !hasCustomer
      ? 'يجب اختيار عميل لاستبدال النقاط'
      : loyaltyPointsNum > 0 && pointsBalance != null && loyaltyPointsNum > pointsBalance
        ? 'النقاط أكثر من الرصيد المتاح'
        : loyaltyPointsNum > 0 && loyaltyDiscount > loyaltyCapTotal + 0.01
          ? 'خصم النقاط أكبر من المبلغ المستحق'
          : null;

  const confirmDisabled = isDriverCod
    ? Boolean(loyaltyError) || deliveryFieldsMissing || salesChannelRefMissing
    : Boolean(loyaltyError) ||
      salesChannelRefMissing ||
      !paymentType || !paymentAvailability.availableMethods.includes(paymentType) ||
      cashUnderpaid ||
      electronicMismatch ||
      (paymentType === 'split' && (activeSplitLines.length < 2 || splitMismatch || accountsEmpty || splitHasInvalidAccount)) ||
      (requiresAccount && !paymentAccountId) ||
      (paymentType === 'wallet' && (walletBalance == null || walletBalance < cashDue)) ||
      ((paymentType === 'electronic_wallet' || paymentType === 'instapay') && !isOnline) ||
      (paymentType === 'gift_card' && !isOnline) ||
      (paymentType === 'gift_card' && !appliedGiftCard) ||
      (paymentType === 'gift_card' &&
        appliedGiftCard &&
        cashDue > 0.01 &&
        (Number(paid) || 0) < cashDue - 0.01) ||
      (paymentType === 'credit' && !hasCustomer) ||
      (paymentType === 'layaway' && (!hasCustomer || !isOnline)) ||
      (paymentType === 'layaway' && (parseInt(layawayTermMonths, 10) || 0) < 1) ||
      (paymentType === 'layaway' && !layawayFirstDueDate.trim()) ||
      (paymentType === 'layaway' && layawayDownPayment > layawayFinalTotal + 0.01) ||
      deliveryFieldsMissing;

  const showPaidField =
    !isDriverCod &&
    ((paymentType !== 'split' && paymentType !== 'gift_card' && paymentType !== 'layaway') ||
      (paymentType === 'gift_card' && cashDue > 0.01));

  const couponDiscount = appliedCoupon?.discount ?? 0;
  const grandTotal = Math.max(0, totalBeforeLoyalty - loyaltyDiscount);
  const giftAmount = paymentType === 'gift_card' && appliedGiftCard ? appliedGiftCard.amount : 0;
  const paidAmount = Number(paid) || 0;
  const cashChange = paymentType === 'cash' ? Math.max(0, paidAmount - cashDue) : 0;
  const paymentTypeLabel = isDriverCod
    ? 'تحصيل مع المندوب (COD)'
    : (paymentOptions.find((option) => option.key === paymentType)?.label ?? 'الدفع');

  const modalStyles = useMemo(
    () =>
      StyleSheet.create({
        headerBar: {
          flexShrink: 0,
          ...flexRow,
          alignItems: 'center',
          gap: spacing.md,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm + 2,
          paddingBottom: spacing.sm + 2,
          borderTopLeftRadius: radius.xl,
          borderTopRightRadius: radius.xl,
          borderBottomWidth: 1,
          borderBottomColor: c.borderSubtle,
          backgroundColor: c.surface,
          overflow: 'hidden',
        },
        headerText: { flex: 1, minWidth: 0, gap: spacing.xs },
        headerIcon: {
          width: 40,
          height: 40,
          borderRadius: radius.md,
          backgroundColor: c.surfaceMuted,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          alignItems: 'center',
          justifyContent: 'center',
        },
        headerTitle: {
          ...textStart,
          fontSize: isWideLayout ? typography.pageTitle : typography.sectionTitle,
          lineHeight: isWideLayout ? 32 : 24,
          fontFamily: fonts.extraBold,
          fontWeight: '800',
          color: c.text,
        },
        headerSubtitle: {
          ...textStart,
          fontSize: typography.small,
          lineHeight: 18,
          fontFamily: fonts.medium,
          color: c.textMuted,
        },
        closeBtn: {
          width: 40,
          height: 40,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          backgroundColor: c.surface,
          alignItems: 'center',
          justifyContent: 'center',
        },
        body: { flex: 1, minHeight: 0, overflow: 'hidden' },
        bodyRow: { flex: 1, minHeight: 0, ...flexRow, alignItems: 'stretch' },
        asideCol: {
          width: isWideLayout ? Math.min(420, modalWidth * 0.44) : undefined,
          flex: isWideLayout ? 0 : undefined,
          minHeight: 0,
          borderStartWidth: isWideLayout ? 1 : 0,
          borderStartColor: c.borderSubtle,
        },
        mainCol: { flex: 1, minWidth: 0, minHeight: 0 },
        scroll: { flex: 1, minHeight: 0 },
        scrollContent: { padding: spacing.md, gap: spacing.sm + 2, paddingBottom: spacing.lg },
        footer: {
          flexShrink: 0,
          zIndex: 2,
          gap: spacing.xs + 2,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm + 2,
          paddingBottom: footerSafeBottom,
          borderTopWidth: 1,
          borderTopColor: c.borderSubtle,
          backgroundColor: c.surface,
        },
        footerErrorBanner: { marginBottom: spacing.xs },
        footerRow: { ...flexRow, gap: spacing.sm, alignItems: 'stretch' },
        footerStack: { gap: spacing.sm },
        confirmBtn: { flex: 2, minWidth: 0, minHeight: 56 },
        closeFooterBtn: { flex: 1, minWidth: 0, minHeight: 48 },
      }),
    [c, modalWidth, isWideLayout, footerSafeBottom],
  );

  const paymentAside = (
    <>
      <PosTotalHero
        label={isDriverCod ? 'المبلغ المطلوب تحصيله مع المندوب (COD)' : 'المبلغ المطلوب تحصيله'}
        amount={money(amountDue)}
        hint={isDriverCod ? 'يُسجّل كعهدة على المندوب عند تسليم الطلب' : 'القيمة النهائية بعد الخصومات'}
      />
      {isDriverCod ? (
        <View
          style={{
            padding: spacing.md,
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: c.primarySoftBorder,
            backgroundColor: c.primarySoftMuted,
            gap: spacing.xs,
          }}
        >
          <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.small, color: c.primary }}>
            الدفع عند الاستلام مع المندوب (COD)
          </Text>
          <Text style={{ ...textStart, fontFamily: fonts.medium, fontSize: typography.tiny, color: c.textMuted }}>
            لن يتم خصم نقد من درج الكاشير الآن (المدفوع عند الكاشير = 0.00). يتم تحصيل {money(amountDue)} مع المندوب وتسويتها لاحقاً من شاشة تسويات المندوبين.
          </Text>
        </View>
      ) : (
        <>
          <PosPaymentMethodGrid
            value={paymentType === 'gift_card' ? 'gift_card' : paymentType}
            options={paymentOptions}
            onChange={(k) => onPaymentTypeChange(k as PosCheckoutPaymentType)}
          />
          {paymentOptions.length === 0 ? (
            <Text style={s.errorText}>لا توجد طريقة دفع متاحة لهذا الفرع والعملية. تحقق من سياسة الفرع والوردية والحسابات.</Text>
          ) : null}
        </>
      )}
      {!isDriverCod && requiresAccount ? (
        <View style={s.sectionCard}>
          {accountsForMethod(paymentType).length === 0 ? (
            <Text style={s.errorText}>لا يوجد حساب نشط متاح لهذه الطريقة في الفرع الحالي.</Text>
          ) : (
            <AppSelect
              label="الحساب المالي"
              value={paymentAccountId}
              onChange={onPaymentAccountIdChange}
              options={accountsForMethod(paymentType).map((account) => ({
                label: [account.name, account.provider_name, account.masked_identifier].filter(Boolean).join(' · '),
                value: account.id,
              }))}
            />
          )}
          {isElectronicMethod && onPaymentReferenceChange ? (
            <AppInput
              label="رقم المرجع / الموافقة (اختياري)"
              value={paymentReference}
              onChangeText={onPaymentReferenceChange}
              placeholder="مثال: RRN / رقم العملية"
              maxLength={255}
            />
          ) : null}
        </View>
      ) : null}
      {paymentType === 'split' ? (
        <View style={s.sectionCard}>
          {accountsEmpty ? (
            <Text style={s.errorText}>لا توجد حسابات دفع متاحة للدفع المقسم.</Text>
          ) : (
            <>
              <View style={s.splitMeter}>
                <View style={s.meterBox}>
                  <Text style={[s.meterValue, s.meterDue]}>{money(amountDue)}</Text>
                  <Text style={s.meterLabel}>المستحق</Text>
                </View>
                <View style={s.meterBox}>
                  <Text style={[s.meterValue, s.meterPaid]}>{money(splitTotalPaid)}</Text>
                  <Text style={s.meterLabel}>المدفوع</Text>
                </View>
                <View style={s.meterBox}>
                  <Text style={[s.meterValue, s.meterRemain]}>{money(Math.max(0, amountDue - splitTotalPaid))}</Text>
                  <Text style={s.meterLabel}>المتبقي</Text>
                </View>
              </View>
              {splitMismatch && splitTotalPaid > 0 ? (
                <View style={s.errorBanner}>
                  <Text style={s.errorText}>فرق: {money(amountDue - splitTotalPaid)} — عدّل المبالغ</Text>
                </View>
              ) : null}
              <View style={{ gap: spacing.xs + 2 }}>
                {splitLines.map((item, index) => (
                  <View key={index} style={s.lineCard}>
                    <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center' }]}>
                      <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.small, color: c.text }}>
                        خط دفع {index + 1}
                      </Text>
                      {splitLines.length > 2 ? (
                        <Pressable onPress={() => removeSplitLine(index)} hitSlop={8}>
                          <AppIcon name="delete-outline" size={18} color={c.danger} />
                        </Pressable>
                      ) : null}
                    </View>
                    <InputRow>
                      <InputCol flex={1.15}>
                        <AppSelect
                          label="الطريقة"
                          value={item.payment_method}
                          onChange={(v) => updateSplitLine(index, 'payment_method', v)}
                          options={paymentOptions
                            .filter((option) => ['cash', 'card', 'electronic_wallet', 'instapay', 'bank_transfer', 'payment_gateway', 'wallet'].includes(option.key))
                            .map((option) => ({ label: option.label, value: option.key }))}
                        />
                      </InputCol>
                      <InputCol flex={0.9}>
                        <AppInput
                          label="المبلغ"
                          keyboardType="decimal-pad"
                          value={item.amount}
                          onChangeText={(v) => updateSplitLine(index, 'amount', v)}
                          placeholder="0.00"
                        />
                      </InputCol>
                    </InputRow>
                    {['card', 'electronic_wallet', 'instapay', 'bank_transfer', 'payment_gateway'].includes(item.payment_method) ? (
                      <AppInput
                        label="رقم المرجع (اختياري)"
                        value={item.reference ?? ''}
                        onChangeText={(v) => updateSplitLine(index, 'reference', v)}
                        placeholder="مرجع العملية"
                        maxLength={255}
                      />
                    ) : null}
                    {item.payment_method !== 'wallet' ? (
                      <AppSelect
                        label="حساب الدفع"
                        value={item.financial_account_id}
                        onChange={(v) => updateSplitLine(index, 'financial_account_id', v)}
                        options={accountsForMethod(item.payment_method).map((account) => ({
                          label: [account.name, account.provider_name, account.masked_identifier].filter(Boolean).join(' · '),
                          value: account.id,
                        }))}
                      />
                    ) : null}
                  </View>
                ))}
              </View>
              <AppButton title="إضافة خط دفع" variant="secondary" size="sm" onPress={addSplitLine} fullWidth />
            </>
          )}
        </View>
      ) : null}
      {walletText ? (
        <View style={s.walletBanner}>
          <Text style={s.walletText}>{walletText}</Text>
        </View>
      ) : null}
      {hasCustomer || showPaidField ? (
        <View style={s.sectionCard}>
          <InputRow>
            {hasCustomer ? (
              <InputCol>
                {loyaltyBlockedOffline ? (
                  <Text style={local.hint}>استبدال النقاط يحتاج اتصالاً بالخادم.</Text>
                ) : (
                  <>
                    <AppInput
                      label="نقاط الولاء"
                      keyboardType="number-pad"
                      value={loyaltyPointsInput}
                      onChangeText={onLoyaltyPointsInputChange}
                      placeholder="0"
                    />
                    {loyaltyDiscount > 0 ? (
                      <Text style={local.couponApplied}>خصم: -{money(loyaltyDiscount)}</Text>
                    ) : null}
                    {loyaltyError ? <Text style={s.errorText}>{loyaltyError}</Text> : null}
                  </>
                )}
              </InputCol>
            ) : null}
            {showPaidField ? (
              <InputCol>
                <AppInput
                  label={paymentType === 'gift_card' ? 'المدفوع (الباقي)' : 'المدفوع'}
                  keyboardType="numeric"
                  value={paid}
                  onChangeText={onPaidChange}
                  placeholder="0.00"
                />
              </InputCol>
            ) : null}
          </InputRow>
          {hasCustomer && !loyaltyBlockedOffline ? (
            <Text style={local.hint}>
              الرصيد: {pointsBalance ?? 0} نقطة — سعر النقطة: {money(loyaltyEgpPerPoint)}
            </Text>
          ) : null}
          {paymentType === 'cash' ? (
            <>
              <View style={[flexRow, { flexWrap: 'wrap', gap: spacing.xs }]}>
                {Array.from(
                  new Set([
                    Math.round(cashDue * 100) / 100,
                    ...[50, 100, 200, 500].filter((note) => note >= cashDue),
                    Math.ceil(cashDue / 10) * 10,
                    Math.ceil(cashDue / 50) * 50,
                  ]),
                )
                  .filter((val) => Number.isFinite(val) && val >= cashDue)
                  .sort((a, b) => a - b)
                  .slice(0, 5)
                  .map((preset) => {
                    const active = Math.abs((Number(paid) || 0) - preset) < 0.01;
                    return (
                      <Pressable
                        key={String(preset)}
                        onPress={() => onPaidChange(String(preset))}
                        style={{
                          paddingHorizontal: spacing.sm,
                          paddingVertical: 6,
                          borderRadius: radius.control,
                          borderWidth: 1,
                          borderColor: active ? c.primary : c.border,
                          backgroundColor: active ? c.softPrimary : c.surface,
                        }}
                        accessibilityRole="button"
                      >
                        <Text
                          style={{
                            fontSize: typography.caption,
                            fontFamily: fonts.bold,
                            color: active ? c.primary : c.text,
                          }}
                        >
                          {Math.abs(preset - cashDue) < 0.01 ? `المضبوط (${money(preset)})` : money(preset)}
                        </Text>
                      </Pressable>
                    );
                  })}
              </View>
              {paidAmount > 0 ? (
                <Text
                  style={[
                    local.hint,
                    cashUnderpaid
                      ? { color: c.danger, fontFamily: fonts.bold }
                      : cashChange > 0
                        ? { color: c.success, fontFamily: fonts.bold }
                        : undefined,
                  ]}
                >
                  {cashUnderpaid
                    ? `المدفوع أقل من المستحق بمقدار: ${money(cashDue - paidAmount)}`
                    : cashChange > 0
                      ? `الباقي للعميل: ${money(cashChange)}`
                      : `المبلغ مطابق للمستحق: ${money(cashDue)}`}
                </Text>
              ) : null}
            </>
          ) : null}
          {electronicMismatch ? (
            <Text style={[local.hint, { color: c.danger, fontFamily: fonts.bold }]}>
              مبلغ الدفع الإلكتروني يجب أن يساوي المستحق ({money(cashDue)})
            </Text>
          ) : null}
        </View>
      ) : null}
    </>
  );

  const manualOnlyDiscount = Math.max(
    0,
    Math.round((discount - promotionDiscount - couponDiscount) * 100) / 100,
  );

  const summaryContent = (
    <>
      <View style={s.summaryRow}>
        <Text style={s.summaryLabel}>المجموع الفرعي</Text>
        <Text style={s.summaryValue}>{money(subtotal)}</Text>
      </View>
      {promotionDiscount > 0 ? (
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>عروض</Text>
          <Text style={[s.summaryValue, s.summaryDiscount]}>-{money(promotionDiscount)}</Text>
        </View>
      ) : null}
      {manualOnlyDiscount > 0 ? (
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>خصم</Text>
          <Text style={[s.summaryValue, s.summaryDiscount]}>-{money(manualOnlyDiscount)}</Text>
        </View>
      ) : null}
      {couponDiscount > 0 && appliedCoupon ? (
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>كوبون ({appliedCoupon.coupon.code})</Text>
          <Text style={[s.summaryValue, s.summaryDiscount]}>-{money(couponDiscount)}</Text>
        </View>
      ) : null}
      {tax > 0 ? (
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>الضريبة</Text>
          <Text style={s.summaryValue}>{money(tax)}</Text>
        </View>
      ) : null}
      {serviceCharge > 0 ? (
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>رسوم الخدمة</Text>
          <Text style={s.summaryValue}>{money(serviceCharge)}</Text>
        </View>
      ) : null}
      {deliveryFeeSummary > 0 ? (
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>رسوم التوصيل</Text>
          <Text style={s.summaryValue}>{money(deliveryFeeSummary)}</Text>
        </View>
      ) : null}
      {loyaltyDiscount > 0 ? (
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>نقاط ولاء ({loyaltyPointsRedeemed})</Text>
          <Text style={[s.summaryValue, s.summaryDiscount]}>-{money(loyaltyDiscount)}</Text>
        </View>
      ) : null}
      {giftAmount > 0 && appliedGiftCard ? (
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>بطاقة هدايا ({appliedGiftCard.code})</Text>
          <Text style={[s.summaryValue, s.summaryDiscount]}>-{money(giftAmount)}</Text>
        </View>
      ) : null}
      <View style={s.divider} />
      <View style={s.summaryRow}>
        <Text style={[s.summaryLabel, { color: c.text, fontFamily: fonts.bold }]}>الإجمالي</Text>
        <Text style={[s.summaryValue, { fontSize: 18, color: c.primary }]}>{money(grandTotal)}</Text>
      </View>
      {customerName || selectedTableName ? (
        <Text style={local.msg}>
          {[customerName ? `العميل: ${customerName}` : 'بيع بدون عميل', selectedTableName ? `الطاولة: ${selectedTableName}` : null]
            .filter(Boolean)
            .join(' • ')}
        </Text>
      ) : null}
    </>
  );

  const customerDeliveryPanel = (
    <View
      onLayout={(event) => {
        deliveryScrollY.current = event.nativeEvent.layout.y;
      }}
    >
      <PosPaymentDeliverySection
        active={visible}
        isOnline={isOnline}
        branchId={branchId}
        customers={customers}
        selectedCustomer={selectedCustomer}
        onSelectCustomer={onSelectCustomer}
        onCustomerCreated={onCustomerCreated}
        needsDelivery={needsDelivery}
        deliveryZones={deliveryZones}
        deliveryZonesKnown={deliveryZonesKnown}
        platformManagedDelivery={platformManagedDelivery}
        deliveryZoneId={deliveryZoneId}
        onDeliveryZoneChange={onDeliveryZoneChange}
        deliveryAddress={deliveryAddress}
        onDeliveryAddressChange={onDeliveryAddressChange}
        deliveryPhone={deliveryPhone}
        onDeliveryPhoneChange={onDeliveryPhoneChange}
        deliveryFee={deliveryFee}
        customerAddressId={customerAddressId}
        onCustomerAddressIdChange={onCustomerAddressIdChange}
        offlineCustomerSnapshot={offlineCustomerSnapshot}
        onOfflineCustomerSnapshotChange={onOfflineCustomerSnapshotChange}
        manualDeliveryFee={manualDeliveryFee}
        onManualDeliveryFeeChange={onManualDeliveryFeeChange}
        deliveryFeeOverrideReason={deliveryFeeOverrideReason}
        onDeliveryFeeOverrideReasonChange={onDeliveryFeeOverrideReasonChange}
        deliveryCollectionMethod={deliveryCollectionMethod}
        onDeliveryCollectionMethodChange={onDeliveryCollectionMethodChange}
        customerOnly={!!selectedTableName}
        needsDeliveryValue={needsDelivery}
        onNeedsDeliveryChange={onNeedsDeliveryChange}
      />
    </View>
  );

  const formMain = (
    <View style={s.root}>
        {selectedTableName ? (
          <PosSheetSection label="الطاولة">
            <Text style={local.msg}>صالة — {selectedTableName}</Text>
          </PosSheetSection>
        ) : null}

        {salesChannelsEnabled && salesChannels.length > 0 && onSelectedSalesChannelChange ? (
          <PosSheetSection label="قناة البيع">
            <AppSelect
              label="القناة"
              value={selectedSalesChannelId ?? ''}
              onChange={(v) => onSelectedSalesChannelChange(v || null)}
              options={[
                { label: 'بيع مباشر (الفرع)', value: '' },
                ...salesChannels.map((ch) => ({ label: ch.name, value: ch.id })),
              ]}
            />
            {selectedChannel ? (
              <AppInput
                label={selectedChannel.requires_external_reference ? 'رقم الطلب الخارجي *' : 'رقم الطلب الخارجي (اختياري)'}
                value={externalOrderReference}
                onChangeText={(v) => onExternalOrderReferenceChange?.(v)}
                placeholder="مثال: TLB-994021"
                maxLength={120}
              />
            ) : null}
            {salesChannelRefMissing ? (
              <Text style={s.errorText}>رقم الطلب الخارجي مطلوب لهذه القناة.</Text>
            ) : null}
          </PosSheetSection>
        ) : null}

        {paymentType === 'credit' || paymentType === 'layaway' ? customerDeliveryPanel : null}

        {paymentType === 'wallet' && walletBalance == null ? (
          <View style={s.errorBanner}>
            <Text style={s.errorText}>تعذر التحقق من رصيد المحفظة.</Text>
          </View>
        ) : null}

        {paymentType === 'wallet' && walletBalance !== null && walletBalance < cashDue ? (
          <View style={s.errorBanner}>
            <Text style={s.errorText}>رصيد المحفظة غير كافٍ ({money(walletBalance)})</Text>
          </View>
        ) : null}

        {paymentType === 'gift_card' ? (
          <PosSheetSection label="بطاقة الهدايا">
            {!isOnline ? (
              <Text style={s.errorText}>الدفع ببطاقة الهدايا يحتاج اتصالاً بالخادم للتحقق من الرصيد.</Text>
            ) : !appliedGiftCard ? (
              <>
                <InputRow>
                  <InputCol flex={2}>
                    <AppInput
                      label="كود البطاقة"
                      value={giftCardCode}
                      onChangeText={onGiftCardCodeChange}
                      placeholder="أدخل الكود"
                    />
                  </InputCol>
                  <InputCol>
                    <View style={{ paddingTop: 22 }}>
                      <AppButton
                        title="تحقق"
                        variant="secondary"
                        onPress={onValidateGiftCard}
                        disabled={!giftCardCode.trim()}
                        size="sm"
                        fullWidth
                      />
                    </View>
                  </InputCol>
                </InputRow>
              </>
            ) : (
              <View style={local.couponRow}>
                <Text style={local.couponApplied}>
                  {appliedGiftCard.code}: رصيد {money(appliedGiftCard.balance)} — يُخصم {money(appliedGiftCard.amount)}
                </Text>
                <AppButton title="إزالة" variant="ghost" onPress={onClearGiftCard} size="sm" />
              </View>
            )}
            {giftCardMessage ? <Text style={local.msg}>{giftCardMessage}</Text> : null}
            {appliedGiftCard && cashDue > 0.01 ? (
              <Text style={local.hint}>المتبقي نقداً/بطاقة: {money(cashDue)}</Text>
            ) : null}
          </PosSheetSection>
        ) : null}

        {paymentType === 'layaway' ? (
          <PosSheetSection label="شروط التقسيط">
            {!isOnline ? (
              <Text style={s.errorText}>بيع التقسيط يحتاج اتصالاً بالخادم.</Text>
            ) : !hasCustomer ? (
              <Text style={s.errorText}>يجب اختيار عميل قبل التقسيط.</Text>
            ) : (
              <>
                <InputRow>
                  <InputCol>
                    <AppInput
                      label="عدد الأقساط *"
                      keyboardType="number-pad"
                      value={layawayTermMonths}
                      onChangeText={onLayawayTermMonthsChange}
                      placeholder="12"
                    />
                  </InputCol>
                  <InputCol>
                    <AppInput
                      label="نسبة الزيادة %"
                      keyboardType="numeric"
                      value={layawayMarkupPercent}
                      onChangeText={onLayawayMarkupPercentChange}
                      placeholder="0"
                    />
                  </InputCol>
                </InputRow>
                <InputRow>
                  <InputCol>
                    <AppDatePicker
                      label="تاريخ أول قسط"
                      value={layawayFirstDueDate}
                      onChange={onLayawayFirstDueDateChange}
                      minimumDate={new Date()}
                      required
                    />
                  </InputCol>
                  <InputCol>
                    <AppInput
                      label="الدفعة المقدمة *"
                      keyboardType="numeric"
                      value={paid}
                      onChangeText={onPaidChange}
                      placeholder="0.00"
                    />
                  </InputCol>
                </InputRow>
                <Text style={local.hint}>
                  الإجمالي بعد الزيادة: {money(layawayFinalTotal)} — المتبقي: {money(layawayRemaining)}
                </Text>
              </>
            )}
          </PosSheetSection>
        ) : null}

        {paymentType !== 'credit' && paymentType !== 'layaway' ? customerDeliveryPanel : null}

        <PosCollapsibleSection
          label="ملخص المبالغ"
          summary={`الإجمالي: ${money(grandTotal)}`}
          defaultOpen={!isWideLayout}
        >
          {summaryContent}
        </PosCollapsibleSection>

        {allowManualDiscount || allowCoupons ? (
          <PosSheetSection label="خصومات وكوبونات">
            {allowManualDiscount ? (
              <>
                <InputRow>
                  <InputCol>
                    <AppInput
                      label="خصم %"
                      keyboardType="decimal-pad"
                      value={manualDiscountPercent}
                      onChangeText={onManualDiscountPercentChange}
                      placeholder="0"
                    />
                  </InputCol>
                  <InputCol>
                    <AppInput
                      label="خصم مبلغ"
                      keyboardType="decimal-pad"
                      value={manualDiscount}
                      onChangeText={onManualDiscountChange}
                      placeholder="0.00"
                    />
                  </InputCol>
                </InputRow>
                {manualDiscountCapPercent != null ? (
                  <Text style={local.hint}>
                    سقف الخصم اليدوي للفرع: {manualDiscountCapPercent}%{maxInvoiceManualDiscount != null ? ` (المتاح للفاتورة: ${money(maxInvoiceManualDiscount)})` : ''}
                  </Text>
                ) : null}
              </>
            ) : null}
            {allowCoupons ? (
              !appliedCoupon ? (
                <>
                  <InputRow>
                    <InputCol flex={2}>
                      <AppInput
                        label="كود الكوبون"
                        value={couponCode}
                        onChangeText={onCouponCodeChange}
                        placeholder="أدخل الكود"
                      />
                    </InputCol>
                    <InputCol>
                      <View style={{ paddingTop: 22 }}>
                        <AppButton
                          title="تحقق"
                          variant="secondary"
                          onPress={onValidateCoupon}
                          disabled={!couponCode.trim()}
                          size="sm"
                          fullWidth
                        />
                      </View>
                    </InputCol>
                  </InputRow>
                  {!isOnline ? (
                    <Text style={local.hint}>بدون اتصال: يُتحقق من الكوبون محلياً.</Text>
                  ) : null}
                </>
              ) : (
                <View style={local.couponRow}>
                  <Text style={local.couponApplied}>
                    {appliedCoupon.coupon.code}: -{money(appliedCoupon.discount)}
                  </Text>
                  <AppButton title="إزالة" variant="ghost" onPress={onRemoveCoupon} size="sm" />
                </View>
              )
            ) : null}
            {couponMessage ? <Text style={local.msg}>{couponMessage}</Text> : null}
          </PosSheetSection>
        ) : null}

        <PosSheetSection label="ملاحظات">
          <AppInput label="ملاحظات الطلب" value={notes} onChangeText={onNotesChange} multiline />
        </PosSheetSection>

    </View>
  );

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      size={width >= 600 ? 'wide' : 'form'}
      horizontalPadding={0}
      bottomPadding={0}
      scrollable={false}
      fillHeight
      headerContent={(
        <View style={modalStyles.headerBar}>
          <View style={modalStyles.headerIcon}>
            <AppIcon name="payments" size={22} color={c.accent} weight="duotone" />
          </View>
          <View style={modalStyles.headerText}>
            <Text style={modalStyles.headerTitle} numberOfLines={1}>
              {settlingPendingTakeawayLabel ? `تحصيل ${settlingPendingTakeawayLabel}` : 'إتمام البيع'}
            </Text>
            <Text style={modalStyles.headerSubtitle} numberOfLines={2}>
              {settlingPendingTakeawayLabel
                ? 'تحصيل طلب تيك أواي معلق وإغلاق ذمته'
                : 'اختر طريقة الدفع ثم أكّد العملية'}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={modalStyles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel={tu('إغلاق')}
          >
            <AppIcon name="close" size={20} color={c.text} />
          </Pressable>
        </View>
      )}
      footer={(
        <View style={modalStyles.footer}>
          {checkoutMessage ? (
            <View style={[s.warningBanner, modalStyles.footerErrorBanner]}>
              <Text style={s.warningText}>{checkoutMessage}</Text>
            </View>
          ) : null}
          {useStackFooter ? (
            <View style={modalStyles.footerStack}>
              <AppButton
                title={`تحصيل ${money(amountDue)} · ${paymentTypeLabel}`}
                onPress={onConfirm}
                loading={loading}
                disabled={confirmDisabled || !!loyaltyError}
                size="xl"
                fullWidth
              />
            </View>
          ) : (
            <View style={modalStyles.footerRow}>
              <AppButton
                title="إغلاق"
                variant="secondary"
                onPress={onClose}
                style={modalStyles.closeFooterBtn}
                size="lg"
              />
              <AppButton
                title={`تحصيل ${money(amountDue)} · ${paymentTypeLabel}`}
                onPress={onConfirm}
                loading={loading}
                disabled={confirmDisabled || !!loyaltyError}
                style={modalStyles.confirmBtn}
                size="xl"
              />
            </View>
          )}
        </View>
      )}
    >
      <View style={modalStyles.body}>
        {isWideLayout ? (
          <View style={modalStyles.bodyRow}>
            <ScrollView
              ref={orderScrollRef}
              style={[modalStyles.scroll, modalStyles.mainCol]}
              contentContainerStyle={modalStyles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
              bounces={false}
            >
              {formMain}
            </ScrollView>
            <ScrollView
              style={[modalStyles.scroll, modalStyles.asideCol]}
              contentContainerStyle={modalStyles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
              bounces={false}
            >
              {paymentAside}
            </ScrollView>
          </View>
        ) : (
          <ScrollView
            ref={combinedScrollRef}
            style={modalStyles.scroll}
            contentContainerStyle={modalStyles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
            bounces={false}
          >
            {paymentAside}
            {formMain}
          </ScrollView>
        )}
      </View>
    </AppBottomSheet>
  );
}

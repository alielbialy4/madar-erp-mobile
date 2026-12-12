import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
import { customersAPI } from '@/api/customers';
import type { Customer, FinancialAccount, PosCatalogSalesChannel, PosCheckoutPaymentType, SaleCustomerSnapshot } from '@/types/api';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { computeLayawayPricing } from '@/utils/posTotals';
import { PosCustomerPickerTrigger } from './PosCustomerPickerTrigger';
import { PosPaymentDeliverySection } from './PosPaymentDeliverySection';
import type { SplitLine } from './SplitPaymentSheet';
import {
  PosCollapsibleSection,
  PosPaymentMethodGrid,
  PosSheetSection,
  usePosSheetStyles,
} from '@/components/pos/posSheetUi';
import { useColors } from '@/hooks/useColors';
import { flexRow, textLtr, textStart } from '@/constants/layout';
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
  itemCount?: number;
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
  itemCount,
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
  const { width } = useWindowDimensions();
  const edgeInset = width >= 600 ? spacing.md : 0;
  const modalWidth = width - edgeInset * 2;
  const isWideLayout = width >= 768;
  const isCompactPhone = width < 600;
  const useStackFooter = !isWideLayout;
  const androidNavFallback = Platform.OS === 'android' ? 20 : 0;
  const footerSafeBottom = Math.max(insets.bottom, androidNavFallback) + spacing.sm;

  const [inlineQuickAddOpen, setInlineQuickAddOpen] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustPhone, setQuickCustPhone] = useState('');
  const [quickCustSaving, setQuickCustSaving] = useState(false);
  const [quickCustError, setQuickCustError] = useState<string | null>(null);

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
    }, 200);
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

  const handleNonDeliveryQuickCreate = async () => {
    const name = quickCustName.trim();
    const phone = quickCustPhone.trim();
    if (!name || !phone) {
      setQuickCustError('الاسم ورقم الهاتف مطلوبان');
      return;
    }
    setQuickCustSaving(true);
    setQuickCustError(null);
    try {
      const response = await customersAPI.quickCreateForPos({
        name,
        phone,
        branch_id: branchId ?? undefined,
      });
      const data = extractData<Customer | { customer?: Customer }>(response as never);
      const created = data && typeof data === 'object' && 'customer' in data ? data.customer : (data as Customer);
      if (!created?.id) throw new Error('تعذر إنشاء العميل');
      onCustomerCreated(created);
      onSelectCustomer(created);
      setInlineQuickAddOpen(false);
      setQuickCustName('');
      setQuickCustPhone('');
    } catch (err) {
      setQuickCustError(normalizeApiError(err).message);
    } finally {
      setQuickCustSaving(false);
    }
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

  const allPaymentOptions = useMemo(() => [
    { key: 'cash', label: 'نقدي', icon: 'payments' },
    { key: 'card', label: 'بطاقة', icon: 'credit-card' },
    { key: 'electronic_wallet', label: 'محافظ إلكترونية', icon: 'account-balance-wallet' },
    { key: 'instapay', label: 'إنستا باي', icon: 'bolt' },
    { key: 'bank_transfer', label: 'تحويل بنكي', icon: 'account-balance' },
    { key: 'payment_gateway', label: 'بوابة دفع', icon: 'language' },
    { key: 'split', label: 'دفع مقسم', icon: 'call-split' },
    { key: 'wallet', label: 'محفظة العميل', icon: 'wallet' },
    { key: 'credit', label: 'آجل', icon: 'schedule' },
    { key: 'layaway', label: 'تقسيط', icon: 'event' },
    { key: 'gift_card', label: 'بطاقة هدايا', icon: 'card-giftcard' },
  ], []);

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
  const cashEmpty = paymentType === 'cash' && paid.trim() === '';
  const electronicMismatch =
    isElectronicMethod && paid.trim() !== '' && Math.abs((Number(paid) || 0) - cashDue) > 0.02;
  const hasDeliveryCustomer = hasCustomer || Boolean(offlineCustomerSnapshot?.phone?.trim());
  const effectiveDeliveryPhone = (deliveryPhone.trim() || selectedCustomer?.phone || offlineCustomerSnapshot?.phone || '').trim();
  const deliveryZoneMissing =
    needsDelivery &&
    !platformManagedDelivery &&
    (!deliveryZonesKnown || (deliveryZones.length > 0 && !deliveryZoneId));
  const deliveryFieldsMissing =
    needsDelivery &&
    !platformManagedDelivery &&
    (!hasDeliveryCustomer ||
      !deliveryAddress.trim() ||
      !effectiveDeliveryPhone ||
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

  const confirmBlockerReason = useMemo(() => {
    if (loyaltyError) return loyaltyError;
    if (salesChannelRefMissing) return 'أدخل رقم الطلب الخارجي المطلوب لهذه القناة.';
    if (!isDriverCod && (!paymentType || !paymentAvailability.availableMethods.includes(paymentType))) {
      return 'اختر طريقة الدفع لإتمام العملية.';
    }
    if (!isDriverCod && requiresAccount && !paymentAccountId) {
      return 'لا يوجد حساب مالي نشط متاح لهذه الطريقة.';
    }
    if (!isDriverCod && (cashUnderpaid || cashEmpty)) {
      return `المبلغ المدفوع أقل من المستحق (${money(cashDue)})`;
    }
    if (!isDriverCod && electronicMismatch) {
      return `مبلغ الدفع الإلكتروني يجب أن يساوي ${money(cashDue)}`;
    }
    if (!isDriverCod && paymentType === 'split') {
      if (activeSplitLines.length < 2) return 'الدفع المقسم يتطلب سطري دفع بمبالغ أكبر من صفر.';
      if (splitMismatch) return `فرق توزيع الدفع المقسم: ${money(Math.abs(amountDue - splitTotalPaid))}`;
      if (accountsEmpty || splitHasInvalidAccount) return 'حدد الحسابات المالية لكل سطر في الدفع المقسم.';
    }
    if (!isDriverCod && paymentType === 'wallet' && (walletBalance == null || walletBalance < cashDue)) {
      return 'اختر عميلاً برصيد محفظة كافٍ لتغطية المستحق.';
    }
    if (!isDriverCod && (paymentType === 'credit' || paymentType === 'layaway') && !hasCustomer) {
      return 'يجب اختيار عميل لعمليات الآجل أو التقسيط.';
    }
    if (deliveryFieldsMissing) {
      const missingParts: string[] = [];
      if (!hasDeliveryCustomer) missingParts.push('العميل');
      if (!deliveryAddress.trim()) missingParts.push('العنوان');
      if (!effectiveDeliveryPhone) missingParts.push('هاتف التوصيل');
      if (deliveryZoneMissing) missingParts.push('منطقة التوصيل');
      return `لإتمام التوصيل أكمل: ${missingParts.join('، ')}`;
    }
    return null;
  }, [
    accountsEmpty,
    activeSplitLines.length,
    amountDue,
    cashDue,
    cashEmpty,
    cashUnderpaid,
    deliveryAddress,
    deliveryFieldsMissing,
    deliveryZoneMissing,
    effectiveDeliveryPhone,
    electronicMismatch,
    hasCustomer,
    hasDeliveryCustomer,
    isDriverCod,
    loyaltyError,
    paymentAccountId,
    paymentAvailability.availableMethods,
    paymentType,
    requiresAccount,
    salesChannelRefMissing,
    splitHasInvalidAccount,
    splitMismatch,
    splitTotalPaid,
    walletBalance,
  ]);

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
  const headerDisplayDue = !isDriverCod && paymentType === 'layaway' ? layawayFinalTotal : amountDue;
  const giftAmount = paymentType === 'gift_card' && appliedGiftCard ? appliedGiftCard.amount : 0;
  const paidAmount = Number(paid) || 0;
  const cashChange = paymentType === 'cash' ? Math.max(0, paidAmount - cashDue) : 0;
  const cashApplied = paymentType === 'cash' ? Math.min(paidAmount, cashDue) : Math.min(paidAmount, cashDue);
  const cashShortfall = paymentType === 'cash' ? Math.max(0, cashDue - paidAmount) : 0;
  const paymentTypeLabel = isDriverCod
    ? 'تحصيل مع المندوب (COD)'
    : (paymentOptions.find((option) => option.key === paymentType)?.label ?? 'الدفع');
  const customerRequiredByMethod = paymentType === 'credit' || paymentType === 'layaway' || paymentType === 'wallet';

  const modalStyles = useMemo(
    () =>
      StyleSheet.create({
        headerBar: {
          flexShrink: 0,
          gap: spacing.xs,
          paddingHorizontal: isWideLayout ? spacing.lg : spacing.md,
          paddingTop: spacing.md,
          paddingBottom: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: c.surfaceSignatureBorder,
          backgroundColor: c.surfaceSignature,
        },
        headerTopRow: {
          ...flexRow,
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.md,
        },
        headerIdentity: {
          flex: 1,
          minWidth: 0,
          ...flexRow,
          alignItems: 'center',
          gap: spacing.sm + 2,
        },
        headerIcon: {
          width: 40,
          height: 40,
          borderRadius: radius.control,
          backgroundColor: c.surfaceHeaderControlBg,
          borderWidth: 1,
          borderColor: c.surfaceSignatureBorder,
          alignItems: 'center',
          justifyContent: 'center',
        },
        headerTitle: {
          ...textStart,
          fontSize: isWideLayout ? typography.h4 : typography.cardTitle,
          fontFamily: fonts.extraBold,
          fontWeight: '800',
          color: c.surfaceSignatureFg,
        },
        headerSubtitle: {
          ...textStart,
          fontSize: typography.small,
          fontFamily: fonts.medium,
          color: c.surfaceSignatureMuted,
        },
        headerEndGroup: {
          ...flexRow,
          alignItems: 'center',
          gap: spacing.md,
          flexShrink: 0,
        },
        headerDueBox: {
          alignItems: 'flex-end',
          gap: 1,
        },
        headerDueLabel: {
          fontSize: typography.tiny,
          fontFamily: fonts.medium,
          color: c.surfaceNavyMutedFg,
        },
        headerDueValue: {
          fontSize: isWideLayout ? typography.h3 : typography.h4,
          fontFamily: fonts.extraBold,
          fontWeight: '800',
          color: c.surfaceSignatureFg,
          fontVariant: ['tabular-nums'],
          ...textLtr,
        },
        compactDueBanner: {
          ...flexRow,
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs + 2,
          borderRadius: radius.control,
          backgroundColor: c.surfaceNavy,
          borderWidth: 1,
          borderColor: c.surfaceNavyBorder,
        },
        closeBtn: {
          width: 38,
          height: 38,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: c.surfaceSignatureBorder,
          backgroundColor: c.surfaceHeaderControlBg,
          alignItems: 'center',
          justifyContent: 'center',
        },
        body: { flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: c.surface },
        bodyRow: { flex: 1, minHeight: 0, ...flexRow, alignItems: 'stretch' },
        mainCol: { flex: 1.35, minWidth: 0, minHeight: 0, backgroundColor: c.surface },
        asideCol: {
          width: isWideLayout ? Math.min(370, Math.max(310, modalWidth * 0.37)) : undefined,
          flexShrink: 0,
          minHeight: 0,
          backgroundColor: c.canvas,
          borderStartWidth: isWideLayout ? 1 : 0,
          borderStartColor: c.border,
        },
        scroll: { flex: 1, minHeight: 0 },
        scrollContent: {
          padding: isWideLayout ? spacing.lg : spacing.md,
          gap: spacing.md,
          paddingBottom: spacing.xl,
        },
        asideScrollContent: {
          padding: spacing.md,
          gap: spacing.md,
          paddingBottom: spacing.xl,
        },
        footer: {
          flexShrink: 0,
          zIndex: 2,
          gap: spacing.xs + 2,
          paddingHorizontal: isWideLayout ? spacing.lg : spacing.md,
          paddingTop: spacing.sm + 2,
          paddingBottom: footerSafeBottom,
          borderTopWidth: 1,
          borderTopColor: c.border,
          backgroundColor: c.canvas,
        },
        footerErrorBanner: { marginBottom: spacing.xs },
        blockerPill: {
          ...flexRow,
          alignItems: 'center',
          gap: spacing.xs,
          paddingHorizontal: spacing.sm + 2,
          paddingVertical: spacing.xs + 2,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: c.softWarningBorder,
          backgroundColor: c.softWarning,
        },
        blockerText: {
          ...textStart,
          flex: 1,
          fontSize: typography.small,
          fontFamily: fonts.bold,
          color: c.warning,
        },
        footerRow: {
          ...flexRow,
          justifyContent: 'space-between',
          gap: spacing.md,
          alignItems: 'center',
        },
        footerStack: { gap: spacing.xs },
        confirmBtn: { minWidth: 240, flexGrow: 1, maxWidth: 420 },
        closeFooterBtn: { minWidth: 112 },
        cardSurface: {
          backgroundColor: c.surface,
          borderRadius: radius.card,
          borderWidth: 1,
          borderColor: c.border,
          padding: spacing.md,
          gap: spacing.sm,
        },
        miniStatRow: {
          ...flexRow,
          gap: spacing.sm,
        },
        miniStatCell: {
          flex: 1,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          backgroundColor: c.surfaceMuted,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs + 2,
          alignItems: 'center',
          gap: 2,
        },
        statusPanelNeutral: {
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surfaceMuted,
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.md,
          alignItems: 'center',
          gap: 2,
        },
        statusPanelSuccess: {
          borderRadius: radius.control,
          borderWidth: 1.5,
          borderColor: c.softSuccessBorder,
          backgroundColor: c.softSuccess,
          paddingVertical: spacing.sm + 2,
          paddingHorizontal: spacing.md,
          alignItems: 'center',
          gap: 3,
        },
        statusPanelWarning: {
          borderRadius: radius.control,
          borderWidth: 1.5,
          borderColor: c.softWarningBorder,
          backgroundColor: c.softWarning,
          paddingVertical: spacing.sm + 2,
          paddingHorizontal: spacing.md,
          alignItems: 'center',
          gap: 3,
        },
      }),
    [c, modalWidth, isWideLayout, footerSafeBottom],
  );

  /* ── Customer Card (Non-Delivery, Sidebar on Wide matching Web PaymentModal line 1827) ── */
  const nonDeliveryCustomerCard = !needsDelivery ? (
    <View style={modalStyles.cardSurface}>
      <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
          <AppIcon name="person" size={16} color={c.primary} weight="duotone" />
          <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.small, color: c.text }}>
            العميل
          </Text>
        </View>
        {customerRequiredByMethod && !hasCustomer ? (
          <Text style={{ fontSize: typography.tiny, fontFamily: fonts.bold, color: c.warning }}>
            مطلوب لهذه الطريقة
          </Text>
        ) : null}
      </View>

      <View style={{ ...flexRow, gap: spacing.xs, alignItems: 'stretch' }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <PosCustomerPickerTrigger
            customers={customers}
            selectedCustomer={selectedCustomer}
            onSelectCustomer={onSelectCustomer}
            onQuickAdd={() => setInlineQuickAddOpen(true)}
          />
        </View>
        {isOnline ? (
          <Pressable
            onPress={() => setInlineQuickAddOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel="إضافة عميل جديد"
            style={{
              width: 50,
              minHeight: 52,
              borderRadius: radius.xl,
              backgroundColor: c.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon name={inlineQuickAddOpen ? 'close' : 'person-add-alt-1'} size={20} color={c.primaryForeground} weight="bold" />
          </Pressable>
        ) : null}
      </View>

      {inlineQuickAddOpen ? (
        <View
          style={{
            gap: spacing.xs + 2,
            padding: spacing.sm + 2,
            borderRadius: radius.control,
            borderWidth: 1,
            borderColor: c.softPrimaryBorder,
            backgroundColor: c.surfaceMuted,
          }}
        >
          <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.small, color: c.primary }}>
            إضافة عميل سريع
          </Text>
          <AppInput label="الاسم *" value={quickCustName} onChangeText={setQuickCustName} placeholder="اسم العميل" />
          <AppInput
            label="الهاتف *"
            value={quickCustPhone}
            onChangeText={setQuickCustPhone}
            placeholder="01xxxxxxxxx"
            keyboardType="phone-pad"
          />
          {quickCustError ? <Text style={s.errorText}>{quickCustError}</Text> : null}
          <View style={{ ...flexRow, gap: spacing.xs }}>
            <AppButton
              title="حفظ واختيار"
              size="sm"
              loading={quickCustSaving}
              onPress={() => void handleNonDeliveryQuickCreate()}
              style={{ flex: 1 }}
            />
            <AppButton
              title="إلغاء"
              size="sm"
              variant="secondary"
              onPress={() => {
                setInlineQuickAddOpen(false);
                setQuickCustError(null);
              }}
            />
          </View>
        </View>
      ) : null}

      {hasCustomer && (walletBalance != null || pointsBalance != null) ? (
        <View style={{ gap: 2 }}>
          {walletBalance != null ? (
            <Text style={local.hint}>رصيد المحفظة: {money(walletBalance)}</Text>
          ) : null}
          {pointsBalance != null ? (
            <Text style={local.hint}>
              نقاط الولاء: {pointsBalance} نقطة · قيمة النقطة: {money(loyaltyEgpPerPoint)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  ) : null;

  /* ── Loyalty Points Card (shown when customer selected, matching Web line 1948) ── */
  const loyaltyCard = hasCustomer ? (
    <View style={modalStyles.cardSurface}>
      <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.small, color: c.text }}>
        استبدال نقاط الولاء
      </Text>
      {loyaltyBlockedOffline ? (
        <Text style={local.hint}>استبدال النقاط يحتاج اتصالاً بالخادم.</Text>
      ) : (
        <>
          <InputRow>
            <InputCol>
              <AppInput
                label="النقاط المستخدمة"
                keyboardType="number-pad"
                value={loyaltyPointsInput}
                onChangeText={onLoyaltyPointsInputChange}
                placeholder="0"
              />
            </InputCol>
            <InputCol>
              <AppInput
                label="قيمة الخصم"
                value={loyaltyDiscount > 0 ? `-${money(loyaltyDiscount)}` : money(0)}
                editable={false}
              />
            </InputCol>
          </InputRow>
          <Text style={local.hint}>
            الرصيد المتاح: {pointsBalance ?? 0} نقطة — النقاط لا تُسحب من خزنة النقدية
          </Text>
          {loyaltyError ? <Text style={s.errorText}>{loyaltyError}</Text> : null}
        </>
      )}
    </View>
  ) : null;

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
          <Text style={s.summaryLabel}>خصم يدوي</Text>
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
        <Text style={[s.summaryLabel, { color: c.text, fontFamily: fonts.bold }]}>الإجمالي النهائي</Text>
        <Text style={[s.summaryValue, { fontSize: 18, color: c.primary }]}>{money(grandTotal)}</Text>
      </View>
    </>
  );

  /* ── Payment Methods & Tender Workspace (Main Column matching Web lines 1301–1822) ── */
  const paymentWorkspaceSection = (
    <View style={modalStyles.cardSurface}>
      {isDriverCod ? (
        <View
          style={{
            padding: spacing.md,
            borderRadius: radius.control,
            borderWidth: 1,
            borderColor: c.softPrimaryBorder,
            backgroundColor: c.softPrimary,
            gap: spacing.xs,
          }}
        >
          <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.body, color: c.primary }}>
            الدفع عند الاستلام مع المندوب (COD)
          </Text>
          <Text style={{ ...textStart, fontFamily: fonts.medium, fontSize: typography.small, color: c.textSecondary }}>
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

          {requiresAccount ? (
            <View style={{ gap: spacing.xs + 2, borderTopWidth: 1, borderTopColor: c.borderSubtle, paddingTop: spacing.sm }}>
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

          {showPaidField ? (
            <View style={{ gap: spacing.sm, borderTopWidth: 1, borderTopColor: c.borderSubtle, paddingTop: spacing.sm }}>
              <AppInput
                label={
                  paymentType === 'cash'
                    ? 'المبلغ المستلم نقداً'
                    : paymentType === 'gift_card'
                      ? 'المدفوع (الباقي)'
                      : 'المبلغ المدفوع'
                }
                keyboardType="numeric"
                numeric
                value={paid}
                onChangeText={onPaidChange}
                placeholder="0.00"
                style={{ textAlign: 'center', fontSize: typography.h3, fontFamily: fonts.extraBold }}
              />

              {paymentType === 'cash' ? (
                <>
                  <View style={modalStyles.miniStatRow}>
                    <View style={modalStyles.miniStatCell}>
                      <Text style={local.hint}>المطلوب</Text>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.small, color: c.text }}>
                        {money(cashDue)}
                      </Text>
                    </View>
                    <View style={modalStyles.miniStatCell}>
                      <Text style={local.hint}>المحتسب للفاتورة</Text>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.small, color: c.text }}>
                        {money(cashApplied)}
                      </Text>
                    </View>
                  </View>

                  {cashShortfall > 0.009 || cashEmpty ? (
                    <View style={modalStyles.statusPanelWarning}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.small, color: c.warning }}>
                        المتبقي للتحصيل
                      </Text>
                      <Text style={{ fontFamily: fonts.extraBold, fontSize: typography.h3, color: c.warning }}>
                        {money(cashEmpty ? cashDue : cashShortfall)}
                      </Text>
                    </View>
                  ) : cashChange > 0.009 ? (
                    <View style={modalStyles.statusPanelSuccess}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.small, color: c.success }}>
                        الباقي للعميل
                      </Text>
                      <Text style={{ fontFamily: fonts.extraBold, fontSize: typography.h2, color: c.success }}>
                        {money(cashChange)}
                      </Text>
                      <Text style={{ fontSize: typography.tiny, color: c.success, fontFamily: fonts.medium }}>
                        يُرد للعميل من الدرج عند تأكيد البيع
                      </Text>
                    </View>
                  ) : (
                    <View style={modalStyles.statusPanelNeutral}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.small, color: c.text }}>
                        المبلغ مضبوط — مطابق للمستحق
                      </Text>
                      <Text style={{ fontFamily: fonts.bold, fontSize: typography.body, color: c.textMuted }}>
                        {money(0)}
                      </Text>
                    </View>
                  )}

                  <View style={[flexRow, { flexWrap: 'wrap', gap: spacing.xs }]}>
                    {Array.from(
                      new Set([
                        Math.round(cashDue * 100) / 100,
                        ...[50, 100, 200, 500, 1000].filter((note) => note >= cashDue),
                        Math.ceil(cashDue / 10) * 10,
                        Math.ceil(cashDue / 50) * 50,
                      ]),
                    )
                      .filter((val) => Number.isFinite(val) && val >= cashDue)
                      .sort((a, b) => a - b)
                      .slice(0, 6)
                      .map((preset) => {
                        const active = Math.abs((Number(paid) || 0) - preset) < 0.01;
                        return (
                          <Pressable
                            key={String(preset)}
                            onPress={() => onPaidChange(String(preset))}
                            style={{
                              paddingHorizontal: spacing.sm + 2,
                              paddingVertical: 7,
                              borderRadius: radius.control,
                              borderWidth: 1,
                              borderColor: active ? c.primary : c.border,
                              backgroundColor: active ? c.primary : c.surface,
                            }}
                            accessibilityRole="button"
                          >
                            <Text
                              style={{
                                fontSize: typography.caption,
                                fontFamily: fonts.bold,
                                color: active ? c.primaryForeground : c.textSecondary,
                              }}
                            >
                              {Math.abs(preset - cashDue) < 0.01 ? `المضبوط (${money(preset)})` : money(preset)}
                            </Text>
                          </Pressable>
                        );
                      })}
                  </View>
                </>
              ) : null}

              {electronicMismatch ? (
                <Text style={[local.hint, { color: c.danger, fontFamily: fonts.bold }]}>
                  مبلغ الدفع الإلكتروني يجب أن يساوي المستحق ({money(cashDue)})
                </Text>
              ) : null}
            </View>
          ) : null}

          {paymentType === 'wallet' ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={local.hint}>يُخصم من رصيد محفظة العميل (لا يدخل درج النقدية).</Text>
              {walletText ? (
                <View style={s.walletBanner}>
                  <Text style={s.walletText}>{walletText}</Text>
                </View>
              ) : null}
              {walletBalance == null ? (
                <View style={s.errorBanner}>
                  <Text style={s.errorText}>تعذر التحقق من رصيد المحفظة. اختر عميلاً أو تأكد من الاتصال.</Text>
                </View>
              ) : walletBalance < cashDue ? (
                <View style={s.errorBanner}>
                  <Text style={s.errorText}>رصيد المحفظة غير كافٍ ({money(walletBalance)})</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {paymentType === 'split' ? (
            <View style={{ gap: spacing.sm, borderTopWidth: 1, borderTopColor: c.borderSubtle, paddingTop: spacing.sm }}>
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
                      <Text style={s.errorText}>فرق التوزيع: {money(amountDue - splitTotalPaid)} — عدّل المبالغ</Text>
                    </View>
                  ) : null}
                  <View style={{ gap: spacing.xs + 2 }}>
                    {splitLines.map((item, index) => (
                      <View key={index} style={s.lineCard}>
                        <View style={[flexRow, { justifyContent: 'space-between', alignItems: 'center' }]}>
                          <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.small, color: c.text }}>
                            سطر دفع {index + 1}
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
                  <AppButton title="إضافة سطر دفع" variant="secondary" size="sm" onPress={addSplitLine} fullWidth />
                </>
              )}
            </View>
          ) : null}
        </>
      )}
    </View>
  );

  const deliveryAndOrderSection = (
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
        customerOnly={Boolean(selectedTableName)}
        hideNonDeliveryCustomerCard={isWideLayout}
        onOpenQuickCustomerModal={() => setInlineQuickAddOpen(true)}
        needsDeliveryValue={needsDelivery}
        onNeedsDeliveryChange={onNeedsDeliveryChange}
      />
    </View>
  );

  const mainContentBlocks = (
    <View style={s.root}>
      {!isOnline ? (
        <View
          style={{
            ...flexRow,
            alignItems: 'center',
            gap: spacing.sm,
            padding: spacing.sm + 2,
            borderRadius: radius.control,
            borderWidth: 1,
            borderColor: c.softPrimaryBorder,
            backgroundColor: c.softPrimary,
          }}
        >
          <AppIcon name="info-outline" size={18} color={c.primary} />
          <Text style={{ ...textStart, flex: 1, fontSize: typography.small, fontFamily: fonts.bold, color: c.primary }}>
            وضع بدون اتصال: يُحفظ البيع محلياً وتتم مزامنته عند عودة الشبكة.
          </Text>
        </View>
      ) : null}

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

      {deliveryAndOrderSection}

      {paymentWorkspaceSection}

      {paymentType === 'gift_card' ? (
        <PosSheetSection label="بطاقة الهدايا">
          {!isOnline ? (
            <Text style={s.errorText}>الدفع ببطاقة الهدايا يحتاج اتصالاً بالخادم للتحقق من الرصيد.</Text>
          ) : !appliedGiftCard ? (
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
    </View>
  );

  const asideSummaryBlocks = (
    <View style={s.root}>
      {nonDeliveryCustomerCard}
      {loyaltyCard}

      <PosCollapsibleSection
        label="ملخص المبالغ"
        summary={`الإجمالي: ${money(grandTotal)}`}
        defaultOpen={isWideLayout}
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

  const confirmTitle = settlingPendingTakeawayLabel
    ? `تحصيل ${settlingPendingTakeawayLabel}`
    : `تأكيد البيع · ${money(amountDue)} · ${paymentTypeLabel}`;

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
          <View style={modalStyles.headerTopRow}>
            <View style={modalStyles.headerIdentity}>
              <View style={modalStyles.headerIcon}>
                <AppIcon name="payments" size={20} color={c.eclipseMetalLight} weight="duotone" />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text style={modalStyles.headerTitle} numberOfLines={1}>
                  {settlingPendingTakeawayLabel ? `تحصيل ${settlingPendingTakeawayLabel}` : 'إتمام البيع'}
                </Text>
                <Text style={modalStyles.headerSubtitle} numberOfLines={1}>
                  {settlingPendingTakeawayLabel
                    ? 'تحصيل طلب تيك أواي معلق وإغلاق ذمته'
                    : `اختر طريقة الدفع ثم أكّد العملية${itemCount ? ` · ${itemCount} ${itemCount === 1 ? 'صنف' : 'أصناف'}` : ''}`}
                </Text>
              </View>
            </View>

            <View style={modalStyles.headerEndGroup}>
              {!isCompactPhone ? (
                <View style={modalStyles.headerDueBox}>
                  <Text style={modalStyles.headerDueLabel}>
                    {isDriverCod ? 'تحصيل المندوب (COD)' : 'المبلغ المطلوب تحصيله'}
                  </Text>
                  <Text numeric style={modalStyles.headerDueValue}>
                    {money(headerDisplayDue)}
                  </Text>
                </View>
              ) : null}
              <Pressable
                onPress={onClose}
                style={modalStyles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel={tu('إغلاق')}
              >
                <AppIcon name="close" size={18} color={c.surfaceSignatureFg} />
              </Pressable>
            </View>
          </View>

          {isCompactPhone ? (
            <View style={modalStyles.compactDueBanner}>
              <Text style={modalStyles.headerDueLabel}>
                {isDriverCod ? 'تحصيل المندوب (COD)' : 'المبلغ المطلوب تحصيله'}
              </Text>
              <Text numeric style={[modalStyles.headerDueValue, { fontSize: typography.h4 }]}>
                {money(headerDisplayDue)}
              </Text>
            </View>
          ) : null}
        </View>
      )}
      footer={(
        <View style={modalStyles.footer}>
          {checkoutMessage ? (
            <View style={[s.warningBanner, modalStyles.footerErrorBanner]}>
              <Text style={s.warningText}>{checkoutMessage}</Text>
            </View>
          ) : confirmBlockerReason ? (
            <View style={modalStyles.blockerPill}>
              <AppIcon name="info-outline" size={16} color={c.warning} />
              <Text style={modalStyles.blockerText} numberOfLines={2}>
                {confirmBlockerReason}
              </Text>
            </View>
          ) : null}
          {useStackFooter ? (
            <View style={modalStyles.footerStack}>
              <AppButton
                title={confirmTitle}
                variant="success"
                leftIcon="check-circle"
                onPress={onConfirm}
                loading={loading}
                disabled={confirmDisabled || Boolean(loyaltyError)}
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
                title={confirmTitle}
                variant="success"
                leftIcon="check-circle"
                onPress={onConfirm}
                loading={loading}
                disabled={confirmDisabled || Boolean(loyaltyError)}
                style={modalStyles.confirmBtn}
                size="lg"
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
              showsVerticalScrollIndicator
              nestedScrollEnabled
            >
              {mainContentBlocks}
            </ScrollView>
            <ScrollView
              style={[modalStyles.scroll, modalStyles.asideCol]}
              contentContainerStyle={modalStyles.asideScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
              nestedScrollEnabled
            >
              {asideSummaryBlocks}
            </ScrollView>
          </View>
        ) : (
          <ScrollView
            ref={combinedScrollRef}
            style={modalStyles.scroll}
            contentContainerStyle={modalStyles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
            nestedScrollEnabled
          >
            {mainContentBlocks}
            {asideSummaryBlocks}
          </ScrollView>
        )}
      </View>
    </AppBottomSheet>
  );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { CommittedMutationContextError, MutationOutcomeUnknownContextError } from '@/api/client';
import { textStart, flexRow } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { customersAPI, type CustomerPhoneRow } from '@/api/customers';
import { deliveryZonesAPI } from '@/api/deliveryZones';
import { walletAPI, type WalletTransaction } from '@/api/wallet';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { shiftsAPI } from '@/api/shifts';
import { useBranchStore } from '@/store/branchStore';
import { useCustomerPhoneLookup } from '@/hooks/useCustomerPhoneLookup';
import { AppBadge, AppButton, AppIcon, AppInput, AppSelect } from '@/components/ui';
import { AppBanner, AppErrorState, AppInlineAlert, ConfirmDialog, useToast } from '@/components/feedback';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { DenseRow, FinancialRow, FinancialValue, MadarSection, MadarSurface, MetricBlock, QuickActionBar } from '@/components/madar';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { useColors } from '@/hooks/useColors';
import type { Customer, CustomerAddress, DeliveryZone } from '@/types/api';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { calendarDateText, dateText, money, numberText } from '@/utils/format';
import { completeIdempotencyAttempt, idempotencyKeyForAttempt, resolveIdempotencyAttemptAfterError } from '@/utils/idempotencyAttempt';
import { createUuid } from '@/utils/uuid';
import { deliveryStatusLabel } from '@/utils/deliveryStatus';
import { saleStatusLabel } from '@/utils/saleStatus';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { isCashDrawerPaymentSource, registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useAuthStore } from '@/store/authStore';
import { hasFeature, hasPermission } from '@/utils/permissions';

type RefreshAction = () => void;

type WalletAction = 'deposit' | 'withdraw';
type CustomerBalanceType = 'credit' | 'debit';
type CustomerAddressDraft = {
  label: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  area: string;
  notes: string;
  delivery_zone_id: string;
  is_default: boolean;
};

function emptyAddressDraft(): CustomerAddressDraft {
  return { label: '', address_line_1: '', address_line_2: '', city: '', area: '', notes: '', delivery_zone_id: '', is_default: true };
}

function paymentEntryLabel(entryType?: string | null) {
  switch (entryType) {
    case 'debt_collection': return 'تحصيل دين';
    case 'manual_debt': return 'زيادة دين يدوية';
    case 'debt_increase': return 'مدين';
    case 'balance_credit': return 'إضافة رصيد';
    case 'balance_debit': return 'مديونية مضافة';
    default: return entryType || 'أخرى';
  }
}

function walletTypeLabel(type?: string | null) {
  switch (type) {
    case 'deposit': return 'إيداع';
    case 'withdrawal':
    case 'withdraw': return 'سحب';
    case 'sale_payment': return 'دفع فاتورة';
    case 'refund': return 'استرداد';
    case 'adjustment': return 'تسوية';
    default: return type || 'عملية';
  }
}

function loyaltyEntryTitle(row: {
  description?: string | null;
  reference_type?: string | null;
  reference_id?: number | null;
  points_earned?: number;
}): string {
  if (row.description && row.description.trim()) return row.description.trim();
  const ref = String(row.reference_type ?? '').toLowerCase();
  if (ref.includes('sale')) return row.reference_id ? `فاتورة بيع #${row.reference_id}` : 'فاتورة بيع';
  if (ref.includes('refund') || ref.includes('return')) return row.reference_id ? `مرتجع مبيعات #${row.reference_id}` : 'مرتجع مبيعات';
  if (ref.includes('manual') || ref.includes('adjust')) return 'تعديل يدوي لنقاط الولاء';
  return Number(row.points_earned ?? 0) > 0 ? 'كسب نقاط' : 'استبدال / خصم نقاط';
}

export function CustomerDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const L = (ar: string, en: string, fr: string) => (lang === 'fr' ? fr : lang === 'en' ? en : ar);
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canManageCustomers = hasPermission(user, 'manage_customers');
  const canManageLoyalty = hasPermission(user, 'manage_loyalty') && hasFeature(user, 'loyalty');
  const canManageWallet =
    hasPermission(user, 'manage_wallet') ||
    hasPermission(user, 'manage_customers') ||
    hasPermission(user, 'access_admin_routes');
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branches = useBranchStore((s) => s.branches);
  const viewMode = useBranchStore((s) => s.viewMode);
  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', phone: '', email: '', notes: '', credit_limit: '', branch_id: '' });
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [addressesError, setAddressesError] = useState<string | null>(null);
  const [addressOpen, setAddressOpen] = useState(false);
  const [addressTarget, setAddressTarget] = useState<CustomerAddress | null>(null);
  const [addressForm, setAddressForm] = useState<CustomerAddressDraft>(emptyAddressDraft);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [addressNeedsReview, setAddressNeedsReview] = useState(false);
  const [addressBranchId, setAddressBranchId] = useState('');
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [deliveryZonesLoading, setDeliveryZonesLoading] = useState(false);
  const [addressDeleteTarget, setAddressDeleteTarget] = useState<CustomerAddress | null>(null);
  const [addressDeleteOpen, setAddressDeleteOpen] = useState(false);
  const [addressDefaultTarget, setAddressDefaultTarget] = useState<CustomerAddress | null>(null);
  const [addressDefaultOpen, setAddressDefaultOpen] = useState(false);
  const [addressActionSaving, setAddressActionSaving] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [walletAction, setWalletAction] = useState<WalletAction>('deposit');
  const [walletAmount, setWalletAmount] = useState('');
  const [walletDescription, setWalletDescription] = useState('');
  const [walletBranchId, setWalletBranchId] = useState('');
  const [walletPaymentSources, setWalletPaymentSources] = useState<PaymentSource[]>([]);
  const [walletAccountId, setWalletAccountId] = useState('');
  const [walletDrawerSessionId, setWalletDrawerSessionId] = useState('');
  const [walletDrawerSession, setWalletDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [walletDrawerCount, setWalletDrawerCount] = useState(0);
  const [walletConfirmOpen, setWalletConfirmOpen] = useState(false);
  const [walletSubmitting, setWalletSubmitting] = useState(false);
  const walletClientUuidRef = useRef<string | null>(null);

  const [phones, setPhones] = useState<CustomerPhoneRow[]>([]);
  const [phonesLoading, setPhonesLoading] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [phoneTarget, setPhoneTarget] = useState<CustomerPhoneRow | null>(null);
  const [phoneForm, setPhoneForm] = useState({ phone: '', label: 'whatsapp', notes: '' });
  const [phoneSaving, setPhoneSaving] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const [customerSales, setCustomerSales] = useState<Record<string, unknown>[]>([]);
  const [customerDeliveries, setCustomerDeliveries] = useState<Record<string, unknown>[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [balanceCustomerName, setBalanceCustomerName] = useState('');
  const [balanceType, setBalanceType] = useState<CustomerBalanceType>('credit');
  const [balanceAmount, setBalanceAmount] = useState('');
  const [balanceNotes, setBalanceNotes] = useState('');
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [balanceConfirmOpen, setBalanceConfirmOpen] = useState(false);
  const [balanceSubmitting, setBalanceSubmitting] = useState(false);
  const [balanceNeedsReview, setBalanceNeedsReview] = useState(false);
  const [debtOpen, setDebtOpen] = useState(false);
  const [debtBranchId, setDebtBranchId] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtNotes, setDebtNotes] = useState('');
  const [debtPaymentAccountId, setDebtPaymentAccountId] = useState('');
  const [debtPaymentSources, setDebtPaymentSources] = useState<PaymentSource[]>([]);
  const [debtSubmitting, setDebtSubmitting] = useState(false);
  const [debtError, setDebtError] = useState<string | null>(null);
  const [debtTarget, setDebtTarget] = useState<string>('auto');
  const [debtCreditSales, setDebtCreditSales] = useState<{ id: number; invoice_number?: string | null; remaining: number }[]>([]);
  const [debtLayawayCount, setDebtLayawayCount] = useState(0);
  const [debtConfirmOpen, setDebtConfirmOpen] = useState(false);
  const [drawerSessionId, setDrawerSessionId] = useState('');
  const [drawerSession, setDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerSessionCount, setDrawerSessionCount] = useState(0);
  const debtIdempotencyKeyRef = useRef<string | null>(null);
  const [paymentRows, setPaymentRows] = useState<{
    id: number;
    amount: number;
    entry_type: string;
    notes?: string | null;
    invoice_number?: string | null;
    vault_name?: string | null;
    payment_date?: string | null;
    created_at?: string | null;
  }[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [loyaltyRows, setLoyaltyRows] = useState<{
    id: number | string;
    points_earned?: number;
    points_redeemed?: number;
    reference_type?: string | null;
    reference_id?: number | null;
    description?: string | null;
    created_at?: string | null;
  }[]>([]);
  const [loyaltyLoading, setLoyaltyLoading] = useState(false);
  const [loyaltyOpen, setLoyaltyOpen] = useState(false);
  const [loyaltyDelta, setLoyaltyDelta] = useState('');
  const [loyaltyReason, setLoyaltyReason] = useState('');
  const [loyaltySubmitting, setLoyaltySubmitting] = useState(false);
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const refreshRef = useRef<RefreshAction | null>(null);
  const notifyParentRefresh = useCallback(() => {
    refreshRef.current?.();
    if (typeof route.params?.onMutated === 'function') {
      route.params.onMutated();
    }
  }, [route.params]);
  const rawId = route.params?.id;
  const id = Number(rawId ?? 0);
  const phoneMatch = useCustomerPhoneLookup(editForm.phone, editOpen, id);
  const hasValidId = rawId !== undefined && rawId !== null && rawId !== '' && !Number.isNaN(id);
  const styles = useMemo(() => createStyles(), []);

  const loadAddresses = useCallback(async () => {
    if (!hasValidId) return;
    setAddressesLoading(true);
    setAddressesError(null);
    try {
      setAddresses(extractArray<CustomerAddress>(extractData(await customersAPI.getAddresses(id))));
    } catch (err) {
      setAddressesError(normalizeApiError(err).message);
    } finally {
      setAddressesLoading(false);
    }
  }, [hasValidId, id]);

  const openAddressEditor = useCallback((customer: Customer, address?: CustomerAddress) => {
    setAddressTarget(address ?? null);
    setAddressForm({
      ...emptyAddressDraft(),
      label: address?.label ?? '',
      address_line_1: address?.address_line_1 ?? '',
      address_line_2: address?.address_line_2 ?? '',
      city: address?.city ?? '',
      area: address?.area ?? '',
      notes: address?.notes ?? '',
      delivery_zone_id: address?.delivery_zone_id ?? '',
      is_default: address?.is_default ?? (!addressesLoading && addresses.length === 0),
    });
    setAddressBranchId(customer.branch_id ?? activeBranch?.id ?? '');
    setDeliveryZones([]);
    setAddressError(null);
    setAddressNeedsReview(false);
    setAddressOpen(true);
  }, [activeBranch?.id, addresses.length, addressesLoading]);

  const closeAddressEditor = useCallback(() => {
    if (addressSaving) return;
    if (addressNeedsReview) {
      void loadAddresses();
      refreshRef.current?.();
    }
    setAddressOpen(false);
    setAddressTarget(null);
    setAddressForm(emptyAddressDraft());
    setAddressError(null);
    setAddressNeedsReview(false);
  }, [addressNeedsReview, addressSaving, loadAddresses]);

  const saveAddress = useCallback(async () => {
    if (!addressForm.address_line_1.trim()) {
      setAddressError(t('customers.validation.addressRequired'));
      return;
    }
    if (addressForm.delivery_zone_id && !addressBranchId) {
      setAddressError(t('customers.validation.branchRequired'));
      return;
    }
    setAddressSaving(true);
    setAddressError(null);
    try {
      const payload: Partial<CustomerAddress> = {
        label: addressForm.label.trim() || null,
        address_line_1: addressForm.address_line_1.trim(),
        address_line_2: addressForm.address_line_2.trim() || null,
        city: addressForm.city.trim() || null,
        area: addressForm.area.trim() || null,
        notes: addressForm.notes.trim() || null,
        delivery_zone_id: addressForm.delivery_zone_id || null,
        is_default: addressTarget?.is_default ? true : addressForm.is_default,
      };
      const response = addressTarget
        ? await customersAPI.updateAddress(id, addressTarget.id, payload)
        : await customersAPI.addAddress(id, payload);
      if (response.status === 'error') {
        setAddressError(response.message || t('customers.validation.operationFailed'));
        return;
      }
      setAddressOpen(false);
      setAddressTarget(null);
      setAddressForm(emptyAddressDraft());
      await loadAddresses();
      refreshRef.current?.();
    } catch (err) {
      const normalized = normalizeApiError(err);
      const status = (err as { response?: { status?: number } })?.response?.status;
      const uncertain = err instanceof CommittedMutationContextError || status == null || status >= 500;
      setAddressNeedsReview(uncertain);
      setAddressError(uncertain
        ? `${normalized.message} ${t('customers.addresses.reviewBeforeRetry')}`
        : normalized.message);
    } finally {
      setAddressSaving(false);
    }
  }, [addressBranchId, addressForm, addressTarget, id, loadAddresses, t]);

  const deleteAddress = useCallback(async () => {
    if (!addressDeleteTarget) return;
    setAddressActionSaving(true);
    try {
      const response = await customersAPI.deleteAddress(id, addressDeleteTarget.id);
      if (response.status === 'error') {
        setAddressesError(response.message || t('customers.validation.operationFailed'));
        return;
      }
      setAddressDeleteOpen(false);
      setAddressDeleteTarget(null);
      await loadAddresses();
      refreshRef.current?.();
    } catch (err) {
      setAddressesError(normalizeApiError(err).message);
    } finally {
      setAddressActionSaving(false);
    }
  }, [addressDeleteTarget, id, loadAddresses, t]);

  const setAddressAsDefault = useCallback(async () => {
    if (!addressDefaultTarget) return;
    setAddressActionSaving(true);
    try {
      const response = await customersAPI.setDefaultAddress(id, addressDefaultTarget.id);
      if (response.status === 'error') {
        setAddressesError(response.message || t('customers.validation.operationFailed'));
        return;
      }
      setAddressDefaultOpen(false);
      setAddressDefaultTarget(null);
      await loadAddresses();
      refreshRef.current?.();
    } catch (err) {
      setAddressesError(normalizeApiError(err).message);
    } finally {
      setAddressActionSaving(false);
    }
  }, [addressDefaultTarget, id, loadAddresses, t]);

  useEffect(() => {
    if (!addressOpen || !addressBranchId) {
      setDeliveryZones([]);
      return;
    }
    let active = true;
    setDeliveryZonesLoading(true);
    void deliveryZonesAPI.getActive({ branch_id: addressBranchId })
      .then((response) => {
        if (active) setDeliveryZones(extractArray<DeliveryZone>(extractData(response)));
      })
      .catch((err) => {
        if (active) setAddressError(normalizeApiError(err).message);
      })
      .finally(() => {
        if (active) setDeliveryZonesLoading(false);
      });
    return () => { active = false; };
  }, [addressBranchId, addressOpen]);

  const openEdit = useCallback((item: Customer, refresh: RefreshAction) => {
    refreshRef.current = refresh;
    setEditError(null);
    setEditForm({
      name: item.name ?? '',
      phone: item.phone ?? item.primary_phone ?? '',
      email: item.email ?? '',
      notes: item.notes ?? '',
      credit_limit: item.credit_limit != null && item.credit_limit !== '' ? String(item.credit_limit) : '',
      branch_id: item.branch_id ?? '',
    });
    setEditOpen(true);
  }, []);

  const saveEdit = useCallback(async () => {
    if (!editForm.name.trim() || !editForm.phone.trim()) {
      setEditError(!editForm.name.trim() ? t('customers.validation.nameRequired') : t('customers.validation.phoneRequired'));
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      const creditParsed = editForm.credit_limit.trim() === '' ? null : Number(editForm.credit_limit);
      if (editForm.credit_limit.trim() !== '' && (!Number.isFinite(creditParsed) || (creditParsed as number) < 0)) {
        setEditError(t('customers.validation.invalidCreditLimit'));
        return;
      }
      await customersAPI.update(id, {
        name: editForm.name.trim(),
        phone: editForm.phone.trim(),
        email: editForm.email.trim(),
        notes: editForm.notes.trim(),
        credit_limit: creditParsed,
        ...(viewMode === 'global' ? { branch_id: editForm.branch_id || null } : {}),
      });
      setEditOpen(false);
      refreshRef.current?.();
    } catch (err) {
      setEditError(normalizeApiError(err).message);
    } finally {
      setEditSaving(false);
    }
  }, [editForm.branch_id, editForm.credit_limit, editForm.email, editForm.name, editForm.notes, editForm.phone, id, t, viewMode]);

  const loadWallet = useCallback(async () => {
    setWalletLoading(true);
    setWalletError(null);
    try {
      const [balanceResponse, transactionsResponse] = await Promise.all([
        walletAPI.getBalance(id),
        walletAPI.transactions(id, { per_page: 50 }),
      ]);
      const balanceData = extractData(balanceResponse);
      setWalletBalance(Number(balanceData?.wallet_balance ?? 0));
      const txData = extractData(transactionsResponse);
      const nested = txData as unknown as { data?: WalletTransaction[] };
      setWalletTransactions(Array.isArray(txData) ? txData : Array.isArray(nested?.data) ? nested.data : []);
    } catch (err) {
      setWalletError(normalizeApiError(err).message);
    } finally {
      setWalletLoading(false);
    }
  }, [id]);

  const customerLoader = useCallback(() => customersAPI.getById(id), [id]);

  const loadLoyalty = useCallback(async () => {
    if (!hasValidId) return;
    setLoyaltyLoading(true);
    try {
      const response = await customersAPI.getLoyaltyTransactions(id, { per_page: 25 });
      const rows = extractData(response) ?? response;
      setLoyaltyRows(Array.isArray(rows) ? rows : []);
    } catch {
      setLoyaltyRows([]);
    } finally {
      setLoyaltyLoading(false);
    }
  }, [hasValidId, id]);

  useEffect(() => {
    void loadLoyalty();
  }, [loadLoyalty]);

  const submitLoyaltyAdjust = useCallback(async () => {
    const delta = parseInt(loyaltyDelta, 10);
    if (!Number.isFinite(delta) || delta === 0) {
      setLoyaltyError('أدخل قيمة نقاط صحيحة لا تساوي صفراً (موجب للإضافة أو سالب للخصم).');
      return;
    }
    setLoyaltySubmitting(true);
    setLoyaltyError(null);
    try {
      await customersAPI.adjustLoyalty(id, {
        points_delta: delta,
        description: loyaltyReason.trim() || undefined,
      });
      toast.success('تم تعديل رصيد نقاط الولاء');
      setLoyaltyOpen(false);
      setLoyaltyDelta('');
      setLoyaltyReason('');
      refreshRef.current?.();
      void loadLoyalty();
    } catch (err) {
      setLoyaltyError(normalizeApiError(err).message);
    } finally {
      setLoyaltySubmitting(false);
    }
  }, [id, loadLoyalty, loyaltyDelta, loyaltyReason, toast]);

  const handleDeleteCustomer = useCallback(async () => {
    if (!hasValidId) return;
    setDeleteSubmitting(true);
    try {
      await customersAPI.delete(id);
      toast.success('تم حذف العميل');
      setDeleteConfirmOpen(false);
      navigation.goBack();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
      setDeleteConfirmOpen(false);
    } finally {
      setDeleteSubmitting(false);
    }
  }, [hasValidId, id, navigation, toast]);

  const loadPhones = useCallback(async () => {
    if (!hasValidId) return;
    setPhonesLoading(true);
    try {
      const res = await customersAPI.getPhones(id);
      setPhones(extractArray<CustomerPhoneRow>(extractData(res) ?? res));
    } catch {
      setPhones([]);
    } finally {
      setPhonesLoading(false);
    }
  }, [hasValidId, id]);

  const loadCustomerActivity = useCallback(async () => {
    if (!hasValidId) return;
    setActivityLoading(true);
    try {
      const [salesRes, delivRes] = await Promise.all([
        customersAPI.getSales(id, { per_page: 15 }).catch(() => null),
        customersAPI.getDeliveries(id, { per_page: 15 }).catch(() => null),
      ]);
      setCustomerSales(salesRes ? extractArray<Record<string, unknown>>(salesRes) : []);
      setCustomerDeliveries(delivRes ? extractArray<Record<string, unknown>>(delivRes) : []);
    } finally {
      setActivityLoading(false);
    }
  }, [hasValidId, id]);

  const savePhone = useCallback(async () => {
    if (!phoneForm.phone.trim()) {
      setPhoneError(t('customers.validation.phoneRequired'));
      return;
    }
    setPhoneSaving(true);
    setPhoneError(null);
    try {
      const payload = {
        phone: phoneForm.phone.trim(),
        label: phoneForm.label.trim() || null,
        notes: phoneForm.notes.trim() || null,
      };
      if (phoneTarget?.id) {
        await customersAPI.updatePhone(id, String(phoneTarget.id), payload);
      } else {
        await customersAPI.addPhone(id, payload);
      }
      setPhoneModalOpen(false);
      setPhoneTarget(null);
      await loadPhones();
      refreshRef.current?.();
    } catch (err) {
      setPhoneError(normalizeApiError(err).message);
    } finally {
      setPhoneSaving(false);
    }
  }, [id, loadPhones, phoneForm, phoneTarget, t]);

  const removePhone = useCallback(async (phoneId: string) => {
    try {
      await customersAPI.deletePhone(id, phoneId);
      await loadPhones();
      refreshRef.current?.();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    }
  }, [id, loadPhones, toast]);

  const makePrimaryPhone = useCallback(async (phoneId: string) => {
    try {
      await customersAPI.setDefaultPhone(id, phoneId);
      await loadPhones();
      refreshRef.current?.();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    }
  }, [id, loadPhones, toast]);

  useEffect(() => {
    if (!walletOpen) return;
    const effBranch = walletBranchId || activeBranch?.id || '';
    if (!effBranch) {
      setWalletPaymentSources([]);
      setWalletAccountId('');
      return;
    }
    let alive = true;
    const op = walletAction === 'deposit' ? 'customer_wallet_deposit' : 'customer_wallet_withdrawal';
    const parsedAmt = Number(walletAmount);
    financialAccountsAPI
      .paymentSources({
        operation: op,
        branch_id: effBranch,
        ...(Number.isFinite(parsedAmt) && parsedAmt > 0 ? { amount: parsedAmt } : {}),
        include_unavailable: true,
      })
      .then((res) => {
        if (!alive) return;
        const list = extractArray<PaymentSource>(res).filter((s) => s.is_available !== false);
        setWalletPaymentSources(list);
        setWalletAccountId((prev) => {
          if (prev && list.some((s) => String(s.id) === prev)) return prev;
          const preferred = list.find((s) => s.is_default) ?? list[0];
          return preferred?.id ? String(preferred.id) : '';
        });
      })
      .catch(() => {
        if (alive) {
          setWalletPaymentSources([]);
          setWalletAccountId('');
        }
      });
    return () => {
      alive = false;
    };
  }, [activeBranch?.id, walletAction, walletAmount, walletBranchId, walletOpen]);

  const openWallet = useCallback((item: Customer, refresh: RefreshAction) => {
    refreshRef.current = refresh;
    setWalletBranchId(String(item.branch_id ?? activeBranch?.id ?? ''));
    walletClientUuidRef.current = null;
    setWalletOpen(true);
    void loadWallet();
  }, [activeBranch?.id, loadWallet]);

  const loadPayments = useCallback(async () => {
    if (!hasValidId) return;
    setPaymentsLoading(true);
    try {
      const response = await customersAPI.getPaymentHistory(id);
      const rows = extractData(response) ?? response;
      setPaymentRows(Array.isArray(rows) ? rows : []);
    } catch {
      setPaymentRows([]);
    } finally {
      setPaymentsLoading(false);
    }
  }, [hasValidId, id]);

  const openBalanceAdjustment = useCallback((item: Customer, refresh: RefreshAction) => {
    refreshRef.current = refresh;
    setBalanceCustomerName(item.name ?? '');
    setBalanceType('credit');
    setBalanceAmount('');
    setBalanceNotes('');
    setBalanceError(null);
    setBalanceNeedsReview(false);
    setBalanceOpen(true);
  }, []);

  const closeBalanceAdjustment = useCallback(() => {
    if (balanceSubmitting) return;
    setBalanceOpen(false);
    setBalanceConfirmOpen(false);
    setBalanceAmount('');
    setBalanceNotes('');
    setBalanceError(null);
    if (balanceNeedsReview) {
      notifyParentRefresh();
      void loadPayments();
    }
    setBalanceNeedsReview(false);
  }, [balanceNeedsReview, balanceSubmitting, loadPayments]);

  const submitBalanceAdjustment = useCallback(async () => {
    const parsed = Number(balanceAmount);
    if (!Number.isFinite(parsed) || parsed < 0.01) {
      setBalanceError(t('customers.balance.amountInvalid'));
      return;
    }
    if (balanceType === 'debit' && !balanceNotes.trim()) {
      setBalanceError(t('Debit notes required'));
      return;
    }

    setBalanceSubmitting(true);
    setBalanceError(null);
    try {
      await customersAPI.addBalance(id, {
        amount: parsed,
        type: balanceType,
        notes: balanceNotes,
      });
      setBalanceConfirmOpen(false);
      setBalanceOpen(false);
      setBalanceAmount('');
      setBalanceNotes('');
      setBalanceNeedsReview(false);
      notifyParentRefresh();
      void loadPayments();
    } catch (err) {
      setBalanceConfirmOpen(false);
      const normalized = normalizeApiError(err);
      const status = (err as { response?: { status?: number } })?.response?.status;
      const uncertain =
        err instanceof CommittedMutationContextError ||
        err instanceof MutationOutcomeUnknownContextError ||
        status == null ||
        status >= 500;
      setBalanceNeedsReview(uncertain);
      setBalanceError(
        uncertain
          ? `${normalized.message} ${t('customers.balance.reviewBeforeRetry')}`
          : normalized.message,
      );
    } finally {
      setBalanceSubmitting(false);
    }
  }, [balanceAmount, balanceNotes, balanceType, id, loadPayments, t]);

  useEffect(() => {
    if (hasValidId) void loadPayments();
  }, [hasValidId, loadPayments]);

  useEffect(() => {
    if (hasValidId) void loadAddresses();
  }, [hasValidId, loadAddresses]);

  useEffect(() => {
    if (hasValidId) {
      void loadPhones();
      void loadCustomerActivity();
    }
  }, [hasValidId, loadCustomerActivity, loadPhones]);

  const openDebtCollection = useCallback(async (item: Customer, refresh: RefreshAction) => {
    refreshRef.current = refresh;
    const targetBranch = String(item.branch_id ?? activeBranch?.id ?? '');
    setDebtBranchId(targetBranch);
    setDebtError(null);
    setDebtAmount(String(item.debt ?? 0));
    setDebtNotes('');
    setDebtTarget('auto');
    setDebtOpen(true);
    try {
      const openDebts = await customersAPI.getOpenDebts(item.id);
      const data = extractData(openDebts) ?? openDebts;
      setDebtCreditSales((data as { credit_sales?: typeof debtCreditSales }).credit_sales ?? []);
      setDebtLayawayCount((data as { layaway_plans?: unknown[] }).layaway_plans?.length ?? 0);
    } catch {
      setDebtCreditSales([]);
      setDebtLayawayCount(0);
    }
    if (!targetBranch) {
      setDebtPaymentSources([]);
      setDebtPaymentAccountId('');
      return;
    }
    try {
      const response = await financialAccountsAPI.paymentSources({
        operation: 'customer_collection',
        branch_id: targetBranch,
        include_unavailable: true,
      });
      const rows = extractArray<PaymentSource>(response).filter((source) => source.is_available !== false);
      setDebtPaymentSources(rows);
      if (rows[0]?.id) setDebtPaymentAccountId(String(rows.find((source) => source.is_default)?.id ?? rows[0].id));
    } catch {
      setDebtPaymentSources([]);
    }
  }, [activeBranch?.id]);

  const submitDebtCollection = useCallback(async () => {
    const parsed = Number(debtAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDebtError('أدخل مبلغاً صحيحاً أكبر من صفر.');
      return;
    }
    const effectiveBranch = debtBranchId || activeBranch?.id || null;
    setDebtSubmitting(true);
    setDebtError(null);
    try {
      const paymentSource = debtPaymentSources.find((source) => String(source.id) === debtPaymentAccountId);
      const targetBranchObj = branches.find((b) => String(b.id) === String(effectiveBranch ?? ''));
      const isMultiReg = (targetBranchObj?.settings?.register_mode ?? activeBranch?.settings?.register_mode) === 'multi_register';
      if (isCashDrawerPaymentSource(paymentSource) && (isMultiReg || drawerSessionCount > 0) && !drawerSessionId) {
        setDebtError(drawerSessionCount === 0 ? 'لا توجد جلسة كاشير مفتوحة للتحصيل على درج النقدية.' : 'اختر درجاً مفتوحاً.');
        return;
      }
      const saleId = debtTarget !== 'auto' ? Number(debtTarget) : null;
      await customersAPI.recordDebtPayment(
        id,
        {
          amount: parsed,
          payment_method: paymentSource?.payment_method ?? 'cash',
          financial_account_id: debtPaymentAccountId || null,
          vault_id: paymentSource?.payment_method === 'cash' ? paymentSource.linked_vault_id ?? null : null,
          sale_id: saleId && !Number.isNaN(saleId) ? saleId : null,
          notes: debtNotes.trim() || undefined,
          idempotency_key: idempotencyKeyForAttempt(debtIdempotencyKeyRef),
          ...(isCashDrawerPaymentSource(paymentSource)
            ? await registerMoneyContextFromSession(drawerSession)
            : {}),
        },
        paymentSource?.branch_id ?? effectiveBranch,
      );
      completeIdempotencyAttempt(debtIdempotencyKeyRef);
      setDebtConfirmOpen(false);
      setDebtOpen(false);
      setDebtAmount('');
      setDebtNotes('');
      notifyParentRefresh();
      void loadPayments();
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(debtIdempotencyKeyRef, normalized);
      setDebtError(normalized.message);
    } finally {
      setDebtSubmitting(false);
    }
  }, [activeBranch?.id, debtAmount, debtBranchId, debtNotes, debtPaymentAccountId, debtPaymentSources, debtTarget, drawerSession, drawerSessionCount, drawerSessionId, id, loadPayments]);

  const submitWalletAction = useCallback(async () => {
    if (!canManageWallet) {
      setWalletError('ليست لديك صلاحية إدارة محفظة العميل.');
      return;
    }
    const parsed = Number(walletAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setWalletError('أدخل مبلغاً صحيحاً أكبر من صفر.');
      return;
    }
    if (walletAction === 'withdraw' && parsed > walletBalance + 0.0001) {
      setWalletError('مبلغ السحب يتجاوز الرصيد المتاح في محفظة العميل.');
      return;
    }
    if (!walletAccountId) {
      setWalletError('اختر الحساب المالي لتنفيذ عملية المحفظة.');
      return;
    }
    const effectiveBranch = walletBranchId || activeBranch?.id || '';
    if (!effectiveBranch) {
      setWalletError('اختر فرعاً قبل تنفيذ عملية محفظة.');
      return;
    }
    const paymentSource = walletPaymentSources.find((s) => String(s.id) === walletAccountId);
    const walletBranchObj = branches.find((b) => String(b.id) === String(effectiveBranch));
    const isWalletMultiReg = (walletBranchObj?.settings?.register_mode ?? activeBranch?.settings?.register_mode) === 'multi_register';
    if (isCashDrawerPaymentSource(paymentSource) && (isWalletMultiReg || walletDrawerCount > 0) && !walletDrawerSessionId) {
      setWalletError(walletDrawerCount === 0 ? 'لا توجد جلسة كاشير مفتوحة لتنفيذ الحركة على الدرج.' : 'اختر درجاً مفتوحاً.');
      return;
    }
    if (!walletClientUuidRef.current) walletClientUuidRef.current = createUuid();
    setWalletSubmitting(true);
    setWalletError(null);
    try {
      const shiftResponse = await shiftsAPI.current(effectiveBranch);
      if (isCashDrawerPaymentSource(paymentSource) && !shiftResponse.data) {
        throw new Error('يجب فتح وردية قبل تنفيذ إيداع أو سحب نقدي من محفظة العميل.');
      }
      const sessionFields = isCashDrawerPaymentSource(paymentSource)
        ? await registerMoneyContextFromSession(walletDrawerSession)
        : {};
      const opBranch = paymentSource?.branch_id || effectiveBranch;
      const payload = {
        amount: parsed,
        financial_account_id: walletAccountId,
        branch_id: opBranch,
        client_uuid: walletClientUuidRef.current,
        ...(walletDescription.trim() ? { description: walletDescription.trim() } : {}),
        ...sessionFields,
      };
      if (walletAction === 'deposit') await walletAPI.deposit(id, payload, opBranch);
      else await walletAPI.withdraw(id, payload, opBranch);
      walletClientUuidRef.current = null;
      setWalletConfirmOpen(false);
      setWalletAmount('');
      setWalletDescription('');
      await loadWallet();
      notifyParentRefresh();
    } catch (err) {
      setWalletError(normalizeApiError(err).message);
    } finally {
      setWalletSubmitting(false);
    }
  }, [activeBranch?.id, canManageWallet, id, loadWallet, walletAccountId, walletAction, walletAmount, walletBalance, walletBranchId, walletDescription, walletDrawerCount, walletDrawerSession, walletDrawerSessionId, walletPaymentSources]);

  if (!hasValidId) {
    return (
      <AppScreen title="خطأ" onBack={navigation.goBack}>
        <AppErrorState message="معرّف العميل مفقود" onRetry={navigation.goBack} />
      </AppScreen>
    );
  }

  return (
    <>
      <DetailScreen<Customer & Record<string, unknown>>
        title={route.params?.name || 'تفاصيل العميل'}
        onBack={navigation.goBack}
        embedded={Boolean(route.params?.embedded)}
        hideIdentityCard
        loader={customerLoader}
        fields={[]}
      >
        {(item, actions) => {
          const debtVal = Number(item.debt ?? 0);
          const walletVal = Number(item.wallet_balance ?? 0);
          const balanceVal = Number(item.balance ?? 0);
          const creditLimitVal =
            item.credit_limit != null && item.credit_limit !== '' ? Number(item.credit_limit) : null;
          const pointsVal = Number(item.points_balance ?? 0);
          const primaryPhone = String(item.phone ?? item.primary_phone ?? '').trim();
          const emailStr = String(item.email ?? '').trim();
          const branchLabel = String(
            (item as { branch_name?: string; branch?: { name?: string } }).branch_name ??
              (item as { branch?: { name?: string } }).branch?.name ??
              branches.find((b) => String(b.id) === String(item.branch_id))?.name ??
              '—',
          );
          const lastOrderDt =
            (item as { last_order_at?: string; latest_order?: { sale_date?: string } }).last_order_at ??
            (item as { latest_order?: { sale_date?: string } }).latest_order?.sale_date;
          const lastOrderFormatted = lastOrderDt ? dateText(lastOrderDt) : '—';
          const isDebtor = debtVal > 0.005;
          const isEmbedded = Boolean(route.params?.embedded);

          const profileMetaCells: { label: string; value: React.ReactNode; full?: boolean }[] = [
            { label: 'الهاتف الأساسي', value: primaryPhone ? `\u2066${primaryPhone}\u2069` : '—' },
            { label: 'البريد الإلكتروني', value: emailStr ? `\u2066${emailStr}\u2069` : '—' },
            { label: 'الفرع', value: branchLabel },
            {
              label: t('customers.balance.creditBalance'),
              value: <FinancialValue amount={balanceVal} currency="ج.م" level="mini" align="start" />,
            },
            {
              label: 'حد الائتمان',
              value:
                creditLimitVal != null ? (
                  <FinancialValue amount={creditLimitVal} currency="ج.م" level="mini" align="start" />
                ) : (
                  'غير محدد'
                ),
            },
            { label: 'آخر طلب', value: lastOrderFormatted },
            ...(item.notes ? [{ label: 'ملاحظات', value: String(item.notes), full: true }] : []),
          ];

          return (
            <>
              <MadarSurface style={{ gap: spacing.md }}>
                <View style={styles.heroTop}>
                  <View style={styles.heroIdentity}>
                    <View
                      style={[
                        styles.heroAvatar,
                        {
                          backgroundColor: isDebtor ? c.softDanger : c.softPrimary,
                          borderColor: isDebtor ? c.softDangerBorder : c.accentBorder,
                        },
                      ]}
                    >
                      <AppIcon name="person" size={22} color={isDebtor ? c.danger : c.accent} weight="duotone" />
                    </View>
                    <View style={styles.heroCopy}>
                      <View style={styles.heroBadges}>
                        {isDebtor ? (
                          <AppBadge label={L('مدين', 'Debtor', 'Débiteur')} tone="danger" dot />
                        ) : (
                          <AppBadge label={L('منتظم', 'Good standing', 'En règle')} tone="success" dot />
                        )}
                        <AppBadge label={`${numberText(pointsVal)} ${L('نقطة', 'pts', 'pts')}`} tone="info" />
                      </View>
                      <Text style={[styles.heroName, { color: c.text }]}>{item.name}</Text>
                      <Text style={[styles.heroSub, { color: c.textMuted }]}>
                        {[
                          primaryPhone ? `\u2066${primaryPhone}\u2069` : null,
                          emailStr ? `\u2066${emailStr}\u2069` : null,
                          branchLabel !== '—' ? branchLabel : null,
                        ]
                          .filter(Boolean)
                          .join('\u200F · \u200F')}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={[styles.heroActionsWrap, { borderTopColor: c.borderSubtle }]}>
                  <QuickActionBar
                    actions={[
                      ...(canManageCustomers
                        ? [{ id: 'edit', label: L('تعديل', 'Edit', 'Modifier'), icon: 'pencil' as const, onPress: () => openEdit(item, actions.refresh) }]
                        : []),
                      { id: 'wallet', label: L('المحفظة', 'Wallet', 'Portefeuille'), icon: 'wallet', onPress: () => openWallet(item, actions.refresh), tone: 'accent' },
                      ...(canManageCustomers
                        ? [{ id: 'balance', label: t('Add Balance'), icon: 'add-card' as const, onPress: () => openBalanceAdjustment(item, actions.refresh) }]
                        : []),
                      ...(debtVal > 0
                        ? [{ id: 'debt', label: L('تحصيل دين', 'Collect debt', 'Encaisser la dette'), icon: 'payments' as const, onPress: () => void openDebtCollection(item, actions.refresh) }]
                        : []),
                      ...(canManageLoyalty
                        ? [{ id: 'loyalty', label: L('تعديل النقاط', 'Adjust points', 'Ajuster les points'), icon: 'stars' as const, onPress: () => { refreshRef.current = actions.refresh; setLoyaltyError(null); setLoyaltyOpen(true); } }]
                        : []),
                      ...(canManageCustomers
                        ? [{ id: 'delete', label: L('حذف العميل', 'Delete customer', 'Supprimer le client'), icon: 'trash' as const, tone: 'danger' as const, onPress: () => setDeleteConfirmOpen(true) }]
                        : []),
                    ]}
                  />
                </View>
              </MadarSurface>

              <View style={styles.kpiGrid}>
                <MetricBlock
                  label={L('المديونية المستحقة', 'Outstanding debt', 'Dette impayée')}
                  value={debtVal}
                  currency="ج.م"
                  level="C"
                  tone={isDebtor ? 'negative' : 'neutral'}
                  style={isEmbedded ? styles.kpiCellEmbedded : styles.kpiCell}
                />
                <MetricBlock
                  label={L('رصيد المحفظة', 'Wallet balance', 'Solde portefeuille')}
                  value={walletVal}
                  currency="ج.م"
                  level="C"
                  tone="positive"
                  style={isEmbedded ? styles.kpiCellEmbedded : styles.kpiCell}
                />
                <MetricBlock
                  label={L('حد الائتمان', 'Credit limit', 'Limite de crédit')}
                  value={creditLimitVal ?? 0}
                  currency="ج.م"
                  hint={creditLimitVal == null ? 'غير محدد' : undefined}
                  level="C"
                  tone="info"
                  style={isEmbedded ? styles.kpiCellEmbedded : styles.kpiCell}
                />
                <MetricBlock
                  label={L('نقاط الولاء', 'Loyalty points', 'Points fidélité')}
                  value={pointsVal}
                  level="C"
                  style={isEmbedded ? styles.kpiCellEmbedded : styles.kpiCell}
                />
              </View>

              <MadarSection title={L('بيانات العميل', 'Customer profile', 'Profil client')}>
                <MadarSurface padded={false}>
                  <View style={styles.metaGrid}>
                    {profileMetaCells.map((cell) => (
                      <View
                        key={cell.label}
                        style={[
                          styles.metaCell,
                          cell.full && { width: '100%' },
                          { borderColor: c.borderSubtle },
                        ]}
                      >
                        <Text style={[styles.metaLabel, { color: c.textMuted }]}>{cell.label}</Text>
                        {typeof cell.value === 'string' ? (
                          <Text style={[styles.metaValue, { color: c.text }]} numberOfLines={cell.full ? 4 : 2}>
                            {cell.value}
                          </Text>
                        ) : (
                          cell.value
                        )}
                      </View>
                    ))}
                  </View>
                </MadarSurface>
              </MadarSection>

              <MadarSection
                title={L('أرقام الهاتف', 'Phone numbers', 'Numéros de téléphone')}
                action={
                  canManageCustomers ? (
                    <AppButton
                      title={t('customers.create.addAnotherPhone')}
                      size="sm"
                      variant="secondary"
                      leftIcon="add"
                      onPress={() => {
                        setPhoneTarget(null);
                        setPhoneForm({ phone: '', label: 'whatsapp', notes: '' });
                        setPhoneError(null);
                        setPhoneModalOpen(true);
                      }}
                    />
                  ) : undefined
                }
              >
                <MadarSurface padded={false}>
                  {phonesLoading ? <DenseRow primary={t('Loading...')} showDivider={false} /> : null}
                  {!phonesLoading && phones.length === 0 ? (
                    <DenseRow
                      primary={primaryPhone ? `\u2066${primaryPhone}\u2069` : 'لا توجد أرقام إضافية'}
                      secondary="الرقم الأساسي المسجل للعميل"
                      trailing={primaryPhone ? <AppBadge label="أساسي" tone="success" /> : undefined}
                      showDivider={false}
                    />
                  ) : null}
                  {phones.map((ph, idx) => (
                    <View
                      key={String(ph.id)}
                      style={[
                        styles.subItemRow,
                        idx < phones.length - 1 && { borderBottomWidth: 1, borderBottomColor: c.borderSubtle },
                      ]}
                    >
                      <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
                        <Text style={{ ...textStart, fontFamily: fonts.bold, color: c.text }}>
                          {`\u2066${ph.phone}\u2069`}
                        </Text>
                        {ph.is_primary ? <AppBadge label="أساسي" tone="success" dot /> : null}
                      </View>
                      {ph.label || ph.notes ? (
                        <Text style={[styles.note, { color: c.textMuted }]}>{[ph.label, ph.notes].filter(Boolean).join('\u200F · \u200F')}</Text>
                      ) : null}
                      {canManageCustomers ? (
                        <View style={styles.actions}>
                          <AppButton
                            title="تعديل"
                            size="sm"
                            variant="secondary"
                            onPress={() => {
                              setPhoneTarget(ph);
                              setPhoneForm({
                                phone: ph.phone ?? '',
                                label: ph.label || 'whatsapp',
                                notes: ph.notes || '',
                              });
                              setPhoneError(null);
                              setPhoneModalOpen(true);
                            }}
                          />
                          {!ph.is_primary ? (
                            <>
                              <AppButton
                                title="تعيين كأساسي"
                                size="sm"
                                variant="secondary"
                                onPress={() => void makePrimaryPhone(String(ph.id))}
                              />
                              <AppButton
                                title="حذف"
                                size="sm"
                                variant="dangerGhost"
                                onPress={() => void removePhone(String(ph.id))}
                              />
                            </>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  ))}
                </MadarSurface>
              </MadarSection>

              <MadarSection
                title={t('customers.addresses.title')}
                action={
                  canManageCustomers ? (
                    <AppButton
                      title={t('customers.addresses.add')}
                      size="sm"
                      variant="secondary"
                      leftIcon="add"
                      onPress={() => openAddressEditor(item)}
                      disabled={addressesLoading}
                    />
                  ) : undefined
                }
              >
                <MadarSurface padded={false}>
                  {addressesLoading ? <DenseRow primary={t('Loading...')} showDivider={false} /> : null}
                  {addressesError ? <AppErrorState message={addressesError} onRetry={() => void loadAddresses()} /> : null}
                  {!addressesLoading && addresses.length === 0 ? (
                    <DenseRow
                      primary={t('customers.addresses.empty.title')}
                      secondary={t('customers.addresses.empty.description')}
                      showDivider={false}
                    />
                  ) : null}
                  {addresses.map((address, idx) => (
                    <View
                      key={address.id}
                      style={[
                        styles.subItemRow,
                        idx < addresses.length - 1 && { borderBottomWidth: 1, borderBottomColor: c.borderSubtle },
                      ]}
                    >
                      <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
                        <Text style={{ ...textStart, fontFamily: fonts.bold, color: c.text }}>
                          {address.label || t('customers.addresses.fallbackLabel')}
                        </Text>
                        {address.is_default ? <AppBadge label={t('customers.addresses.default')} tone="success" dot /> : null}
                      </View>
                      <Text style={{ ...textStart, color: c.text }}>
                        {[address.address_line_1, address.address_line_2, address.area, address.city, address.delivery_zone?.name]
                          .filter(Boolean)
                          .join('\u200F · \u200F')}
                      </Text>
                      {address.notes ? <Text style={[styles.note, { color: c.textMuted }]}>{address.notes}</Text> : null}
                      {canManageCustomers ? (
                        <View style={styles.actions}>
                          <AppButton
                            title={t('customers.addresses.editTitle')}
                            size="sm"
                            variant="secondary"
                            onPress={() => openAddressEditor(item, address)}
                          />
                          {!address.is_default ? (
                            <AppButton
                              title={t('customers.addresses.setDefault')}
                              size="sm"
                              variant="secondary"
                              onPress={() => { setAddressDefaultTarget(address); setAddressDefaultOpen(true); }}
                            />
                          ) : null}
                          <AppButton
                            title={t('customers.addresses.deleteTitle')}
                            size="sm"
                            variant="dangerGhost"
                            onPress={() => { setAddressDeleteTarget(address); setAddressDeleteOpen(true); }}
                          />
                        </View>
                      ) : null}
                    </View>
                  ))}
                </MadarSurface>
              </MadarSection>

              {(paymentsLoading || paymentRows.length > 0) ? (
                <MadarSection title={L('سجل الديون والرصيد', 'Debt & balance ledger', 'Historique des dettes et soldes')}>
                  <MadarSurface padded={false}>
                    {paymentsLoading ? <DenseRow primary={t('Loading...')} showDivider={false} /> : null}
                    {!paymentsLoading && paymentRows.slice(0, 25).map((row, idx, arr) => (
                      <FinancialRow
                        key={String(row.id)}
                        primary={paymentEntryLabel(row.entry_type)}
                        secondary={row.payment_date ? calendarDateText(row.payment_date) : dateText(row.created_at)}
                        meta={
                          [
                            row.invoice_number ? `\u2066${row.invoice_number}\u2069` : null,
                            row.vault_name ? `\u2066${row.vault_name}\u2069` : null,
                          ]
                            .filter(Boolean)
                            .join('\u200F • \u200F') || undefined
                        }
                        amount={Number(row.amount ?? 0)}
                        currency="ج.م"
                        showDivider={idx < arr.length - 1}
                      />
                    ))}
                  </MadarSurface>
                </MadarSection>
              ) : null}

              {(loyaltyLoading || loyaltyRows.length > 0) ? (
                <MadarSection title={L('سجل نقاط الولاء', 'Loyalty points history', 'Historique des points de fidélité')}>
                  <MadarSurface padded={false}>
                    {loyaltyLoading ? <DenseRow primary={t('Loading...')} showDivider={false} /> : null}
                    {!loyaltyLoading && loyaltyRows.map((row, idx) => {
                      const earned = Number(row.points_earned ?? 0);
                      const redeemed = Number(row.points_redeemed ?? 0);
                      const deltaLabel = earned > 0 ? `\u2066+${earned}\u2069 ${L('نقطة', 'pts', 'pts')}` : `\u2066-${redeemed}\u2069 ${L('نقطة', 'pts', 'pts')}`;
                      return (
                        <DenseRow
                          key={String(row.id)}
                          primary={loyaltyEntryTitle(row)}
                          secondary={dateText(row.created_at)}
                          trailing={<AppBadge label={deltaLabel} tone={earned > 0 ? 'success' : 'warning'} />}
                          showDivider={idx < loyaltyRows.length - 1}
                        />
                      );
                    })}
                  </MadarSurface>
                </MadarSection>
              ) : null}

              {(activityLoading || customerSales.length > 0) ? (
                <MadarSection title={`${L('فواتير العميل', 'Customer invoices', 'Factures client')} (${customerSales.length})`}>
                  <MadarSurface padded={false}>
                    {activityLoading ? <DenseRow primary={t('Loading...')} showDivider={false} /> : null}
                    {!activityLoading &&
                      customerSales.map((sale, sIdx) => {
                        const sId = Number(sale.id ?? 0);
                        const inv = String(sale.invoice_number ?? sId);
                        return (
                          <FinancialRow
                            key={`csale-${sId || sIdx}`}
                            primary={`${L('فاتورة', 'Invoice', 'Facture')} \u2066${inv}\u2069`}
                            secondary={`${saleStatusLabel(String(sale.status ?? ''))}\u200F · \u200F${dateText(String(sale.sale_date ?? sale.created_at ?? ''))}`}
                            amount={Number(sale.total ?? 0)}
                            currency="ج.م"
                            showDivider={sIdx < customerSales.length - 1}
                            onPress={
                              sId
                                ? () => navigation.navigate('SaleDetail', { id: sId, invoice: inv })
                                : undefined
                            }
                          />
                        );
                      })}
                  </MadarSurface>
                </MadarSection>
              ) : null}

              {(activityLoading || customerDeliveries.length > 0) ? (
                <MadarSection title={`${L('طلبات التوصيل', 'Delivery orders', 'Commandes de livraison')} (${customerDeliveries.length})`}>
                  <MadarSurface padded={false}>
                    {activityLoading ? <DenseRow primary={t('Loading...')} showDivider={false} /> : null}
                    {!activityLoading &&
                      customerDeliveries.map((deliv, dIdx) => {
                        const dId = String(deliv.id ?? '');
                        const saleObj = deliv.sale as { invoice_number?: string } | undefined;
                        return (
                          <FinancialRow
                            key={`cdeliv-${dId || dIdx}`}
                            primary={saleObj?.invoice_number ? `توصيل فاتورة \u2066${saleObj.invoice_number}\u2069` : `طلب توصيل \u2066#${dId.slice(0, 8).toUpperCase()}\u2069`}
                            secondary={`${deliveryStatusLabel(String(deliv.status ?? ''))}\u200F · \u200F${dateText(String(deliv.created_at ?? ''))}`}
                            amount={Number(deliv.delivery_fee ?? 0)}
                            currency="ج.م"
                            showDivider={dIdx < customerDeliveries.length - 1}
                            onPress={
                              dId
                                ? () => navigation.navigate('DeliveryDetail', { id: dId })
                                : undefined
                            }
                          />
                        );
                      })}
                  </MadarSurface>
                </MadarSection>
              ) : null}

              {(() => {
                const emptySections: { key: string; title: string; subtitle: string }[] = [];
                if (!paymentsLoading && paymentRows.length === 0) {
                  emptySections.push({
                    key: 'payments',
                    title: L('سجل الديون والرصيد', 'Debt & balance ledger', 'Historique des dettes et soldes'),
                    subtitle: L('لا توجد حركات مسجلة.', 'No recorded transactions.', 'Aucune transaction enregistrée.'),
                  });
                }
                if (!loyaltyLoading && loyaltyRows.length === 0) {
                  emptySections.push({
                    key: 'loyalty',
                    title: L('سجل نقاط الولاء', 'Loyalty points history', 'Historique des points de fidélité'),
                    subtitle: L('لا توجد حركات ولاء مسجلة.', 'No loyalty transactions recorded.', 'Aucune transaction de fidélité enregistrée.'),
                  });
                }
                if (!activityLoading && customerSales.length === 0) {
                  emptySections.push({
                    key: 'sales',
                    title: L('فواتير العميل', 'Customer invoices', 'Factures client'),
                    subtitle: L('لا توجد فواتير مبيعات مسجلة لهذا العميل.', 'No sales invoices recorded for this customer.', 'Aucune facture de vente enregistrée pour ce client.'),
                  });
                }
                if (!activityLoading && customerDeliveries.length === 0) {
                  emptySections.push({
                    key: 'deliveries',
                    title: L('طلبات التوصيل', 'Delivery orders', 'Commandes de livraison'),
                    subtitle: L('لا توجد طلبات توصيل مسجلة لهذا العميل.', 'No delivery orders recorded for this customer.', 'Aucune commande de livraison enregistrée pour ce client.'),
                  });
                }
                if (emptySections.length === 0) return null;
                return (
                  <MadarSection title={L('السجلات الإضافية', 'Additional History', 'Historique complémentaire')}>
                    <MadarSurface padded={false}>
                      {emptySections.map((sec, idx) => (
                        <DenseRow
                          key={sec.key}
                          primary={sec.title}
                          secondary={sec.subtitle}
                          trailing={<AppBadge label="0" tone="default" />}
                          showDivider={idx < emptySections.length - 1}
                        />
                      ))}
                    </MadarSurface>
                  </MadarSection>
                );
              })()}
            </>
          );
        }}
      </DetailScreen>

      <AppBottomSheet
        visible={editOpen}
        onClose={() => !editSaving && setEditOpen(false)}
        title={t('customers.update.title')}
        size="form"
        footer={
          <View style={styles.actions}>
            <AppButton title={t('Cancel')} variant="secondary" style={{ flex: 1 }} disabled={editSaving} onPress={() => setEditOpen(false)} />
            <AppButton title="حفظ التعديل" style={{ flex: 1 }} onPress={() => void saveEdit()} loading={editSaving} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput label={t('customers.create.name')} value={editForm.name} onChangeText={(value) => setEditForm((f) => ({ ...f, name: value }))} />
          <AppInput label={t('customers.create.phone')} value={editForm.phone} onChangeText={(value) => setEditForm((f) => ({ ...f, phone: value }))} keyboardType="phone-pad" maxLength={20} />
          {phoneMatch ? <AppInlineAlert message={t(phoneMatch.kind === 'exact' ? 'customers.update.phoneExactMatch' : 'customers.update.phoneSimilarMatch')} /> : null}
          <AppInput label={t('customers.create.email')} value={editForm.email} onChangeText={(value) => setEditForm((f) => ({ ...f, email: value }))} keyboardType="email-address" />
          <AppInput label={t('Credit limit')} value={editForm.credit_limit} onChangeText={(value) => setEditForm((f) => ({ ...f, credit_limit: value }))} keyboardType="decimal-pad" placeholder={t('Credit limit optional')} />
          <AppInput label={t('customers.create.notes')} value={editForm.notes} onChangeText={(value) => setEditForm((f) => ({ ...f, notes: value }))} multiline numberOfLines={3} />
          {viewMode === 'global' ? (
            <AppSelect
              label={t('customers.create.branch')}
              value={editForm.branch_id}
              options={[
                { label: '—', value: '' },
                ...branches.map((branch) => ({ label: branch.name, value: branch.id })),
              ]}
              onChange={(value) => setEditForm((f) => ({ ...f, branch_id: value }))}
            />
          ) : null}
          {editError ? <AppBanner tone="danger" message={editError} /> : null}
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={addressOpen}
        onClose={closeAddressEditor}
        title={addressTarget ? t('customers.addresses.editTitle') : t('customers.addresses.addTitle')}
        size="form"
        footer={
          addressNeedsReview ? (
            <AppButton title={t('customers.addresses.closeAndReview')} variant="secondary" onPress={closeAddressEditor} />
          ) : (
            <View style={styles.actions}>
              <AppButton title={t('Cancel')} variant="secondary" style={{ flex: 1 }} disabled={addressSaving} onPress={closeAddressEditor} />
              <AppButton title={t('customers.addresses.saveAddress')} style={{ flex: 1 }} onPress={() => void saveAddress()} loading={addressSaving} />
            </View>
          )
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label={t('customers.form.addressLabel')}
            value={addressForm.label}
            onChangeText={(value) => setAddressForm((current) => ({ ...current, label: value }))}
            maxLength={255}
            editable={!addressNeedsReview}
          />
          <AppInput
            label={t('customers.form.address')}
            value={addressForm.address_line_1}
            onChangeText={(value) => setAddressForm((current) => ({ ...current, address_line_1: value }))}
            placeholder={t('customers.form.addressPlaceholder')}
            required
            maxLength={255}
            editable={!addressNeedsReview}
          />
          <AppInput
            label={t('customers.form.addressDetails')}
            value={addressForm.address_line_2}
            onChangeText={(value) => setAddressForm((current) => ({ ...current, address_line_2: value }))}
            maxLength={255}
            editable={!addressNeedsReview}
          />
          <AppInput label={t('customers.form.city')} value={addressForm.city} onChangeText={(value) => setAddressForm((current) => ({ ...current, city: value }))} maxLength={255} editable={!addressNeedsReview} />
          <AppInput label={t('customers.form.area')} value={addressForm.area} onChangeText={(value) => setAddressForm((current) => ({ ...current, area: value }))} maxLength={255} editable={!addressNeedsReview} />
          <AppSelect
            label={deliveryZonesLoading ? t('customers.form.deliveryZoneLoading') : t('customers.form.deliveryZone')}
            value={addressForm.delivery_zone_id}
            options={[
              { label: t('customers.form.noZone'), value: '' },
              ...deliveryZones.map((zone) => ({
                label: `${zone.name}${zone.delivery_fee != null ? ` · ${money(zone.delivery_fee)}` : ''}`,
                value: zone.id,
              })),
            ]}
            onChange={(value) => setAddressForm((current) => ({ ...current, delivery_zone_id: value }))}
          />
          <AppInput
            label={t('customers.form.addressNotes')}
            value={addressForm.notes}
            onChangeText={(value) => setAddressForm((current) => ({ ...current, notes: value }))}
            multiline
            numberOfLines={3}
            editable={!addressNeedsReview}
          />
          <AppSelect
            label={t('customers.form.setDefault')}
            value={addressForm.is_default ? 'yes' : 'no'}
            options={[{ label: t('Yes'), value: 'yes' }, { label: t('No'), value: 'no' }]}
            onChange={(value) => setAddressForm((current) => ({ ...current, is_default: value === 'yes' }))}
          />
          {addressError ? <AppBanner tone="danger" message={addressError} /> : null}
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={balanceOpen}
        onClose={closeBalanceAdjustment}
        title={t('Add Balance')}
        size="form"
        footer={
          balanceNeedsReview ? (
            <AppButton title={t('customers.balance.closeAndReview')} variant="secondary" onPress={closeBalanceAdjustment} />
          ) : (
            <View style={styles.actions}>
              <AppButton title={t('Cancel')} variant="secondary" style={{ flex: 1 }} onPress={closeBalanceAdjustment} />
              <AppButton
                title={t('Save')}
                style={{ flex: 1 }}
                onPress={() => setBalanceConfirmOpen(true)}
                disabled={!Number.isFinite(Number(balanceAmount)) || Number(balanceAmount) < 0.01 || (balanceType === 'debit' && !balanceNotes.trim())}
              />
            </View>
          )
        }
      >
        <View style={{ gap: spacing.md }}>
          <Text style={[styles.note, { color: c.textMuted }]}>{t('Add balance to customer')} {balanceCustomerName}</Text>
          <View style={styles.actions}>
            <AppButton
              title={t('Credit (+ Balance)')}
              variant={balanceType === 'credit' ? 'primary' : 'secondary'}
              onPress={() => { setBalanceType('credit'); setBalanceError(null); }}
              disabled={balanceNeedsReview}
            />
            <AppButton
              title={t('Debit (+ Debt)')}
              variant={balanceType === 'debit' ? 'danger' : 'secondary'}
              onPress={() => { setBalanceType('debit'); setBalanceError(null); }}
              disabled={balanceNeedsReview}
            />
          </View>
          {balanceType === 'debit' ? <AppBanner tone="warning" message={t('Manual debt warning')} /> : null}
          <AppInput
            label={t('Amount')}
            value={balanceAmount}
            onChangeText={(value) => { setBalanceAmount(value); setBalanceError(null); }}
            keyboardType="decimal-pad"
            required
            editable={!balanceNeedsReview}
          />
          <AppInput
            label={t('Notes')}
            value={balanceNotes}
            onChangeText={(value) => { setBalanceNotes(value); setBalanceError(null); }}
            multiline
            numberOfLines={3}
            maxLength={2000}
            required={balanceType === 'debit'}
            editable={!balanceNeedsReview}
          />
          {balanceError ? <AppBanner tone="danger" message={balanceError} /> : null}
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={walletOpen} onClose={() => setWalletOpen(false)} title="محفظة العميل" size="form">
        <View style={{ gap: spacing.md }}>
          <MetricBlock label="رصيد المحفظة الحالي" value={walletBalance} currency="ج.م" level="A" tone="positive" />
          {walletError ? <AppBanner tone="danger" message={walletError} /> : null}
          {canManageWallet ? (
            <>
              <View style={styles.actions}>
                <AppButton
                  title="إيداع"
                  variant={walletAction === 'deposit' ? 'primary' : 'secondary'}
                  onPress={() => {
                    setWalletAction('deposit');
                    walletClientUuidRef.current = null;
                  }}
                />
                <AppButton
                  title="سحب"
                  variant={walletAction === 'withdraw' ? 'danger' : 'secondary'}
                  onPress={() => {
                    setWalletAction('withdraw');
                    walletClientUuidRef.current = null;
                  }}
                />
              </View>
              <AppInput label="المبلغ" value={walletAmount} onChangeText={setWalletAmount} keyboardType="decimal-pad" />
              {walletAction === 'withdraw' && Number(walletAmount) > walletBalance + 0.0001 ? (
                <AppInlineAlert message="مبلغ السحب يتجاوز رصيد المحفظة الحالي." />
              ) : null}
              {walletPaymentSources.length > 0 ? (
                <>
                  <RegisterDrawerSessionPicker
                    visible={walletOpen}
                    branchId={walletBranchId || activeBranch?.id || null}
                    hideWhenEmpty
                    value={walletDrawerSessionId}
                    onChange={(sessionId, session) => {
                      setWalletDrawerSessionId(sessionId);
                      setWalletDrawerSession(session);
                      if (session?.drawer?.financial_account_id) {
                        const match = walletPaymentSources.find(
                          (source) => String(source.id) === String(session.drawer?.financial_account_id),
                        );
                        if (match) setWalletAccountId(String(match.id));
                      }
                    }}
                    onAvailabilityChange={({ sessions }) => setWalletDrawerCount(sessions.length)}
                  />
                  {(() => {
                    const walletOptions = walletPaymentSources
                      .filter((source) => {
                        if (!isCashDrawerPaymentSource(source) || walletDrawerCount === 0) return true;
                        return walletDrawerSession?.drawer?.financial_account_id
                          ? String(source.id) === String(walletDrawerSession.drawer.financial_account_id)
                          : false;
                      })
                      .map((source) => ({
                        label: [source.name, source.provider_name, source.masked_identifier].filter(Boolean).join(' · ') || 'حساب مالي',
                        value: String(source.id),
                      }));
                    const safeWalletValue = walletOptions.some((opt) => opt.value === walletAccountId)
                      ? walletAccountId
                      : (walletOptions[0]?.value ?? '');
                    if (safeWalletValue !== walletAccountId && safeWalletValue) {
                      setTimeout(() => setWalletAccountId(safeWalletValue), 0);
                    }
                    return (
                      <AppSelect
                        label="الحساب المالي *"
                        value={safeWalletValue}
                        options={walletOptions}
                        onChange={setWalletAccountId}
                        placeholder="اختر الحساب المالي"
                      />
                    );
                  })()}
                </>
              ) : null}
              <AppInput label="الوصف" value={walletDescription} onChangeText={setWalletDescription} />
              <AppButton
                title={walletAction === 'deposit' ? 'تأكيد الإيداع' : 'تأكيد السحب'}
                variant={walletAction === 'deposit' ? 'primary' : 'danger'}
                onPress={() => setWalletConfirmOpen(true)}
                disabled={
                  !Number(walletAmount) ||
                  Number(walletAmount) <= 0 ||
                  (walletAction === 'withdraw' && Number(walletAmount) > walletBalance + 0.0001) ||
                  !walletAccountId ||
                  walletLoading
                }
              />
            </>
          ) : null}
          <MadarSection title="آخر عمليات المحفظة">
            <MadarSurface padded={false}>
              {walletTransactions.length === 0 ? (
                <DenseRow primary={walletLoading ? 'جاري التحميل...' : 'لا توجد عمليات مسجلة'} showDivider={false} />
              ) : (
                walletTransactions.map((tx, idx) => (
                  <FinancialRow
                    key={String(tx.id)}
                    primary={walletTypeLabel(tx.type)}
                    secondary={dateText(tx.created_at)}
                    meta={`الرصيد بعد: ${money(tx.balance_after ?? 0)}`}
                    amount={Number(tx.amount ?? 0)}
                    currency="ج.م"
                    status={<AppBadge label={walletTypeLabel(tx.type)} tone={tx.type === 'deposit' || tx.type === 'refund' ? 'success' : 'warning'} />}
                    showDivider={idx < walletTransactions.length - 1}
                  />
                ))
              )}
            </MadarSurface>
          </MadarSection>
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={debtOpen}
        onClose={() => setDebtOpen(false)}
        title="تحصيل دين العميل"
        size="form"
        footer={
          <View style={styles.actions}>
            <AppButton title={t('Cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setDebtOpen(false)} />
            <AppButton
              title="تأكيد التحصيل"
              style={{ flex: 1 }}
              onPress={() => setDebtConfirmOpen(true)}
              disabled={!Number(debtAmount) || Number(debtAmount) <= 0 || !debtPaymentAccountId}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput label="المبلغ" value={debtAmount} onChangeText={setDebtAmount} keyboardType="decimal-pad" />
          {(debtLayawayCount > 0 || debtCreditSales.length > 0) ? (
            <Text style={[styles.note, { color: c.textMuted }]}>يُوزَّع المبلغ أولاً على خطط التقسيط النشطة ثم فواتير الآجل المفتوحة.</Text>
          ) : null}
          <View style={styles.actions}>
            <AppButton title="توزيع تلقائي" size="sm" variant={debtTarget === 'auto' ? 'primary' : 'secondary'} onPress={() => setDebtTarget('auto')} />
            {debtCreditSales.map((sale) => (
              <AppButton
                key={sale.id}
                title={`\u2066${sale.invoice_number || `#${sale.id}`}\u2069 (${money(sale.remaining)})`}
                size="sm"
                variant={debtTarget === String(sale.id) ? 'primary' : 'secondary'}
                onPress={() => {
                  setDebtTarget(String(sale.id));
                  setDebtAmount(String(Number(sale.remaining.toFixed(2))));
                }}
              />
            ))}
          </View>
          {debtPaymentSources.length > 0 ? (
            <>
              <RegisterDrawerSessionPicker
                visible={debtOpen}
                branchId={debtBranchId || activeBranch?.id || null}
                hideWhenEmpty
                value={drawerSessionId}
                onChange={(sessionId, session) => {
                  setDrawerSessionId(sessionId);
                  setDrawerSession(session);
                  if (session?.drawer?.financial_account_id) {
                    const match = debtPaymentSources.find((source) => String(source.id) === String(session.drawer?.financial_account_id));
                    if (match) setDebtPaymentAccountId(String(match.id));
                  }
                }}
                onAvailabilityChange={({ sessions }) => setDrawerSessionCount(sessions.length)}
              />
              {(() => {
                const debtOptions = debtPaymentSources
                  .filter((source) => {
                    if (!isCashDrawerPaymentSource(source) || drawerSessionCount === 0) return true;
                    return drawerSession?.drawer?.financial_account_id
                      ? String(source.id) === String(drawerSession.drawer.financial_account_id)
                      : false;
                  })
                  .map((source) => ({
                    label: [source.name, source.provider_name, source.masked_identifier].filter(Boolean).join(' · ') || 'حساب تحصيل',
                    value: String(source.id),
                  }));
                const safeDebtValue = debtOptions.some((opt) => opt.value === debtPaymentAccountId)
                  ? debtPaymentAccountId
                  : (debtOptions[0]?.value ?? '');
                if (safeDebtValue !== debtPaymentAccountId && safeDebtValue) {
                  setTimeout(() => setDebtPaymentAccountId(safeDebtValue), 0);
                }
                return (
                  <AppSelect
                    label="حساب التحصيل"
                    value={safeDebtValue}
                    options={debtOptions}
                    onChange={setDebtPaymentAccountId}
                    placeholder="اختر حساب التحصيل"
                  />
                );
              })()}
            </>
          ) : null}
          <AppInput label="ملاحظات" value={debtNotes} onChangeText={setDebtNotes} />
          {debtError ? <AppBanner tone="danger" message={debtError} /> : null}
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={addressDeleteOpen}
        title={t('customers.addresses.deleteTitle')}
        message={t('customers.addresses.deleteConfirm', { label: addressDeleteTarget?.label || t('customers.addresses.fallbackLabel') })}
        confirmLabel={t('Delete')}
        loading={addressActionSaving}
        variant="danger"
        onConfirm={() => void deleteAddress()}
        onCancel={() => { setAddressDeleteOpen(false); setAddressDeleteTarget(null); }}
      />

      <ConfirmDialog
        visible={addressDefaultOpen}
        title={t('customers.addresses.setDefault')}
        message={t('customers.addresses.setDefaultConfirm')}
        confirmLabel={t('customers.addresses.setDefault')}
        loading={addressActionSaving}
        onConfirm={() => void setAddressAsDefault()}
        onCancel={() => { setAddressDefaultOpen(false); setAddressDefaultTarget(null); }}
      />

      <ConfirmDialog
        visible={balanceConfirmOpen}
        title={balanceType === 'credit' ? t('customers.balance.confirmCreditTitle') : t('customers.balance.confirmDebitTitle')}
        message={balanceType === 'credit'
          ? t('customers.balance.confirmCredit', { amount: money(Number(balanceAmount)) })
          : t('customers.balance.confirmDebit', { amount: money(Number(balanceAmount)) })}
        confirmLabel={t('Save')}
        loading={balanceSubmitting}
        variant={balanceType === 'debit' ? 'danger' : 'primary'}
        onConfirm={() => void submitBalanceAdjustment()}
        onCancel={() => setBalanceConfirmOpen(false)}
      />

      <ConfirmDialog
        visible={debtConfirmOpen}
        title="تأكيد تحصيل الدين"
        message={`سيتم تحصيل ${money(debtAmount)} وتسجيلها في الخزينة المحددة.`}
        confirmLabel="تحصيل"
        loading={debtSubmitting}
        variant="primary"
        onConfirm={() => void submitDebtCollection()}
        onCancel={() => setDebtConfirmOpen(false)}
      />

      <ConfirmDialog
        visible={walletConfirmOpen}
        title={walletAction === 'deposit' ? 'تأكيد إيداع المحفظة' : 'تأكيد سحب المحفظة'}
        message={`${walletAction === 'deposit' ? 'سيتم إيداع' : 'سيتم سحب'} ${money(walletAmount)}. يتطلب ذلك وردية مفتوحة في الفرع الحالي.`}
        confirmLabel="تأكيد"
        loading={walletSubmitting}
        variant={walletAction === 'withdraw' ? 'danger' : 'primary'}
        onConfirm={() => void submitWalletAction()}
        onCancel={() => setWalletConfirmOpen(false)}
      />

      <AppBottomSheet
        visible={loyaltyOpen}
        onClose={() => !loyaltySubmitting && setLoyaltyOpen(false)}
        title="تعديل نقاط الولاء"
        size="form"
        footer={
          <View style={styles.actions}>
            <AppButton title={t('Cancel')} variant="secondary" style={{ flex: 1 }} disabled={loyaltySubmitting} onPress={() => setLoyaltyOpen(false)} />
            <AppButton title="حفظ تعديل النقاط" style={{ flex: 1 }} onPress={() => void submitLoyaltyAdjust()} loading={loyaltySubmitting} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label="قيمة التعديل (موجب للإضافة / سالب للخصم) *"
            value={loyaltyDelta}
            onChangeText={setLoyaltyDelta}
            keyboardType="numeric"
            placeholder="مثال: 50 أو -20"
          />
          <AppInput
            label="السبب / الوصف"
            value={loyaltyReason}
            onChangeText={setLoyaltyReason}
            placeholder="تعديل يدوي"
          />
          {loyaltyError ? <AppBanner tone="danger" message={loyaltyError} /> : null}
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={phoneModalOpen}
        onClose={() => !phoneSaving && setPhoneModalOpen(false)}
        title={phoneTarget ? 'تعديل رقم الهاتف' : 'إضافة رقم هاتف'}
        size="form"
        footer={
          <View style={styles.actions}>
            <AppButton title={t('Cancel')} variant="secondary" style={{ flex: 1 }} disabled={phoneSaving} onPress={() => setPhoneModalOpen(false)} />
            <AppButton title={t('Save')} style={{ flex: 1 }} onPress={() => void savePhone()} loading={phoneSaving} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label={t('customers.create.phone')}
            value={phoneForm.phone}
            onChangeText={(phone) => setPhoneForm((f) => ({ ...f, phone }))}
            keyboardType="phone-pad"
            maxLength={20}
            required
          />
          <AppInput
            label={t('Type')}
            value={phoneForm.label}
            onChangeText={(label) => setPhoneForm((f) => ({ ...f, label }))}
          />
          <AppInput
            label={t('customers.create.notesOptional')}
            value={phoneForm.notes}
            onChangeText={(notes) => setPhoneForm((f) => ({ ...f, notes }))}
          />
          {phoneError ? <AppBanner tone="danger" message={phoneError} /> : null}
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={deleteConfirmOpen}
        title="حذف العميل"
        message="هل تريد حذف هذا العميل نهائياً؟"
        confirmLabel="حذف"
        variant="danger"
        loading={deleteSubmitting}
        onConfirm={() => void handleDeleteCustomer()}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </>
  );
}

function createStyles() {
  return StyleSheet.create({
    actions: { ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
    note: { ...textStart, fontSize: typography.small, fontFamily: fonts.medium },
    heroTop: {
      ...flexRow,
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    heroIdentity: {
      ...flexRow,
      alignItems: 'flex-start',
      gap: spacing.md,
      flex: 1,
      minWidth: 0,
    },
    heroAvatar: {
      width: 44,
      height: 44,
      borderRadius: radius.lg,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    heroCopy: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    heroBadges: {
      ...flexRow,
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    heroName: {
      ...textStart,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.h3,
    },
    heroSub: {
      ...textStart,
      fontFamily: fonts.medium,
      fontSize: typography.small,
    },
    heroActionsWrap: {
      paddingTop: spacing.md,
      borderTopWidth: 1,
    },
    kpiGrid: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    kpiCell: {
      flexGrow: 1,
      flexBasis: '22%',
      minWidth: 148,
    },
    kpiCellEmbedded: {
      flexGrow: 1,
      flexBasis: '45%',
      minWidth: 148,
    },
    metaGrid: {
      ...flexRow,
      flexWrap: 'wrap',
    },
    metaCell: {
      width: '50%',
      flexGrow: 1,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderRightWidth: StyleSheet.hairlineWidth,
      gap: 4,
    },
    metaLabel: {
      ...textStart,
      fontFamily: fonts.medium,
      fontSize: typography.tiny,
    },
    metaValue: {
      ...textStart,
      fontFamily: fonts.bold,
      fontSize: typography.body,
    },
    subItemRow: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: spacing.xs,
    },
  });
}

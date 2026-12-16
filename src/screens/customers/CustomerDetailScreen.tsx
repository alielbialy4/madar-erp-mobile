import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { textStart, flexRow } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { customersAPI } from '@/api/customers';
import { walletAPI, type WalletTransaction } from '@/api/wallet';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { shiftsAPI } from '@/api/shifts';
import { useBranchStore } from '@/store/branchStore';
import { AppBadge, AppButton, AppInput, AppListItem, AppSectionHeader, AppSelect } from '@/components/ui';
import { AppErrorState, ConfirmDialog } from '@/components/feedback';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import type { Customer } from '@/types/api';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText, money } from '@/utils/format';
import { completeIdempotencyAttempt, idempotencyKeyForAttempt, resolveIdempotencyAttemptAfterError } from '@/utils/idempotencyAttempt';
import { canWithdrawWalletAmount } from '@/utils/walletWithdrawal';
import { formatLoyaltyTransactionPointsLabel, type LoyaltyTransactionRow } from '@/utils/posCustomerBalance';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { isCashDrawerPaymentSource, registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';
import { usePermissions } from '@/hooks/usePermissions';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { createUuid } from '@/utils/uuid';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';

type RefreshAction = () => void;

type WalletAction = 'deposit' | 'withdraw';

function paymentEntryLabel(entryType?: string | null) {
  switch (entryType) {
    case 'debt_collection': return 'تحصيل دين';
    case 'manual_debt': return 'زيادة دين يدوية';
    case 'debt_increase': return 'مدين';
    case 'balance_credit': return 'إضافة رصيد';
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

export function CustomerDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const { can } = usePermissions();
  const canManageLoyalty = can('manage_loyalty');
  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', phone: '', email: '', credit_limit: '' });
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [walletAction, setWalletAction] = useState<WalletAction>('deposit');
  const [walletAmount, setWalletAmount] = useState('');
  const [walletDescription, setWalletDescription] = useState('');
  const [walletPaymentSources, setWalletPaymentSources] = useState<PaymentSource[]>([]);
  const [walletPaymentAccountId, setWalletPaymentAccountId] = useState('');
  const [walletDrawerSessionId, setWalletDrawerSessionId] = useState('');
  const [walletDrawerSession, setWalletDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [walletDrawerSessionCount, setWalletDrawerSessionCount] = useState(0);
  const [walletConfirmOpen, setWalletConfirmOpen] = useState(false);
  const [walletSubmitting, setWalletSubmitting] = useState(false);
  const walletClientUuidRef = useRef<string | null>(null);
  const [debtOpen, setDebtOpen] = useState(false);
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
  const [loyaltyOpen, setLoyaltyOpen] = useState(false);
  const [loyaltyLoading, setLoyaltyLoading] = useState(false);
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);
  const [loyaltyRows, setLoyaltyRows] = useState<Record<string, unknown>[]>([]);
  const [loyaltyDelta, setLoyaltyDelta] = useState('');
  const [loyaltyReason, setLoyaltyReason] = useState('');
  const [loyaltySubmitting, setLoyaltySubmitting] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  const [addressForm, setAddressForm] = useState({ label: '', address_line_1: '', area: '', city: '' });
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const refreshRef = useRef<RefreshAction | null>(null);
  const rawId = route.params?.id;
  const id = Number(rawId ?? 0);
  const hasValidId = rawId !== undefined && rawId !== null && rawId !== '' && !Number.isNaN(id);
  const styles = useMemo(() => createStyles(), []);

  const openEdit = useCallback((item: Customer, refresh: RefreshAction) => {
    refreshRef.current = refresh;
    setEditError(null);
    setEditForm({
      name: item.name ?? '',
      phone: item.phone ?? item.primary_phone ?? '',
      email: item.email ?? '',
      credit_limit: item.credit_limit != null && item.credit_limit !== '' ? String(item.credit_limit) : '',
    });
    setEditOpen(true);
  }, []);

  const saveEdit = useCallback(async () => {
    if (!editForm.name.trim() || !editForm.phone.trim()) {
      setEditError('اسم العميل ورقم الهاتف مطلوبان.');
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      const creditParsed = editForm.credit_limit.trim() === '' ? null : Number(editForm.credit_limit);
      if (editForm.credit_limit.trim() !== '' && (!Number.isFinite(creditParsed) || (creditParsed as number) < 0)) {
        setEditError('حد ائتمان غير صالح.');
        return;
      }
      await customersAPI.update(id, {
        name: editForm.name.trim(),
        phone: editForm.phone.trim(),
        email: editForm.email.trim() || undefined,
        credit_limit: creditParsed,
      });
      emitDomainInvalidation('customers', 'sales');
      setEditOpen(false);
      refreshRef.current?.();
    } catch (err) {
      setEditError(normalizeApiError(err).message);
    } finally {
      setEditSaving(false);
    }
  }, [editForm.credit_limit, editForm.email, editForm.name, editForm.phone, id]);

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

  const loadWalletPaymentSources = useCallback(async () => {
    if (!activeBranch?.id) {
      setWalletPaymentSources([]);
      return;
    }
    try {
      const response = await financialAccountsAPI.paymentSources({
        operation: walletAction === 'deposit' ? 'customer_wallet_deposit' : 'customer_wallet_withdrawal',
        branch_id: activeBranch.id,
        include_unavailable: true,
      });
      const rows = (response.data ?? []).filter((source) => source.is_available !== false);
      setWalletPaymentSources(rows);
      setWalletPaymentAccountId((current) => {
        if (current && rows.some((row) => String(row.id) === current)) return current;
        return String(rows.find((row) => row.is_default)?.id ?? rows[0]?.id ?? '');
      });
    } catch {
      setWalletPaymentSources([]);
    }
  }, [activeBranch?.id, walletAction]);

  const openWallet = useCallback((refresh: RefreshAction) => {
    refreshRef.current = refresh;
    setWalletOpen(true);
    setWalletAmount('');
    setWalletDescription('');
    setWalletPaymentAccountId('');
    setWalletDrawerSessionId('');
    setWalletDrawerSession(null);
    setWalletDrawerSessionCount(0);
    walletClientUuidRef.current = null;
    setWalletError(null);
    void loadWallet();
    void loadWalletPaymentSources();
  }, [loadWallet, loadWalletPaymentSources]);

  useEffect(() => {
    if (!walletOpen) return;
    void loadWalletPaymentSources();
  }, [walletOpen, loadWalletPaymentSources]);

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

  useEffect(() => {
    if (hasValidId) void loadPayments();
  }, [hasValidId, loadPayments]);

  const openDebtCollection = useCallback(async (item: Customer, refresh: RefreshAction) => {
    refreshRef.current = refresh;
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
    if (!activeBranch?.id) return;
    try {
      const response = await financialAccountsAPI.paymentSources({
        operation: 'customer_collection',
        branch_id: activeBranch.id,
        include_unavailable: true,
      });
      const rows = (response.data ?? []).filter((source) => source.is_available !== false);
      setDebtPaymentSources(rows);
      const cachedDrawerFaId = await (await import('@/services/storage/registerSessionContext')).getCachedSessionDrawerFaId({
        branchId: activeBranch.id,
      });
      const preferred =
        (cachedDrawerFaId ? rows.find((source) => String(source.id) === String(cachedDrawerFaId)) : undefined) ??
        rows.find((source) => isCashDrawerPaymentSource(source)) ??
        rows.find((source) => source.is_default) ??
        rows[0];
      if (preferred?.id) setDebtPaymentAccountId(String(preferred.id));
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
    setDebtSubmitting(true);
    setDebtError(null);
    try {
      const paymentSource = debtPaymentSources.find((source) => String(source.id) === debtPaymentAccountId);
      if (isCashDrawerPaymentSource(paymentSource) && drawerSessionCount > 0 && !drawerSessionId) {
        setDebtError('اختر درجاً مفتوحاً.');
        return;
      }
      const saleId = debtTarget !== 'auto' ? Number(debtTarget) : null;
      await customersAPI.recordDebtPayment(id, {
        amount: parsed,
        payment_method: paymentSource?.payment_method ?? 'cash',
        financial_account_id: debtPaymentAccountId || null,
        vault_id: paymentSource?.payment_method === 'cash' ? paymentSource.linked_vault_id ?? null : null,
        sale_id: saleId && !Number.isNaN(saleId) ? saleId : null,
        notes: debtNotes.trim() || undefined,
        idempotency_key: idempotencyKeyForAttempt(debtIdempotencyKeyRef),
        ...(isCashDrawerPaymentSource(paymentSource)
          ? await registerMoneyContextFromSession(drawerSession)
          : await (await import('@/services/storage/registerSessionContext')).registerMoneyContextFields()),
      });
      completeIdempotencyAttempt(debtIdempotencyKeyRef);
      emitDomainInvalidation('customers', 'sales', 'vaults', 'shifts');
      setDebtConfirmOpen(false);
      setDebtOpen(false);
      setDebtAmount('');
      setDebtNotes('');
      refreshRef.current?.();
      void loadPayments();
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(debtIdempotencyKeyRef, normalized);
      setDebtError(normalized.message);
    } finally {
      setDebtSubmitting(false);
    }
  }, [debtAmount, debtNotes, debtPaymentAccountId, debtPaymentSources, debtTarget, drawerSession, drawerSessionCount, drawerSessionId, id, loadPayments]);

  const loadLoyalty = useCallback(async () => {
    setLoyaltyLoading(true);
    setLoyaltyError(null);
    try {
      const res = await customersAPI.getLoyaltyTransactions(id, { per_page: 40 });
      setLoyaltyRows(extractArray<Record<string, unknown>>(res));
    } catch (err) {
      setLoyaltyError(normalizeApiError(err).message);
      setLoyaltyRows([]);
    } finally {
      setLoyaltyLoading(false);
    }
  }, [id]);

  const openLoyalty = useCallback(
    (refresh: RefreshAction) => {
      refreshRef.current = refresh;
      setLoyaltyOpen(true);
      setLoyaltyDelta('');
      setLoyaltyReason('');
      setLoyaltyError(null);
      void loadLoyalty();
    },
    [loadLoyalty],
  );

  const saveAddress = useCallback(async () => {
    if (!addressForm.address_line_1.trim()) {
      setAddressError('عنوان السطر الأول مطلوب.');
      return;
    }
    setAddressSaving(true);
    setAddressError(null);
    try {
      await customersAPI.addAddress(id, {
        label: addressForm.label.trim() || undefined,
        address_line_1: addressForm.address_line_1.trim(),
        area: addressForm.area.trim() || undefined,
        city: addressForm.city.trim() || undefined,
        is_default: false,
      });
      setAddressOpen(false);
      setAddressForm({ label: '', address_line_1: '', area: '', city: '' });
      emitDomainInvalidation('customers');
      refreshRef.current?.();
    } catch (err) {
      setAddressError(normalizeApiError(err).message);
    } finally {
      setAddressSaving(false);
    }
  }, [addressForm, id]);

  const setDefaultAddress = useCallback(
    async (addressId: string, refresh: RefreshAction) => {
      try {
        await customersAPI.setDefaultAddress(id, addressId);
        emitDomainInvalidation('customers');
        refresh();
      } catch (err) {
        setAddressError(normalizeApiError(err).message);
      }
    },
    [id],
  );

  const deleteAddress = useCallback(
    async (addressId: string, refresh: RefreshAction) => {
      try {
        await customersAPI.deleteAddress(id, addressId);
        emitDomainInvalidation('customers');
        refresh();
      } catch (err) {
        setAddressError(normalizeApiError(err).message);
      }
    },
    [id],
  );

  const submitLoyaltyAdjust = useCallback(async () => {
    const delta = Number(loyaltyDelta);
    if (!Number.isFinite(delta) || delta === 0) {
      setLoyaltyError('أدخل فرقاً غير صفري في النقاط.');
      return;
    }
    if (!loyaltyReason.trim()) {
      setLoyaltyError('سبب التعديل مطلوب.');
      return;
    }
    setLoyaltySubmitting(true);
    setLoyaltyError(null);
    try {
      await customersAPI.adjustLoyaltyPoints(id, delta, loyaltyReason.trim());
      setLoyaltyDelta('');
      setLoyaltyReason('');
      emitDomainInvalidation('customers');
      await loadLoyalty();
      refreshRef.current?.();
    } catch (err) {
      setLoyaltyError(normalizeApiError(err).message);
    } finally {
      setLoyaltySubmitting(false);
    }
  }, [id, loadLoyalty, loyaltyDelta, loyaltyReason]);

  const submitWalletAction = useCallback(async () => {
    const parsed = Number(walletAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setWalletError('أدخل مبلغاً صحيحاً أكبر من صفر.');
      return;
    }
    if (walletAction === 'withdraw' && !canWithdrawWalletAmount(walletAmount, walletBalance)) {
      setWalletError('المبلغ أكبر من رصيد المحفظة المتاح.');
      return;
    }
    const paymentSource = walletPaymentSources.find((source) => String(source.id) === walletPaymentAccountId);
    if (!paymentSource) {
      setWalletError('اختر مصدر الدفع / الحساب المالي.');
      return;
    }
    if (isCashDrawerPaymentSource(paymentSource) && walletDrawerSessionCount > 0 && !walletDrawerSessionId) {
      setWalletError('اختر درجاً مفتوحاً.');
      return;
    }
    setWalletSubmitting(true);
    setWalletError(null);
    try {
      if (!activeBranch?.id) {
        throw new Error('اختر فرعاً قبل تنفيذ عملية محفظة.');
      }
      const shiftResponse = await shiftsAPI.current(activeBranch.id);
      if (!shiftResponse.data) {
        throw new Error('يجب فتح وردية قبل تنفيذ إيداع أو سحب من محفظة العميل.');
      }
      if (!walletClientUuidRef.current) walletClientUuidRef.current = createUuid();
      const moneyCtx = isCashDrawerPaymentSource(paymentSource)
        ? await registerMoneyContextFromSession(walletDrawerSession)
        : await (await import('@/services/storage/registerSessionContext')).registerMoneyContextFields();
      const payload = {
        amount: parsed,
        financial_account_id: paymentSource.id,
        client_uuid: walletClientUuidRef.current,
        branch_id: String(paymentSource.branch_id ?? activeBranch.id),
        description: walletDescription.trim() || undefined,
        ...moneyCtx,
      };
      if (walletAction === 'deposit') await walletAPI.deposit(id, payload);
      else await walletAPI.withdraw(id, payload);
      walletClientUuidRef.current = null;
      emitDomainInvalidation('customers', 'vaults', 'shifts');
      setWalletConfirmOpen(false);
      setWalletAmount('');
      setWalletDescription('');
      await loadWallet();
      refreshRef.current?.();
    } catch (err) {
      setWalletError(normalizeApiError(err).message);
    } finally {
      setWalletSubmitting(false);
    }
  }, [
    activeBranch?.id,
    id,
    loadWallet,
    walletAction,
    walletAmount,
    walletBalance,
    walletDescription,
    walletDrawerSession,
    walletDrawerSessionCount,
    walletDrawerSessionId,
    walletPaymentAccountId,
    walletPaymentSources,
  ]);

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
        invalidateDomains={['customers', 'sales', 'vaults']}
        loader={() => customersAPI.getById(id)}
        fields={[
          { label: 'الاسم', value: (item) => item.name },
          { label: 'الهاتف', value: (item) => item.phone ?? item.primary_phone, ltr: true },
          { label: 'البريد', value: (item) => item.email, ltr: true },
          { label: 'رصيد المحفظة', value: (item) => money(item.wallet_balance ?? item.balance ?? 0) },
          { label: 'الدين', value: (item) => money(item.debt ?? 0) },
          { label: 'حد الائتمان', value: (item) => item.credit_limit != null && item.credit_limit !== '' ? money(item.credit_limit) : '—' },
          { label: 'النقاط', value: (item) => String(item.points_balance ?? 0) },
        ]}
      >
        {(item, actions) => (
          <>
            <MadarSection title="إجراءات العميل">
              <QuickActionBar
                actions={[
                  { id: 'edit', label: 'تعديل', icon: 'pencil', onPress: () => openEdit(item, actions.refresh) },
                  { id: 'wallet', label: 'المحفظة', icon: 'wallet', onPress: () => openWallet(actions.refresh), tone: 'accent' },
                  ...(canManageLoyalty
                    ? [{ id: 'loyalty', label: 'الولاء', icon: 'star' as const, onPress: () => openLoyalty(actions.refresh) }]
                    : []),
                  ...(Number(item.debt) > 0
                    ? [{ id: 'debt', label: 'تحصيل دين', icon: 'wallet', onPress: () => void openDebtCollection(item, actions.refresh) }]
                    : []),
                ]}
              />
            </MadarSection>
            <MadarSection
              title="العناوين"
              action={<AppButton title="إضافة" size="sm" variant="secondary" onPress={() => { refreshRef.current = actions.refresh; setAddressError(null); setAddressOpen(true); }} />}
            >
              <MadarSurface>
                {addressError ? <AppErrorState message={addressError} /> : null}
                {(item.addresses ?? []).length === 0 ? <Text style={{ ...textStart }}>لا توجد عناوين</Text> : item.addresses?.map((address) => (
                  <View key={address.id} style={{ gap: spacing.xs, marginBottom: spacing.md }}>
                    <Text style={{ ...textStart }}>
                      {address.label ? `${address.label}: ` : ''}{address.address_line_1 ?? ''} {address.area ?? ''} {address.city ?? ''}
                      {address.is_default ? ' · افتراضي' : ''}
                    </Text>
                    <View style={styles.actions}>
                      {!address.is_default ? (
                        <AppButton title="تعيين افتراضي" size="sm" variant="outline" onPress={() => void setDefaultAddress(String(address.id), actions.refresh)} />
                      ) : null}
                      <AppButton title="حذف" size="sm" variant="danger" onPress={() => void deleteAddress(String(address.id), actions.refresh)} />
                    </View>
                  </View>
                ))}
              </MadarSurface>
            </MadarSection>
            <MadarSection title="سجل الديون والرصيد">
              <MadarSurface padded={false}>
                {paymentsLoading ? <Text style={[styles.note, { padding: spacing.md }]}>جاري التحميل...</Text> : null}
                {!paymentsLoading && paymentRows.length === 0 ? <Text style={[styles.note, { padding: spacing.md }]}>لا توجد حركات مسجلة.</Text> : null}
                {!paymentsLoading && paymentRows.slice(0, 25).map((row) => (
                  <AppListItem
                    key={String(row.id)}
                    title={paymentEntryLabel(row.entry_type)}
                    subtitle={dateText(row.payment_date ?? row.created_at)}
                    meta={`${money(row.amount)}${row.invoice_number ? ` • ${row.invoice_number}` : ''}${row.vault_name ? ` • ${row.vault_name}` : ''}`}
                  />
                ))}
              </MadarSurface>
            </MadarSection>
          </>
        )}
      </DetailScreen>

      <AppBottomSheet visible={editOpen} onClose={() => setEditOpen(false)} title="تعديل العميل">
        <View style={{ gap: spacing.md }}>
          <AppInput label="الاسم" value={editForm.name} onChangeText={(value) => setEditForm((f) => ({ ...f, name: value }))} />
          <AppInput label="الهاتف" value={editForm.phone} onChangeText={(value) => setEditForm((f) => ({ ...f, phone: value }))} keyboardType="phone-pad" />
          <AppInput label="البريد" value={editForm.email} onChangeText={(value) => setEditForm((f) => ({ ...f, email: value }))} keyboardType="email-address" />
          <AppInput label="حد الائتمان" value={editForm.credit_limit} onChangeText={(value) => setEditForm((f) => ({ ...f, credit_limit: value }))} keyboardType="decimal-pad" placeholder="اختياري" />
          {editError ? <AppErrorState message={editError} /> : null}
          <AppButton title="حفظ التعديل" onPress={() => void saveEdit()} loading={editSaving} />
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={walletOpen} onClose={() => setWalletOpen(false)} title="محفظة العميل">
        <View style={{ gap: spacing.md }}>
          <MadarSurface>
            <AppSectionHeader title="رصيد المحفظة" />
            <Text style={styles.walletBalance}>{money(walletBalance)}</Text>
          </MadarSurface>
          {walletError ? <AppErrorState message={walletError} onRetry={() => void loadWallet()} /> : null}
          <View style={styles.actions}>
            <AppButton title="إيداع" variant={walletAction === 'deposit' ? 'primary' : 'outline'} onPress={() => setWalletAction('deposit')} />
            <AppButton title="سحب" variant={walletAction === 'withdraw' ? 'danger' : 'outline'} onPress={() => setWalletAction('withdraw')} />
          </View>
          <AppSelect
            label="مصدر الدفع"
            value={walletPaymentAccountId || null}
            options={walletPaymentSources.map((source) => ({
              label: [source.name, source.provider_name, source.masked_identifier].filter(Boolean).join(' · '),
              value: String(source.id),
            }))}
            onChange={(value) => {
              setWalletPaymentAccountId(value ?? '');
              setWalletDrawerSessionId('');
              setWalletDrawerSession(null);
            }}
          />
          {(() => {
            const selected = walletPaymentSources.find((source) => String(source.id) === walletPaymentAccountId);
            if (!isCashDrawerPaymentSource(selected)) return null;
            return (
              <RegisterDrawerSessionPicker
                visible
                value={walletDrawerSessionId}
                required
                onChange={(sessionId, session) => {
                  setWalletDrawerSessionId(sessionId);
                  setWalletDrawerSession(session);
                }}
                onAvailabilityChange={(info) => setWalletDrawerSessionCount(info.sessions.length)}
              />
            );
          })()}
          <AppInput label="المبلغ" value={walletAmount} onChangeText={setWalletAmount} keyboardType="decimal-pad" />
          <AppInput label="الوصف" value={walletDescription} onChangeText={setWalletDescription} />
          {walletAction === 'withdraw' && walletAmount && !canWithdrawWalletAmount(walletAmount, walletBalance) ? (
            <AppErrorState message="المبلغ أكبر من رصيد المحفظة المتاح." />
          ) : null}
          <AppButton
            title={walletAction === 'deposit' ? 'تأكيد الإيداع' : 'تأكيد السحب'}
            variant={walletAction === 'deposit' ? 'primary' : 'danger'}
            onPress={() => setWalletConfirmOpen(true)}
            disabled={
              !Number(walletAmount) ||
              Number(walletAmount) <= 0 ||
              !walletPaymentAccountId ||
              walletLoading ||
              (walletAction === 'withdraw' && !canWithdrawWalletAmount(walletAmount, walletBalance))
            }
          />
          <MadarSection title="آخر عمليات المحفظة">
            <MadarSurface padded={false}>
              {walletTransactions.length === 0 ? <Text style={[styles.note, { padding: spacing.md }]}>{walletLoading ? 'جاري التحميل...' : 'لا توجد عمليات'}</Text> : walletTransactions.map((tx) => (
                <AppListItem
                  key={String(tx.id)}
                  title={walletTypeLabel(tx.type)}
                  subtitle={[tx.description, dateText(tx.created_at)].filter(Boolean).join(' · ')}
                  meta={`${money(tx.amount ?? 0)} • الرصيد بعد: ${money(tx.balance_after ?? 0)}`}
                  badge={<AppBadge label={walletTypeLabel(tx.type)} tone={tx.type === 'deposit' || tx.type === 'refund' ? 'success' : 'warning'} />}
                />
              ))}
            </MadarSurface>
          </MadarSection>
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={addressOpen} onClose={() => setAddressOpen(false)} title="عنوان جديد">
        <View style={{ gap: spacing.md }}>
          <AppInput label="التسمية" value={addressForm.label} onChangeText={(label) => setAddressForm((f) => ({ ...f, label }))} />
          <AppInput label="العنوان" value={addressForm.address_line_1} onChangeText={(address_line_1) => setAddressForm((f) => ({ ...f, address_line_1 }))} />
          <AppInput label="المنطقة" value={addressForm.area} onChangeText={(area) => setAddressForm((f) => ({ ...f, area }))} />
          <AppInput label="المدينة" value={addressForm.city} onChangeText={(city) => setAddressForm((f) => ({ ...f, city }))} />
          {addressError ? <AppErrorState message={addressError} /> : null}
          <AppButton title={addressSaving ? 'جاري الحفظ...' : 'حفظ العنوان'} onPress={() => void saveAddress()} disabled={addressSaving} />
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={loyaltyOpen} onClose={() => setLoyaltyOpen(false)} title="نقاط الولاء">
        <View style={{ gap: spacing.md }}>
          {loyaltyError ? <AppErrorState message={loyaltyError} onRetry={() => void loadLoyalty()} /> : null}
          <AppInput label="فرق النقاط (+/-)" value={loyaltyDelta} onChangeText={setLoyaltyDelta} keyboardType="numbers-and-punctuation" />
          <AppInput label="سبب التعديل" value={loyaltyReason} onChangeText={setLoyaltyReason} />
          <AppButton
            title={loyaltySubmitting ? 'جاري الحفظ...' : 'تعديل النقاط'}
            onPress={() => void submitLoyaltyAdjust()}
            disabled={loyaltySubmitting || !canManageLoyalty}
          />
          <MadarSection title="سجل الولاء">
            <MadarSurface padded={false}>
              {loyaltyLoading ? <Text style={[styles.note, { padding: spacing.md }]}>جاري التحميل...</Text> : null}
              {!loyaltyLoading && loyaltyRows.length === 0 ? (
                <Text style={[styles.note, { padding: spacing.md }]}>لا حركات ولاء</Text>
              ) : null}
              {loyaltyRows.map((row, index) => (
                <AppListItem
                  key={String(row.id ?? index)}
                  title={String(row.description ?? row.type ?? row.reference_type ?? 'حركة')}
                  subtitle={dateText(String(row.created_at ?? ''))}
                  meta={formatLoyaltyTransactionPointsLabel(row as LoyaltyTransactionRow)}
                />
              ))}
            </MadarSurface>
          </MadarSection>
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={debtOpen} onClose={() => setDebtOpen(false)} title="تحصيل دين العميل">
        <View style={{ gap: spacing.md }}>
          <AppInput label="المبلغ" value={debtAmount} onChangeText={setDebtAmount} keyboardType="decimal-pad" />
          {(debtLayawayCount > 0 || debtCreditSales.length > 0) ? (
            <Text style={styles.note}>يُوزَّع المبلغ أولاً على خطط التقسيط النشطة ثم فواتير الآجل المفتوحة.</Text>
          ) : null}
          <View style={styles.actions}>
            <AppButton title="توزيع تلقائي" size="sm" variant={debtTarget === 'auto' ? 'primary' : 'outline'} onPress={() => setDebtTarget('auto')} />
            {debtCreditSales.map((sale) => (
              <AppButton
                key={sale.id}
                title={`${sale.invoice_number || `#${sale.id}`} (${money(sale.remaining)})`}
                size="sm"
                variant={debtTarget === String(sale.id) ? 'primary' : 'outline'}
                onPress={() => setDebtTarget(String(sale.id))}
              />
            ))}
          </View>
          {debtPaymentSources.length > 0 ? (
            <>
              <RegisterDrawerSessionPicker
                visible={debtOpen}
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
              <AppSelect
                label="حساب التحصيل"
                value={debtPaymentAccountId}
                options={debtPaymentSources
                  .filter((source) => {
                    if (!isCashDrawerPaymentSource(source) || drawerSessionCount === 0) return true;
                    return drawerSession?.drawer?.financial_account_id
                      ? String(source.id) === String(drawerSession.drawer.financial_account_id)
                      : false;
                  })
                  .map((source) => ({
                    label: [source.name, source.provider_name, source.masked_identifier].filter(Boolean).join(' · '),
                    value: String(source.id),
                  }))}
                onChange={setDebtPaymentAccountId}
              />
            </>
          ) : null}
          <AppInput label="ملاحظات" value={debtNotes} onChangeText={setDebtNotes} />
          {debtError ? <AppErrorState message={debtError} /> : null}
          <AppButton title="تأكيد التحصيل" onPress={() => setDebtConfirmOpen(true)} disabled={!Number(debtAmount) || Number(debtAmount) <= 0 || !debtPaymentAccountId} />
        </View>
      </AppBottomSheet>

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
    </>
  );
}

function createStyles() {
  return StyleSheet.create({
    actions: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
    note: { ...textStart, fontSize: typography.small, fontFamily: fonts.medium },
    walletBalance: { ...textStart, fontSize: typography.h1, fontFamily: fonts.extraBold, fontWeight: '900' },
  });
}

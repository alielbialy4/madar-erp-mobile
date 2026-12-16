import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { financialAccountsAPI, type FinancialAccountTransactionPage } from '@/api/financialAccounts';
import type { FinancialAccount, FinancialAccountTransaction } from '@/types/api';
import type { MoreStackParamList } from '@/types/navigation';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import {
  AppAmountInput,
  AppBadge,
  AppButton,
  AppInput,
  AppPicker,
  AppSectionHeader,
  AppText,
} from '@/components/ui';
import { AppErrorState, AppLoadingState, ConfirmDialog } from '@/components/feedback';
import { FinancialRow, DocumentHeader, QuickActionBar } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { completeIdempotencyAttempt, idempotencyKeyForAttempt } from '@/utils/idempotencyAttempt';
import { dateText, money, numberText } from '@/utils/format';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { getProductLayoutTier, productContentMaxWidth } from '@/constants/productLayout';

type Props = NativeStackScreenProps<MoreStackParamList, 'FinancialAccountDetail'> & {
  onMutated?: () => void;
};
type Action = 'deposit' | 'withdraw' | 'transfer';

const TRANSACTION_TYPE_LABELS_AR: Record<string, string> = {
  opening_balance: 'رصيد افتتاحي',
  transfer_in: 'تحويل وارد',
  transfer_out: 'تحويل صادر',
  external_deposit: 'إيداع خارجي',
  external_withdrawal: 'سحب خارجي',
  deposit: 'إيداع',
  withdrawal: 'سحب',
  sale: 'تحصيل مبيعات',
  sale_payment: 'تحصيل مبيعات',
  sale_collection: 'تحصيل مبيعات',
  customer_collection: 'تحصيل مديونية عميل',
  layaway_collection: 'تحصيل حجز',
  customer_wallet_deposit: 'إيداع محفظة عميل',
  customer_wallet_withdrawal: 'سحب محفظة عميل',
  pos_refund: 'مرتجع مبيعات',
  refund: 'مرتجع مبيعات',
  refund_payment: 'دفع مرتجع',
  operating_expense: 'مصروف تشغيلي',
  expense: 'مصروف',
  expense_payment: 'صرف مصروف',
  payroll_payment: 'صرف رواتب',
  payroll: 'صرف رواتب',
  supplier_payment: 'سداد مورد',
  purchase: 'شراء',
  purchase_payment: 'سداد مشتريات',
  purchase_payment_reversal: 'عكس سداد مشتريات',
  purchase_return: 'مرتجع مشتريات',
  shift_settlement: 'تسوية وردية',
  shift_close_settlement: 'تسوية إغلاق الوردية',
  shift_opening_float: 'عُهدة افتتاح وردية',
  shift_close_transfer_in: 'تحويل إغلاق وردية وارد',
  shift_close_transfer_out: 'تحويل إغلاق وردية صادر',
  shift_shortage: 'عجز وردية',
  shift_overage: 'زيادة وردية',
  owner_drawing: 'مسحوبات مالك',
  owner_contribution: 'مساهمة رأس مال',
  capital_contribution: 'مساهمة رأس مال',
  capital_adjustment_in: 'تسوية رأس مال (وارد)',
  capital_adjustment_out: 'تسوية رأس مال (صادر)',
  loan_received: 'قرض مستلم',
  loan_proceeds: 'حصيلة تمويل',
  loan_repayment: 'سداد أصل قرض',
  loan_principal_repayment: 'سداد أصل قرض',
  loan_interest: 'فوائد قرض',
  loan_interest_payment: 'فائدة قرض',
  asset_purchase: 'شراء أصل',
  delivery_collection: 'تحصيل توصيل',
  reversal_in: 'عكس حركة وارد',
  reversal_out: 'عكس حركة صادر',
  manual_adjustment: 'تسوية يدوية',
  manual_adjustment_in: 'تسوية رصيد واردة',
  manual_adjustment_out: 'تسوية رصيد صادرة',
  adjustment: 'تسوية',
  other_external_source: 'مصدر خارجي آخر',
  other_external_use: 'استخدام خارجي آخر',
};

function localizeTransactionType(raw?: unknown): string {
  const key = String(raw ?? '').trim();
  if (!key) return 'حركة مالية';
  const normalized = key.toLowerCase().replace(/[\s-]+/g, '_');
  if (TRANSACTION_TYPE_LABELS_AR[normalized]) {
    return TRANSACTION_TYPE_LABELS_AR[normalized];
  }
  return key.replace(/_/g, ' ');
}

function localizePaymentMethod(method?: unknown): string | null {
  const s = String(method ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'electronic_wallet' || s === 'wallet' || s === 'e_wallet') return 'محفظة إلكترونية';
  if (s === 'instapay') return 'إنستاباي';
  if (s === 'cash') return 'نقدي';
  if (s === 'bank' || s === 'bank_transfer') return 'تحويل بنكي';
  if (s === 'card' || s === 'card_terminal' || s === 'visa') return 'بطاقة بنكية';
  if (s === 'payment_gateway') return 'بوابة دفع';
  return String(method);
}

const VIEW_PERMISSIONS = ['view_account_transactions', 'view_account_balances', 'manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'];
const DEPOSIT_PERMISSIONS = ['create_external_deposit', 'create_deposit', 'record_capital_contribution', 'record_loan_movement', 'manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'];
const WITHDRAW_PERMISSIONS = ['create_external_withdrawal', 'create_withdrawal', 'record_owner_drawing', 'record_loan_movement', 'manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'];
const TRANSFER_PERMISSIONS = ['create_transfer', 'manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'];

function CapabilityCell({ label, enabled }: { label: string; enabled?: boolean }) {
  const c = useColors();
  return (
    <View style={{ ...flexRow, flex: 1, minWidth: '30%', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs }}>
      <MaterialIcons name={enabled ? 'check-circle' : 'remove-circle-outline'} size={16} color={enabled ? c.success : c.textCaption} />
      <AppText style={{ ...textStart, color: enabled ? c.text : c.textCaption, fontSize: typography.caption, fontFamily: fonts.medium }}>
        {label}
      </AppText>
    </View>
  );
}

function FinancialTransactionRow({ row }: { row: FinancialAccountTransaction }) {
  const outgoing = row.direction === 'out';
  const directionLabel = outgoing ? 'صادر' : row.direction === 'in' ? 'وارد' : 'حركة';
  return (
    <FinancialRow
      primary={localizeTransactionType(row.transaction_type ?? row.type)}
      secondary={[directionLabel, row.branch?.name, row.note, row.reference].filter(Boolean).join(' · ')}
      meta={dateText(row.occurred_at)}
      amount={Math.abs(Number(row.amount ?? 0))}
      currency="ج.م"
      amountPrefix={outgoing ? '−' : '+'}
      amountTone={outgoing ? 'negative' : row.direction === 'in' ? 'positive' : 'default'}
    />
  );
}

export function FinancialAccountDetailScreen({ route, navigation, onMutated }: Props) {
  const c = useColors();
  const embedded = Boolean((route.params as { embedded?: boolean } | undefined)?.embedded);
  const { width } = useWindowDimensions();
  const maxWidth = embedded ? undefined : productContentMaxWidth(getProductLayoutTier(width));
  const user = useAuthStore((state) => state.user);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const branches = useBranchStore((state) => state.branches);
  const viewMode = useBranchStore((state) => state.viewMode);
  const [account, setAccount] = useState<FinancialAccount | null>(null);
  const [transactions, setTransactions] = useState<FinancialAccountTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [transactionsLoading, setTransactionsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [actionBranchId, setActionBranchId] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [targetAccountId, setTargetAccountId] = useState<string | null>(null);
  const [transferAccounts, setTransferAccounts] = useState<FinancialAccount[]>([]);
  const [transferLoading, setTransferLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const actionIdempotencyKeyRef = useRef<string | null>(null);

  const branchId = viewMode === 'branch' ? activeBranch?.id : undefined;
  const canView = hasPermission(user, VIEW_PERMISSIONS);
  const canDeposit = hasPermission(user, DEPOSIT_PERMISSIONS);
  const canWithdraw = hasPermission(user, WITHDRAW_PERMISSIONS);
  const canTransfer = hasPermission(user, TRANSFER_PERMISSIONS);

  const loadAccount = useCallback(async () => {
    setError(null);
    try {
      const response = await financialAccountsAPI.get(String(route.params.id));
      setAccount(extractData<FinancialAccount>(response) ?? null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [route.params.id]);

  const loadTransactions = useCallback(async () => {
    setTransactionsLoading(true);
    setTransactionsError(null);
    try {
      const response = await financialAccountsAPI.transactions(String(route.params.id), {
        per_page: 50,
        ...(branchId ? { branch_id: branchId } : {}),
      });
      const page = extractData<FinancialAccountTransactionPage>(response);
      setTransactions(page?.data ?? []);
    } catch (err) {
      setTransactionsError(normalizeApiError(err).message);
    } finally {
      setTransactionsLoading(false);
    }
  }, [branchId, route.params.id]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadAccount(), loadTransactions()]);
    setRefreshing(false);
  }, [loadAccount, loadTransactions]);

  useEffect(() => {
    void loadAccount();
    void loadTransactions();
  }, [loadAccount, loadTransactions]);

  const isUnlinkedMain = useMemo(
    () =>
      Boolean(
        account &&
          account.branch_scope === 'selected_branches' &&
          !(account.branch_links?.some((link) => link.is_active !== false)),
      ),
    [account],
  );

  const actionBranchOptions = useMemo(() => {
    if (!account) return [];
    const activeLinks = (account.branch_links ?? []).filter((link) => link.is_active !== false);
    if (account.branch_scope === 'selected_branches' && activeLinks.length > 0) {
      const allowedIds = new Set(activeLinks.map((l) => String(l.branch_id)));
      return branches
        .filter((b) => allowedIds.has(String(b.id)))
        .map((b) => ({ label: String(b.name), value: String(b.id) }));
    }
    return branches.map((b) => ({ label: String(b.name), value: String(b.id) }));
  }, [account, branches]);

  const loadTransferTargets = useCallback(async (targetBranchId: string) => {
    if (!targetBranchId) {
      setTransferAccounts([]);
      return;
    }
    setTransferLoading(true);
    try {
      const response = await financialAccountsAPI.available({ branch_id: targetBranchId, capability: 'transfers' });
      const rows = extractData<FinancialAccount[]>(response) ?? [];
      setTransferAccounts(rows.filter((row) => String(row.id) !== String(route.params.id)));
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    } finally {
      setTransferLoading(false);
    }
  }, [route.params.id]);

  const openAction = async (nextAction: Action) => {
    setActionError(null);
    setAmount('');
    setReference('');
    setTargetAccountId(null);
    completeIdempotencyAttempt(actionIdempotencyKeyRef);
    const needsBranch = nextAction === 'transfer' || !isUnlinkedMain;
    const defaultBranchId = !needsBranch
      ? ''
      : branchId || actionBranchOptions[0]?.value || '';
    setActionBranchId(defaultBranchId);
    setAction(nextAction);
    if (nextAction !== 'transfer') return;
    if (!defaultBranchId) {
      setActionError('اختر فرعاً نشطاً قبل تنفيذ التحويل.');
      return;
    }
    await loadTransferTargets(defaultBranchId);
  };

  const reviewAction = () => {
    setActionError(null);
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setActionError('أدخل مبلغاً صحيحاً أكبر من صفر.');
      return;
    }
    const needsBranch = action === 'transfer' || !isUnlinkedMain;
    const effectiveBranchId = needsBranch ? (actionBranchId || branchId || '') : '';
    if (needsBranch && !effectiveBranchId) {
      setActionError('اختر الفرع المرتبط بهذه الحركة أولاً.');
      return;
    }
    if ((action === 'deposit' || action === 'withdraw') && !effectiveBranchId && !user?.can_use_global_view) {
      setActionError('الحركة المالية تتطلب فرعاً نشطاً أو صلاحية العرض العام.');
      return;
    }
    if (action === 'transfer' && (!effectiveBranchId || !targetAccountId)) {
      setActionError('اختر الحساب المستلم والفرع قبل التحويل.');
      return;
    }
    setConfirmVisible(true);
  };

  const submitAction = async () => {
    setConfirmVisible(false);
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setActionError('أدخل مبلغاً صحيحاً أكبر من صفر.');
      return;
    }
    const needsBranch = action === 'transfer' || !isUnlinkedMain;
    const effectiveBranchId = needsBranch ? (actionBranchId || branchId || '') : '';
    if (needsBranch && !effectiveBranchId) {
      setActionError('اختر الفرع المرتبط بهذه الحركة أولاً.');
      return;
    }
    if ((action === 'deposit' || action === 'withdraw') && !effectiveBranchId && !user?.can_use_global_view) {
      setActionError('الحركة المالية تتطلب فرعاً نشطاً أو صلاحية العرض العام.');
      return;
    }
    if (action === 'transfer' && (!effectiveBranchId || !targetAccountId)) {
      setActionError('اختر الحساب المستلم والفرع قبل التحويل.');
      return;
    }

    setActionLoading(true);
    setActionError(null);
    try {
      const idempotencyKey = idempotencyKeyForAttempt(actionIdempotencyKeyRef);
      if (action === 'deposit' || action === 'withdraw') {
        const payload = {
          amount: numericAmount,
          ...(effectiveBranchId ? { branch_id: effectiveBranchId } : {}),
          ...(reference.trim() ? { reference: reference.trim(), notes: reference.trim() } : {}),
          idempotency_key: idempotencyKey,
        };
        if (action === 'deposit') await financialAccountsAPI.deposit(String(route.params.id), payload);
        else await financialAccountsAPI.withdraw(String(route.params.id), payload);
      } else if (targetAccountId && effectiveBranchId) {
        await financialAccountsAPI.transfer({
          from_financial_account_id: String(route.params.id),
          to_financial_account_id: targetAccountId,
          branch_id: effectiveBranchId,
          amount: numericAmount,
          ...(reference.trim() ? { reference: reference.trim() } : {}),
          idempotency_key: idempotencyKey,
        });
      }
      setAction(null);
      setConfirmVisible(false);
      completeIdempotencyAttempt(actionIdempotencyKeyRef);
      emitDomainInvalidation('vaults');
      await refreshAll();
      onMutated?.();
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    } finally {
      setActionLoading(false);
    }
  };

  const reveal = async () => {
    try {
      const response = await financialAccountsAPI.revealIdentifier(String(route.params.id));
      setIdentifier(extractData<{ identifier_value?: string | null }>(response)?.identifier_value ?? null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    }
  };

  const transferOptions = useMemo(
    () => transferAccounts.map((row) => ({ label: `${row.name}${row.masked_identifier ? ` · ${row.masked_identifier}` : ''}`, value: String(row.id) })),
    [transferAccounts],
  );

  if (!canView) {
    return (
      <AppScreen title="الحساب المالي" onBack={navigation.goBack} noHeader={embedded} safeEdges={embedded ? [] : undefined}>
        <AppErrorState message="لا تملك صلاحية عرض هذا الحساب أو حركاته." />
      </AppScreen>
    );
  }

  if (loading && !account) {
    return (
      <AppScreen title="الحساب المالي" onBack={navigation.goBack} noHeader={embedded} safeEdges={embedded ? [] : undefined}>
        <AppLoadingState />
      </AppScreen>
    );
  }

  if (error && !account) {
    return (
      <AppScreen title="الحساب المالي" onBack={navigation.goBack} noHeader={embedded} safeEdges={embedded ? [] : undefined}>
        <AppErrorState message={error} onRetry={() => void loadAccount()} />
      </AppScreen>
    );
  }

  const active = account?.is_active !== false;
  const actionTitle = action === 'deposit' ? 'إيداع' : action === 'withdraw' ? 'سحب' : 'تحويل';

  return (
    <AppScreen
      title={account?.name ?? route.params.name ?? 'الحساب المالي'}
      onBack={embedded ? undefined : navigation.goBack}
      onRefresh={() => void refreshAll()}
      refreshing={refreshing}
      noHeader={embedded}
      safeEdges={embedded ? [] : undefined}
      contentStyle={embedded ? { padding: spacing.md, paddingTop: spacing.sm } : undefined}
    >      <View style={{ width: '100%', maxWidth, alignSelf: 'center', padding: spacing.lg, gap: spacing.xl }}>
        {error ? <AppErrorState message={error} onRetry={() => void loadAccount()} /> : null}
        {account ? (
          <>
            <View style={{ gap: spacing.md, paddingBottom: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.borderSubtle }}>
              <DocumentHeader
                title={account.name}
                subtitle={[account.provider_name, localizePaymentMethod(account.payment_method), account.masked_identifier].filter(Boolean).join(' · ')}
                statusLabel={active ? 'نشط' : 'متوقف'}
                statusTone={active ? 'success' : 'danger'}
                amount={account.balance == null ? '—' : Number(account.balance)}
                currency={account.balance == null ? undefined : (account.currency ?? 'ج.م')}
              />
              {identifier ? (
                <AppText style={{ ...textLtr, color: c.warning, fontFamily: fonts.bold }}>{identifier}</AppText>
              ) : null}
              {hasPermission(user, ['view_sensitive_account_identifiers', 'manage_treasuries', 'access_admin_routes']) && account.masked_identifier && !identifier ? (
                <AppButton title="كشف المعرف بإذن" variant="outline" size="sm" onPress={() => void reveal()} />
              ) : null}
            </View>

            {active ? (
              <QuickActionBar
                actions={[
                  ...(canDeposit && account.allow_deposits !== false
                    ? [{ id: 'deposit', label: 'إيداع', icon: 'plus-circle' as const, onPress: () => void openAction('deposit'), tone: 'accent' as const }]
                    : []),
                  ...(canWithdraw && account.allow_withdrawals !== false
                    ? [{ id: 'withdraw', label: 'سحب', icon: 'minus-circle' as const, onPress: () => void openAction('withdraw') }]
                    : []),
                  ...(canTransfer && account.allow_transfers !== false
                    ? [{ id: 'transfer', label: 'تحويل', icon: 'arrows-left-right' as const, onPress: () => void openAction('transfer') }]
                    : []),
                ]}
              />
            ) : <AppErrorState message="هذا الحساب متوقف؛ الحركات الجديدة معطلة." />}

            <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, backgroundColor: c.surface }}>
              <AppSectionHeader title="نطاق الحساب وقدراته" />
              <View style={{ ...flexRow, justifyContent: 'space-between', gap: spacing.md, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }}>
                <AppText style={{ ...textStart, color: c.textMuted, fontFamily: fonts.medium, fontSize: typography.small }}>نطاق الفروع</AppText>
                <AppText style={{ ...textStart, color: c.text, fontFamily: fonts.bold, fontSize: typography.small }}>
                  {account.branch_scope === 'all_branches' ? 'كل الفروع' : account.branch_scope === 'selected_branches' ? `${account.branch_links?.length ?? 0} فروع محددة` : 'غير محدد'}
                </AppText>
              </View>
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
                <CapabilityCell label="مبيعات" enabled={account.allow_sales} />
                <CapabilityCell label="مرتجعات" enabled={account.allow_refunds} />
                <CapabilityCell label="مصروفات" enabled={account.allow_expenses} />
                <CapabilityCell label="إيداع" enabled={account.allow_deposits} />
                <CapabilityCell label="سحب" enabled={account.allow_withdrawals} />
                <CapabilityCell label="تحويل" enabled={account.allow_transfers} />
              </View>
              {account.reconciliation ? (
                <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: radius.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.warning, backgroundColor: c.surface }}>
                  <MaterialIcons name="warning-amber" size={18} color={c.warning} />
                  <AppText style={{ ...textStart, flex: 1, color: c.warning, fontFamily: fonts.bold, fontSize: typography.caption }}>راجع حالة المطابقة قبل تنفيذ حركة جديدة.</AppText>
                </View>
              ) : null}
            </View>

            {transactionsError ? <AppErrorState message={transactionsError} onRetry={() => void loadTransactions()} /> : null}
            {transactionsLoading && transactions.length === 0 ? <AppLoadingState variant="skeleton" skeletonRows={4} /> : null}
            <View style={{ gap: spacing.sm }}>
              <AppSectionHeader title={`دفتر الحركة (${transactions.length})`} />
              {!transactionsLoading && transactions.length === 0 ? <AppText style={{ ...textStart, color: c.textMuted }}>لا توجد حركات في نطاق الفرع الحالي.</AppText> : null}
              {transactions.length ? (
                <View style={{ overflow: 'hidden', borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
                  {transactions.map((row) => <FinancialTransactionRow key={String(row.id)} row={row} />)}
                </View>
              ) : null}
            </View>
          </>
        ) : null}
      </View>

      <AppBottomSheet visible={Boolean(action)} onClose={() => {
        if (!actionLoading) {
          setAction(null);
          setConfirmVisible(false);
          completeIdempotencyAttempt(actionIdempotencyKeyRef);
        }
      }} title={actionTitle} size="form">
        <View style={{ gap: spacing.md }}>
          {(action === 'transfer' || !isUnlinkedMain) && viewMode === 'global' && actionBranchOptions.length > 0 ? (
            <AppPicker
              label="الفرع"
              value={actionBranchId || null}
              options={actionBranchOptions}
              onChange={(nextId) => {
                const resolved = nextId ?? '';
                setActionBranchId(resolved);
                if (action === 'transfer' && resolved) {
                  setTargetAccountId(null);
                  void loadTransferTargets(resolved);
                }
              }}
              required
            />
          ) : null}
          {action === 'transfer' ? (
            transferLoading ? <AppLoadingState message="جاري تحميل الحسابات المتاحة…" /> : (
              <AppPicker label="الحساب المستلم" value={targetAccountId} options={transferOptions} onChange={setTargetAccountId} required />
            )
          ) : null}
          <AppAmountInput label="المبلغ" value={amount} onChangeText={setAmount} required />
          <AppInput label="المرجع / الملاحظات" value={reference} onChangeText={setReference} multiline />
          {actionError ? <AppText style={{ ...textStart, color: c.danger, fontWeight: '800' }}>{actionError}</AppText> : null}
          <AppButton title={`مراجعة ${actionTitle}`} onPress={reviewAction} loading={actionLoading} disabled={transferLoading || !amount || (action === 'transfer' && !targetAccountId)} />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={confirmVisible}
        title={`تأكيد ${actionTitle}`}
        message={`${actionTitle} ${money(Number(amount) || 0)}${reference.trim() ? ` · ${reference.trim()}` : ''}`}
        confirmLabel="تأكيد وتنفيذ"
        onConfirm={() => void submitAction()}
        onCancel={() => { if (!actionLoading) setConfirmVisible(false); }}
        loading={actionLoading}
      />
    </AppScreen>
  );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { financialAccountsAPI, type CardSettlement, type FinancialAccountTransactionPage } from '@/api/financialAccounts';
import type { FinancialAccount, FinancialAccountTransaction } from '@/types/api';
import type { MoreStackParamList } from '@/types/navigation';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import {
  AppAmountInput,
  AppButton,
  AppDatePicker,
  AppInput,
  AppPicker,
  AppSectionHeader,
  AppSegmentedControl,
  AppSwitch,
  AppText,
} from '@/components/ui';
import { AppBanner, AppErrorState, AppLoadingState, AppSkeletonDetailHero, AppSkeletonList, ConfirmDialog, useToast } from '@/components/feedback';
import { DenseRow, FinancialRow, DocumentHeader, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { completeIdempotencyAttempt, idempotencyKeyForAttempt } from '@/utils/idempotencyAttempt';
import { calendarDateText, dateText, money } from '@/utils/format';
import { todayLocalDateString } from '@/utils/dateLocal';
import { usePosStore } from '@/store/posStore';
import { formatVaultNote, formatVaultReference, paymentMethodLabel, vaultTypeLabel } from '@/utils/vaultLabels';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { getProductLayoutTier, productContentMaxWidth } from '@/constants/productLayout';

type Props = NativeStackScreenProps<MoreStackParamList, 'FinancialAccountDetail'>;
type Action = 'deposit' | 'withdraw' | 'transfer' | 'adjust' | 'settle_card';

const VIEW_PERMISSIONS = ['view_account_transactions', 'view_account_balances', 'manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'];
const DEPOSIT_PERMISSIONS = ['create_external_deposit', 'create_deposit', 'record_capital_contribution', 'record_loan_movement', 'manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'];
const WITHDRAW_PERMISSIONS = ['create_external_withdrawal', 'create_withdrawal', 'record_owner_drawing', 'record_loan_movement', 'manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'];
const TRANSFER_PERMISSIONS = ['create_transfer', 'manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'];
const ADJUST_PERMISSIONS = ['create_adjustment', 'approve_adjustment', 'create_manual_adjustment', 'manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'];
const CARD_SETTLE_PERMISSIONS = ['settle_card_clearing', 'create_transfer', 'manage_treasuries', 'access_admin_routes'];
const MANAGE_PERMISSIONS = ['manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'];

function CapabilityCell({ label, enabled }: { label: string; enabled?: boolean }) {
  const c = useColors();
  return (
    <View style={{ ...flexRow, flex: 1, minWidth: '30%', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs }}>
      <AppIcon name={enabled ? 'check-circle' : 'remove-circle-outline'} size={16} color={enabled ? c.success : c.textCaption} weight={enabled ? 'fill' : 'regular'} />
      <AppText style={{ ...textStart, color: enabled ? c.text : c.textCaption, fontSize: typography.caption, fontFamily: fonts.medium }}>
        {label}
      </AppText>
    </View>
  );
}

function resolveFinancialTxTarget(row: FinancialAccountTransaction): { screen: string; params?: Record<string, unknown> } | null {
  const raw = row as Record<string, unknown>;
  const refId = raw.reference_id != null && String(raw.reference_id).trim() !== '' ? String(raw.reference_id) : '';
  const txType = String(row.transaction_type ?? row.type ?? '');
  const refType = String(raw.reference_type ?? '').toLowerCase();
  if (!refId) return null;
  if (txType === 'sale' || txType === 'sale_payment' || refType.includes('sale')) {
    return { screen: 'SaleDetail', params: { id: Number(refId) || refId } };
  }
  if (txType === 'purchase' || txType === 'purchase_payment' || refType.includes('purchase')) {
    return { screen: 'PurchaseDetail', params: { id: Number(refId) || refId } };
  }
  if (txType === 'expense' || txType === 'expense_payment' || refType.includes('expense')) {
    const numId = Number(refId);
    return Number.isFinite(numId) && numId > 0 ? { screen: 'ExpenseDetail', params: { id: numId } } : null;
  }
  if (txType === 'refund' || txType === 'refund_payment' || refType.includes('refund')) {
    return { screen: 'Refunds' };
  }
  return null;
}

function FinancialTransactionRow({
  row,
  onOpenSource,
  showDivider = true,
}: {
  row: FinancialAccountTransaction;
  onOpenSource?: (target: { screen: string; params?: Record<string, unknown> }) => void;
  showDivider?: boolean;
}) {
  const c = useColors();
  const outgoing = row.direction === 'out';
  const directionLabel = outgoing ? 'صادر' : row.direction === 'in' ? 'وارد' : 'حركة';
  const refText = formatVaultReference(row as unknown as Record<string, unknown>);
  const sourceTarget = resolveFinancialTxTarget(row);
  return (
    <FinancialRow
      primary={vaultTypeLabel(String(row.transaction_type ?? row.type ?? ''))}
      secondary={[
        directionLabel,
        row.branch?.name,
        formatVaultNote(row.note, String(row.transaction_type ?? row.type ?? '')),
        refText !== 'بدون مرجع' ? refText : null,
      ].filter(Boolean).join('\u200F · \u200F')}
      meta={dateText(row.occurred_at)}
      leading={
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: outgoing ? c.softDangerBorder : c.softSuccessBorder,
            backgroundColor: outgoing ? c.softDanger : c.softSuccess,
            alignItems: 'center',
            justifyContent: 'center',
            marginEnd: spacing.xs,
          }}
        >
          <AppIcon
            name={outgoing ? 'north-east' : 'south-west'}
            size={18}
            color={outgoing ? c.danger : c.success}
            weight="bold"
          />
        </View>
      }
      amount={Math.abs(Number(row.amount ?? 0))}
      currency="ج.م"
      amountPrefix={outgoing ? '−' : '+'}
      amountTone={outgoing ? 'negative' : row.direction === 'in' ? 'positive' : 'default'}
      showDivider={showDivider}
      onPress={sourceTarget && onOpenSource ? () => onOpenSource(sourceTarget) : undefined}
    />
  );
}

export function FinancialAccountDetailScreen({ route, navigation }: Props) {
  const c = useColors();
  const toast = useToast();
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
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [adjustDirection, setAdjustDirection] = useState<'in' | 'out'>('in');
  const [targetAccountId, setTargetAccountId] = useState<string | null>(null);
  const [transferBranchId, setTransferBranchId] = useState<string | null>(null);
  const [transferAccounts, setTransferAccounts] = useState<FinancialAccount[]>([]);
  const [cardSettlements, setCardSettlements] = useState<CardSettlement[]>([]);
  const [cardFeeAmount, setCardFeeAmount] = useState('0');
  const [cardSettleDate, setCardSettleDate] = useState(todayLocalDateString);
  const [reverseSettlementId, setReverseSettlementId] = useState<string | null>(null);
  const [reverseSettlementReason, setReverseSettlementReason] = useState('');
  const [reverseSettlementBusy, setReverseSettlementBusy] = useState(false);
  const [transferLoading, setTransferLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [statusConfirmOpen, setStatusConfirmOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editProvider, setEditProvider] = useState('');
  const [editScope, setEditScope] = useState<'all_branches' | 'selected_branches'>('all_branches');
  const [editBranchIds, setEditBranchIds] = useState<string[]>([]);
  const [editAllowSales, setEditAllowSales] = useState(true);
  const [editAllowRefunds, setEditAllowRefunds] = useState(true);
  const [editAllowExpenses, setEditAllowExpenses] = useState(true);
  const [editAllowPayroll, setEditAllowPayroll] = useState(false);
  const [editAllowSupplierPayments, setEditAllowSupplierPayments] = useState(false);
  const [editAllowPurchasePayments, setEditAllowPurchasePayments] = useState(false);
  const [editAllowDeposits, setEditAllowDeposits] = useState(true);
  const [editAllowWithdrawals, setEditAllowWithdrawals] = useState(true);
  const [editAllowTransfers, setEditAllowTransfers] = useState(true);
  const [editAllowAdjust, setEditAllowAdjust] = useState(true);
  const [editDefaultGlobal, setEditDefaultGlobal] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const actionIdempotencyKeyRef = useRef<string | null>(null);

  const branchId = viewMode === 'branch' ? activeBranch?.id : undefined;
  const canView = hasPermission(user, VIEW_PERMISSIONS);
  const canDeposit = hasPermission(user, DEPOSIT_PERMISSIONS);
  const canWithdraw = hasPermission(user, WITHDRAW_PERMISSIONS);
  const canTransfer = hasPermission(user, TRANSFER_PERMISSIONS);
  const canAdjust = hasPermission(user, ADJUST_PERMISSIONS);
  const canSettleCard = hasPermission(user, CARD_SETTLE_PERMISSIONS);
  const canManage = hasPermission(user, MANAGE_PERMISSIONS);
  const isGlobal = viewMode === 'global';
  const isCardClearing = useMemo(() => {
    const t = String(account?.account_type ?? '').toLowerCase();
    return t === 'clearing' || t === 'card_terminal';
  }, [account?.account_type]);
  const isCashAccount = String(account?.payment_method ?? '').toLowerCase() === 'cash'
    || String(account?.account_type ?? '').toLowerCase() === 'cash_vault'
    || String(account?.account_type ?? '').toLowerCase() === 'cash_drawer';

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

  const loadCardSettlements = useCallback(async () => {
    if (!isCardClearing || !canSettleCard) {
      setCardSettlements([]);
      return;
    }
    try {
      const res = await financialAccountsAPI.cardSettlements(branchId ? { branch_id: branchId } : undefined);
      const rows = extractData<CardSettlement[]>(res) ?? [];
      setCardSettlements(
        rows.filter((r) => String(r.clearing_financial_account_id) === String(route.params.id)),
      );
    } catch {
      setCardSettlements([]);
    }
  }, [branchId, canSettleCard, isCardClearing, route.params.id]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadAccount(), loadTransactions(), loadCardSettlements()]);
    if (activeBranch?.id) {
      void usePosStore.getState().loadCatalog().catch(() => {});
    }
    const onMutated = (route.params as { onMutated?: () => void } | undefined)?.onMutated;
    onMutated?.();
    setRefreshing(false);
  }, [activeBranch?.id, loadAccount, loadCardSettlements, loadTransactions, route.params]);

  useEffect(() => {
    void loadAccount();
    void loadTransactions();
  }, [loadAccount, loadTransactions]);

  useEffect(() => {
    void loadCardSettlements();
  }, [loadCardSettlements]);

  const loadTransferTargets = useCallback(async (targetBranch: string | null, forCardSettlement = false) => {
    if (!targetBranch) {
      setTransferAccounts([]);
      return;
    }
    setTransferLoading(true);
    try {
      const response = await financialAccountsAPI.available({
        branch_id: targetBranch,
        ...(forCardSettlement ? {} : { capability: 'transfers' }),
      });
      const rows = extractData<FinancialAccount[]>(response) ?? [];
      const filtered = rows.filter((row) => {
        if (String(row.id) === String(route.params.id)) return false;
        if (forCardSettlement) {
          const t = String(row.account_type ?? '').toLowerCase();
          return row.payment_method === 'bank_transfer' || t === 'bank' || t === 'bank_account';
        }
        return true;
      });
      setTransferAccounts(filtered);
      setTargetAccountId((prev) => (prev && filtered.some((r) => String(r.id) === prev) ? prev : (filtered[0]?.id ? String(filtered[0].id) : null)));
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    } finally {
      setTransferLoading(false);
    }
  }, [route.params.id]);

  const openAction = async (nextAction: Action) => {
    setActionError(null);
    setAmount(nextAction === 'settle_card' && Number(account?.balance ?? 0) > 0 ? String(Number(account?.balance).toFixed(2)) : '');
    setReference('');
    setCardFeeAmount('0');
    setCardSettleDate(todayLocalDateString());
    setAdjustDirection('in');
    setTargetAccountId(null);
    const defaultOpBranch =
      branchId ??
      account?.branch_links?.find((l) => l.is_active !== false)?.branch_id ??
      branches[0]?.id ??
      null;
    setTransferBranchId(defaultOpBranch ? String(defaultOpBranch) : null);
    completeIdempotencyAttempt(actionIdempotencyKeyRef);
    setAction(nextAction);
    if (nextAction === 'adjust' && !defaultOpBranch) {
      setActionError('اختر فرعاً نشطاً قبل تنفيذ التسوية.');
      return;
    }
    if (nextAction === 'transfer' || nextAction === 'settle_card') {
      if (!defaultOpBranch) {
        setActionError('اختر الفرع لتنفيذ العملية.');
        return;
      }
      await loadTransferTargets(String(defaultOpBranch), nextAction === 'settle_card');
    }
  };

  const submitAction = async () => {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setActionError('أدخل مبلغاً صحيحاً أكبر من صفر.');
      return;
    }
    const effectiveOpBranch = branchId ?? transferBranchId ?? account?.branch_links?.find((l) => l.is_active)?.branch_id ?? account?.branch_links?.[0]?.branch_id;
    if ((action === 'deposit' || action === 'withdraw') && !effectiveOpBranch && !user?.can_use_global_view) {
      setActionError('الحركة المالية تتطلب فرعاً نشطاً أو صلاحية العرض العام.');
      return;
    }
    if (action === 'transfer' && (!effectiveOpBranch || !targetAccountId)) {
      setActionError('اختر الحساب المستلم والفرع قبل التحويل.');
      return;
    }
    if (action === 'settle_card') {
      const feeNum = Number(cardFeeAmount || 0);
      if (!effectiveOpBranch || !targetAccountId) {
        setActionError('اختر الحساب البنكي المستلم والفرع.');
        return;
      }
      if (!reference.trim()) {
        setActionError('مرجع التسوية البنكية مطلوب.');
        return;
      }
      if (!Number.isFinite(feeNum) || feeNum < 0 || feeNum >= numericAmount) {
        setActionError('عمولة البنك يجب أن تكون أقل من إجمالي التسوية.');
        return;
      }
    }
    if (action === 'adjust' && (!effectiveOpBranch || !reference.trim())) {
      setActionError('أدخل سبب التسوية وتأكد من وجود فرع نشط.');
      return;
    }

    setActionLoading(true);
    setActionError(null);
    try {
      const idempotencyKey = idempotencyKeyForAttempt(actionIdempotencyKeyRef);
      if (action === 'deposit' || action === 'withdraw') {
        const payload = {
          amount: numericAmount,
          ...(effectiveOpBranch ? { branch_id: effectiveOpBranch } : {}),
          ...(reference.trim() ? { reference: reference.trim(), notes: reference.trim() } : {}),
          idempotency_key: idempotencyKey,
        };
        if (action === 'deposit') await financialAccountsAPI.deposit(String(route.params.id), payload);
        else await financialAccountsAPI.withdraw(String(route.params.id), payload);
      } else if (action === 'adjust' && effectiveOpBranch) {
        await financialAccountsAPI.adjust(String(route.params.id), {
          branch_id: effectiveOpBranch,
          direction: adjustDirection,
          amount: numericAmount,
          reason: reference.trim(),
          idempotency_key: idempotencyKey,
        });
      } else if (action === 'settle_card' && targetAccountId && effectiveOpBranch) {
        const feeNum = Math.max(0, Number(cardFeeAmount || 0));
        const netBank = Number((numericAmount - feeNum).toFixed(2));
        await financialAccountsAPI.createCardSettlement({
          branch_id: effectiveOpBranch,
          clearing_financial_account_id: String(route.params.id),
          bank_financial_account_id: targetAccountId,
          gross_amount: numericAmount,
          fee_amount: feeNum,
          net_bank_amount: netBank,
          settlement_reference: reference.trim(),
          settlement_date: cardSettleDate || todayLocalDateString(),
          idempotency_key: idempotencyKey,
        });
        toast.success('تم ترحيل تسوية البطاقات إلى الحساب البنكي');
      } else if (targetAccountId && effectiveOpBranch) {
        await financialAccountsAPI.transfer({
          from_financial_account_id: String(route.params.id),
          to_financial_account_id: targetAccountId,
          branch_id: effectiveOpBranch,
          amount: numericAmount,
          ...(reference.trim() ? { reference: reference.trim() } : {}),
          idempotency_key: idempotencyKey,
        });
      }
      setAction(null);
      setConfirmVisible(false);
      completeIdempotencyAttempt(actionIdempotencyKeyRef);
      await refreshAll();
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

  const openEdit = () => {
    if (!account) return;
    setEditName(account.name ?? '');
    setEditProvider(account.provider_name ?? '');
    setEditScope(account.branch_scope === 'selected_branches' ? 'selected_branches' : 'all_branches');
    setEditBranchIds((account.branch_links ?? []).filter((l) => l.is_active !== false).map((l) => String(l.branch_id)));
    setEditAllowSales(account.allow_sales !== false);
    setEditAllowRefunds(account.allow_refunds !== false);
    setEditAllowExpenses(account.allow_expenses !== false);
    setEditAllowPayroll(account.allow_payroll === true);
    setEditAllowSupplierPayments(account.allow_supplier_payments === true);
    setEditAllowPurchasePayments(account.allow_purchase_payments === true);
    setEditAllowDeposits(account.allow_deposits !== false);
    setEditAllowWithdrawals(account.allow_withdrawals !== false);
    setEditAllowTransfers(account.allow_transfers !== false);
    setEditAllowAdjust(account.allow_manual_adjustments !== false);
    setEditDefaultGlobal(account.is_default_global === true);
    setEditNotes(String((account as { notes?: string | null }).notes ?? ''));
    setEditOpen(true);
  };

  const submitEdit = async () => {
    if (!account) return;
    if (!editName.trim()) {
      toast.error('أدخل اسم الحساب المالي.');
      return;
    }
    if (isCashAccount && editScope === 'all_branches') {
      toast.error('الحسابات النقدية وأدراج الكاشير يجب ربطها بفرع محدد.');
      return;
    }
    if (isCashAccount && editBranchIds.length > 1) {
      toast.error('الحساب النقدي أو الدرج يرتبط بفرع واحد فقط.');
      return;
    }
    setEditSaving(true);
    try {
      const rawAccount = account as FinancialAccount & {
        identifier_type?: string | null;
        allow_negative?: boolean;
      };
      const existingDefaults = (account.branch_links ?? [])
        .filter((l) => l.is_default)
        .map((l) => String(l.branch_id))
        .filter((bId) => editScope === 'all_branches' || editBranchIds.includes(bId));
      await financialAccountsAPI.update(String(account.id), {
        name: editName.trim(),
        account_type: String(account.account_type || 'cash_vault'),
        payment_method: String(account.payment_method || 'cash'),
        provider_name: editProvider.trim() || null,
        identifier_type: rawAccount.identifier_type ?? null,
        currency: String(account.currency || 'EGP'),
        branch_scope: isCashAccount ? 'selected_branches' : editScope,
        branch_ids: (isCashAccount || editScope === 'selected_branches') ? editBranchIds : [],
        default_branch_ids: existingDefaults,
        is_active: account.is_active !== false,
        is_default_global: editDefaultGlobal,
        allow_negative: rawAccount.allow_negative === true,
        allow_sales: editAllowSales,
        allow_refunds: editAllowRefunds,
        allow_expenses: editAllowExpenses,
        allow_payroll: editAllowPayroll,
        allow_supplier_payments: editAllowSupplierPayments,
        allow_purchase_payments: editAllowPurchasePayments,
        allow_deposits: editAllowDeposits,
        allow_withdrawals: editAllowWithdrawals,
        allow_transfers: editAllowTransfers,
        allow_manual_adjustments: editAllowAdjust,
        notes: editNotes.trim() || null,
      });
      toast.success('تم تحديث بيانات الحساب');
      setEditOpen(false);
      await refreshAll();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setEditSaving(false);
    }
  };

  const toggleActiveStatus = async () => {
    if (!account) return;
    setStatusBusy(true);
    try {
      if (account.is_active === false) {
        await financialAccountsAPI.activate(String(account.id));
        toast.success('تم تفعيل الحساب');
      } else {
        await financialAccountsAPI.deactivate(String(account.id));
        toast.success('تم تعطيل الحساب');
      }
      setStatusConfirmOpen(false);
      await refreshAll();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setStatusBusy(false);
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
        <AppSkeletonDetailHero />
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
  const actionTitle =
    action === 'deposit'
      ? 'إيداع'
      : action === 'withdraw'
        ? 'سحب'
        : action === 'adjust'
          ? 'تسوية رصيد'
          : action === 'settle_card'
            ? 'تسوية ماكينة البطاقات'
            : 'تحويل';

  return (
    <AppScreen
      title={account?.name ?? route.params.name ?? 'الحساب المالي'}
      onBack={embedded ? undefined : navigation.goBack}
      onRefresh={() => void refreshAll()}
      refreshing={refreshing}
      noHeader={embedded}
      safeEdges={embedded ? [] : undefined}
      contentStyle={embedded ? { padding: spacing.md, paddingTop: spacing.sm } : undefined}
    >
      <View style={{ width: '100%', maxWidth, alignSelf: 'center', padding: embedded ? spacing.xs : spacing.lg, gap: spacing.lg }}>
        {error ? <AppErrorState message={error} onRetry={() => void loadAccount()} /> : null}
        {account ? (
          <>
            <MadarSurface style={{ gap: spacing.md }}>
              <DocumentHeader
                title={account.name}
                subtitle={[account.provider_name, paymentMethodLabel(account.payment_method), account.masked_identifier ? `\u2066${account.masked_identifier}\u2069` : null].filter(Boolean).join('\u200F · \u200F')}
                statusLabel={active ? 'نشط' : 'متوقف'}
                statusTone={active ? 'success' : 'danger'}
                amount={account.balance == null ? '—' : Number(account.balance)}
                currency={account.balance == null ? undefined : (account.currency ?? 'ج.م')}
              />
              {identifier ? (
                <AppText style={{ ...textLtr, color: c.warning, fontFamily: fonts.bold }}>{identifier}</AppText>
              ) : null}
              {hasPermission(user, ['view_sensitive_account_identifiers', 'manage_treasuries', 'access_admin_routes']) && account.masked_identifier && !identifier ? (
                <View style={{ alignSelf: 'flex-start' }}>
                  <AppButton title="كشف المعرف بإذن" variant="secondary" size="sm" onPress={() => void reveal()} />
                </View>
              ) : null}

              {active ? (
                <View style={{ paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: c.borderSubtle }}>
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
                      ...(isCardClearing && canSettleCard
                        ? [{ id: 'settle_card', label: 'تسوية بطاقات', icon: 'credit-card' as const, onPress: () => void openAction('settle_card'), tone: 'accent' as const }]
                        : []),
                      ...(canAdjust && account.allow_manual_adjustments !== false
                        ? [{ id: 'adjust', label: 'تسوية', icon: 'sliders' as const, onPress: () => void openAction('adjust') }]
                        : []),
                      ...(canManage && isGlobal
                        ? [
                            { id: 'edit', label: 'تعديل', icon: 'pencil' as const, onPress: openEdit },
                            ...(!isCashAccount
                              ? [{ id: 'toggle', label: 'تعطيل', icon: 'pause-circle' as const, onPress: () => setStatusConfirmOpen(true), tone: 'danger' as const }]
                              : []),
                          ]
                        : []),
                    ]}
                  />
                </View>
              ) : (
                <View style={{ gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: c.borderSubtle }}>
                  <AppBanner tone="warning" message="هذا الحساب متوقف؛ الحركات الجديدة معطلة." />
                  {canManage && isGlobal ? (
                    <View style={{ ...flexRow, gap: spacing.sm }}>
                      <AppButton title="تفعيل الحساب" onPress={() => setStatusConfirmOpen(true)} style={{ flex: 1 }} />
                      <AppButton title="تعديل الإعدادات" variant="secondary" onPress={openEdit} style={{ flex: 1 }} />
                    </View>
                  ) : null}
                </View>
              )}
            </MadarSurface>

            <MadarSection title="نطاق الحساب وقدراته">
              <MadarSurface style={{ gap: spacing.sm }}>
                <View style={{ ...flexRow, justifyContent: 'space-between', gap: spacing.md, paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: c.borderSubtle }}>
                  <AppText style={{ ...textStart, color: c.textMuted, fontFamily: fonts.medium, fontSize: typography.small }}>نطاق الفروع</AppText>
                  <AppText style={{ ...textStart, color: c.text, fontFamily: fonts.bold, fontSize: typography.small }}>
                    {account.branch_scope === 'all_branches' ? 'كل الفروع' : account.branch_scope === 'selected_branches' ? `${account.branch_links?.length ?? 0} فروع محددة` : 'غير محدد'}
                  </AppText>
                </View>
                <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
                  <CapabilityCell label="مبيعات" enabled={account.allow_sales} />
                  <CapabilityCell label="مرتجعات" enabled={account.allow_refunds} />
                  <CapabilityCell label="مصروفات" enabled={account.allow_expenses} />
                  <CapabilityCell label="رواتب" enabled={account.allow_payroll} />
                  <CapabilityCell label="دفعات موردين" enabled={account.allow_supplier_payments} />
                  <CapabilityCell label="دفعات مشتريات" enabled={account.allow_purchase_payments} />
                  <CapabilityCell label="إيداع" enabled={account.allow_deposits} />
                  <CapabilityCell label="سحب" enabled={account.allow_withdrawals} />
                  <CapabilityCell label="تحويل" enabled={account.allow_transfers} />
                  <CapabilityCell label="تسوية يدوية" enabled={account.allow_manual_adjustments} />
                </View>
                {(account.reconciliation as { has_warning?: boolean } | null | undefined)?.has_warning === true ? (
                  <AppBanner tone="warning" message="راجع حالة المطابقة قبل تنفيذ حركة جديدة." />
                ) : null}
              </MadarSurface>
            </MadarSection>

            {isCardClearing && cardSettlements.length > 0 ? (
              <MadarSection title={`تسويات البطاقات الأخيرة (${cardSettlements.length})`}>
                <MadarSurface padded={false}>
                  {cardSettlements.slice(0, 10).map((cs, idx, arr) => {
                    const reversed = Boolean(cs.reversed_at) || cs.status === 'reversed';
                    return (
                      <View
                        key={cs.id}
                        style={[
                          idx < arr.length - 1 && {
                            borderBottomWidth: 1,
                            borderBottomColor: c.borderSubtle,
                          },
                        ]}
                      >
                        <FinancialRow
                          primary={`\u2066${cs.settlement_reference}\u2069${reversed ? ' (معكوسة)' : ''}`}
                          secondary={[
                            cs.bank_account?.name ? `إلى ${cs.bank_account.name}` : null,
                            Number(cs.fee_amount ?? 0) > 0 ? `عمولة ${money(cs.fee_amount ?? 0)}` : null,
                            `صافي ${money(cs.net_bank_amount ?? 0)}`,
                          ].filter(Boolean).join('\u200F · \u200F')}
                          meta={calendarDateText(cs.settlement_date)}
                          amount={Number(cs.gross_amount ?? 0)}
                          currency={account.currency ?? 'ج.م'}
                          amountTone={reversed ? 'muted' : 'positive'}
                          showDivider={false}
                        />
                        {!reversed && canSettleCard ? (
                          <View style={{ ...flexRow, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
                            <AppButton
                              title="عكس التسوية"
                              size="sm"
                              variant="dangerGhost"
                              onPress={() => {
                                setReverseSettlementId(cs.id);
                                setReverseSettlementReason('');
                              }}
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </MadarSurface>
              </MadarSection>
            ) : null}

            {transactionsError ? <AppErrorState message={transactionsError} onRetry={() => void loadTransactions()} /> : null}
            {transactionsLoading && transactions.length === 0 ? <AppSkeletonList rows={4} /> : null}
            <MadarSection title={`دفتر الحركة (${transactions.length})`}>
              <MadarSurface padded={false}>
                {!transactionsLoading && transactions.length === 0 ? (
                  <DenseRow primary="لا توجد حركات مسجلة في نطاق الفرع الحالي." showDivider={false} />
                ) : (
                  transactions.map((row, idx) => (
                    <FinancialTransactionRow
                      key={String(row.id)}
                      row={row}
                      showDivider={idx < transactions.length - 1}
                      onOpenSource={(target) => (navigation as any).navigate(target.screen, target.params)}
                    />
                  ))
                )}
              </MadarSurface>
            </MadarSection>
          </>
        ) : null}
      </View>

      <AppBottomSheet
        visible={Boolean(action)}
        onClose={() => {
          if (!actionLoading) {
            setAction(null);
            setConfirmVisible(false);
            completeIdempotencyAttempt(actionIdempotencyKeyRef);
          }
        }}
        title={actionTitle}
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              style={{ flex: 1 }}
              disabled={actionLoading}
              onPress={() => {
                setAction(null);
                setConfirmVisible(false);
                completeIdempotencyAttempt(actionIdempotencyKeyRef);
              }}
            />
            <AppButton
              title={`مراجعة ${actionTitle}`}
              style={{ flex: 1 }}
              onPress={() => setConfirmVisible(true)}
              loading={actionLoading}
              disabled={
                transferLoading ||
                !amount ||
                ((action === 'transfer' || action === 'settle_card') && !targetAccountId) ||
                ((action === 'adjust' || action === 'settle_card') && !reference.trim())
              }
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          {action === 'adjust' ? (
            <AppSegmentedControl
              value={adjustDirection}
              onChange={(v) => setAdjustDirection((v as 'in' | 'out') || 'in')}
              options={[
                { value: 'in', label: 'زيادة (+ وارد)' },
                { value: 'out', label: 'خصم (− صادر)' },
              ]}
            />
          ) : null}
          {!branchId && (action === 'transfer' || action === 'settle_card' || action === 'adjust') ? (
            <AppPicker
              label="الفرع *"
              value={transferBranchId}
              options={branches.map((b) => ({ label: b.name, value: String(b.id) }))}
              onChange={(nextB) => {
                setTransferBranchId(nextB);
                if (action === 'transfer' || action === 'settle_card') {
                  void loadTransferTargets(nextB, action === 'settle_card');
                }
              }}
              required
            />
          ) : null}
          {action === 'transfer' || action === 'settle_card' ? (
            transferLoading ? <AppLoadingState message="جاري تحميل الحسابات المتاحة…" /> : (
              <AppPicker
                label={action === 'settle_card' ? 'الحساب البنكي المستلم *' : 'الحساب المستلم'}
                value={targetAccountId}
                options={transferOptions}
                onChange={setTargetAccountId}
                required
              />
            )
          ) : null}
          <AppAmountInput label={action === 'settle_card' ? 'إجمالي المبلغ المُسوّى' : 'المبلغ'} value={amount} onChangeText={setAmount} required />
          {action === 'settle_card' ? (
            <>
              <AppAmountInput label="عمولة البنك / الماكينة" value={cardFeeAmount} onChangeText={setCardFeeAmount} />
              <AppDatePicker label="تاريخ التسوية *" value={cardSettleDate} onChange={setCardSettleDate} />
            </>
          ) : null}
          <AppInput
            label={action === 'adjust' ? 'سبب التسوية *' : action === 'settle_card' ? 'مرجع التسوية البنكية *' : 'المرجع / الملاحظات'}
            value={reference}
            onChangeText={setReference}
            multiline={action !== 'settle_card'}
          />
          {actionError ? <AppBanner tone="danger" message={actionError} /> : null}
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={Boolean(reverseSettlementId)}
        onClose={() => { if (!reverseSettlementBusy) setReverseSettlementId(null); }}
        title="عكس تسوية البطاقات"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              style={{ flex: 1 }}
              disabled={reverseSettlementBusy}
              onPress={() => setReverseSettlementId(null)}
            />
            <AppButton
              title="تأكيد عكس التسوية"
              variant="danger"
              style={{ flex: 1 }}
              loading={reverseSettlementBusy}
              disabled={reverseSettlementReason.trim().length < 3}
              onPress={async () => {
                if (!reverseSettlementId) return;
                setReverseSettlementBusy(true);
                try {
                  await financialAccountsAPI.reverseCardSettlement(reverseSettlementId, reverseSettlementReason.trim());
                  toast.success('تم عكس تسوية البطاقات');
                  setReverseSettlementId(null);
                  await refreshAll();
                } catch (err) {
                  toast.error(normalizeApiError(err).message);
                } finally {
                  setReverseSettlementBusy(false);
                }
              }}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput label="سبب العكس *" value={reverseSettlementReason} onChangeText={setReverseSettlementReason} multiline />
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

      <ConfirmDialog
        visible={statusConfirmOpen}
        title={account?.is_active === false ? 'تفعيل الحساب المالي' : 'تعطيل الحساب المالي'}
        message={
          account?.is_active === false
            ? 'سيعود الحساب متاحاً للعمليات المسموحة ضمن نطاقه.'
            : 'سيتم إيقاف قبول الحركات الجديدة على هذا الحساب دون حذف سجله التاريخي.'
        }
        confirmLabel={account?.is_active === false ? 'تفعيل' : 'تعطيل'}
        onConfirm={() => void toggleActiveStatus()}
        onCancel={() => { if (!statusBusy) setStatusConfirmOpen(false); }}
        loading={statusBusy}
      />

      <AppBottomSheet
        visible={editOpen}
        onClose={() => { if (!editSaving) setEditOpen(false); }}
        title="تعديل الحساب المالي"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="إلغاء" variant="secondary" style={{ flex: 1 }} disabled={editSaving} onPress={() => setEditOpen(false)} />
            <AppButton title="حفظ التعديلات" style={{ flex: 1 }} loading={editSaving} onPress={() => void submitEdit()} />
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
          <AppInput label="اسم الحساب *" value={editName} onChangeText={setEditName} />
          <AppInput label="مقدم الخدمة / البنك" value={editProvider} onChangeText={setEditProvider} />
          {!isCashAccount ? (
            <AppSegmentedControl
              value={editScope}
              onChange={(v) => setEditScope((v as 'all_branches' | 'selected_branches') || 'all_branches')}
              options={[
                { value: 'all_branches', label: 'كل الفروع' },
                { value: 'selected_branches', label: 'فروع محددة' },
              ]}
            />
          ) : null}
          {(isCashAccount || editScope === 'selected_branches') ? (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              {branches.map((b) => {
                const bId = String(b.id);
                const selected = editBranchIds.includes(bId);
                return (
                  <AppButton
                    key={bId}
                    title={b.name}
                    size="sm"
                    variant={selected ? 'primary' : 'outline'}
                    onPress={() =>
                      setEditBranchIds((prev) =>
                        isCashAccount
                          ? [bId]
                          : prev.includes(bId)
                            ? prev.filter((x) => x !== bId)
                            : [...prev, bId],
                      )
                    }
                  />
                );
              })}
            </View>
          ) : null}
          <AppSectionHeader title="الصلاحيات التشغيلية للحساب" />
          {[
            { label: 'حساب افتراضي عام', val: editDefaultGlobal, set: setEditDefaultGlobal },
            { label: 'السماح بالمبيعات', val: editAllowSales, set: setEditAllowSales },
            { label: 'السماح بالمرتجعات', val: editAllowRefunds, set: setEditAllowRefunds },
            { label: 'السماح بالمصروفات', val: editAllowExpenses, set: setEditAllowExpenses },
            { label: 'السماح بالرواتب', val: editAllowPayroll, set: setEditAllowPayroll },
            { label: 'السماح بدفعات الموردين', val: editAllowSupplierPayments, set: setEditAllowSupplierPayments },
            { label: 'السماح بدفعات المشتريات', val: editAllowPurchasePayments, set: setEditAllowPurchasePayments },
            { label: 'السماح بالإيداعات', val: editAllowDeposits, set: setEditAllowDeposits },
            { label: 'السماح بالسحب', val: editAllowWithdrawals, set: setEditAllowWithdrawals },
            { label: 'السماح بالتحويلات', val: editAllowTransfers, set: setEditAllowTransfers },
            { label: 'السماح بالتسويات اليدوية', val: editAllowAdjust, set: setEditAllowAdjust },
          ].map((row) => (
            <View key={row.label} style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
              <AppText style={{ ...textStart, color: c.text, fontSize: typography.small }}>{row.label}</AppText>
              <AppSwitch value={row.val} onValueChange={row.set} />
            </View>
          ))}
          <AppInput label="ملاحظات" value={editNotes} onChangeText={setEditNotes} multiline />
        </View>
      </AppBottomSheet>
    </AppScreen>
  );
}

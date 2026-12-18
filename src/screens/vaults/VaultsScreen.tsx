import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View } from 'react-native';
import { emitDomainInvalidation, subscribeDomainInvalidation } from '@/services/cache/domainInvalidation';
import { flexRow, textStart } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { shiftsAPI } from '@/api/shifts';
import {
  vaultsAPI,
  type VaultDepositClassification,
  type VaultWithdrawClassification,
} from '@/api/vaults';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppButton, AppInput, AppSectionHeader, AppBadge, AppSelect } from '@/components/ui';
import { FinancialRow, OperationalRow } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useBranchStore } from '@/store/branchStore';
import { extractArray, extractData } from '@/utils/data';
import { dateText, money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { createUuid } from '@/utils/uuid';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { typography } from '@/constants/typography';

type MovementType = 'deposit' | 'withdraw' | 'transfer';

const DEPOSIT_CLASSES: { label: string; value: VaultDepositClassification }[] = [
  { label: 'تحصيل عملاء', value: 'customer_collection' },
  { label: 'إيراد آخر', value: 'other_income' },
  { label: 'استرداد مسترد', value: 'refund_recovery' },
  { label: 'مصدر خارجي آخر', value: 'other_external_source' },
];

const WITHDRAW_CLASSES: { label: string; value: VaultWithdrawClassification }[] = [
  { label: 'مصروف تشغيلي', value: 'operating_expense' },
  { label: 'استخدام خارجي آخر', value: 'other_external_use' },
];

export function VaultsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { can } = usePermissions();
  const canViewVaults = can([
    'view_financial_accounts',
    'view_account_balances',
    'manage_financial_accounts',
    'manage_treasuries',
    'access_admin_routes',
  ]);
  const canViewBalances = can([
    'view_account_balances',
    'manage_financial_accounts',
    'manage_treasuries',
    'access_admin_routes',
  ]);
  const canDeposit = can(['create_external_deposit', 'create_deposit', 'manage_treasuries', 'access_admin_routes']);
  const canWithdraw = can(['create_external_withdrawal', 'create_withdrawal', 'manage_treasuries', 'access_admin_routes']);
  const canTransfer = can(['create_transfer', 'manage_treasuries', 'access_admin_routes']);
  const canViewTransactions = can(['view_account_transactions', 'manage_treasuries', 'access_admin_routes']);
  const canManageShifts = can(['manage_shifts', 'access_admin_routes']);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const [vaults, setVaults] = useState<Record<string, unknown>[]>([]);
  const [shift, setShift] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [movementOpen, setMovementOpen] = useState(false);
  const [movementType, setMovementType] = useState<MovementType>('deposit');
  const [movementVault, setMovementVault] = useState<Record<string, unknown> | null>(null);
  const [toVaultId, setToVaultId] = useState<string | null>(null);
  const [classification, setClassification] = useState<string>('customer_collection');
  const [movementAmount, setMovementAmount] = useState('');
  const [movementNotes, setMovementNotes] = useState('');
  const [movementReference, setMovementReference] = useState('');
  const [movementSubmitting, setMovementSubmitting] = useState(false);
  const [movementError, setMovementError] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const idempotencyRef = useRef<string | null>(null);

  const firstFocusRef = useRef(true);

  const load = useCallback(async () => {
    if (!canViewVaults) {
      setVaults([]);
      setShift(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [vaultsRes, shiftRes] = await Promise.all([
        vaultsAPI.list({ active_only: true }),
        activeBranch?.id ? shiftsAPI.current(activeBranch.id) : Promise.resolve({ data: null }),
      ]);
      setVaults(extractArray(vaultsRes));
      setShift(extractData<Record<string, unknown> | null>(shiftRes as any) ?? null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [activeBranch?.id, canViewVaults]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => subscribeDomainInvalidation(
    ['vaults', 'sales', 'expenses', 'purchases', 'shifts'],
    () => { void load(); },
  ), [load]);

  useFocusEffect(useCallback(() => {
    if (firstFocusRef.current) {
      firstFocusRef.current = false;
      return undefined;
    }
    void load();
    return undefined;
  }, [load]));

  const transferTargets = useMemo(
    () => vaults
      .filter((row) => String(row.id) !== String(movementVault?.id ?? ''))
      .map((row) => ({ label: String(row.name ?? row.id), value: String(row.id) })),
    [vaults, movementVault?.id],
  );

  const openMovement = (vault: Record<string, unknown>, type: MovementType) => {
    setMovementVault(vault);
    setMovementType(type);
    setMovementAmount('');
    setMovementNotes('');
    setMovementReference('');
    setToVaultId(null);
    setClassification(type === 'withdraw' ? 'operating_expense' : 'customer_collection');
    setMovementError(null);
    idempotencyRef.current = null;
    setMovementOpen(true);
  };

  const handleMovement = async () => {
    if (!movementVault || !movementAmount) { setMovementError('أدخل المبلغ'); return; }
    const amount = Number(movementAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setMovementError('المبلغ يجب أن يكون أكبر من صفر');
      return;
    }
    if (movementType !== 'transfer' && !classification) {
      setMovementError('اختر تصنيف الحركة');
      return;
    }
    if (movementType === 'transfer' && !toVaultId) {
      setMovementError('اختر الخزنة الهدف');
      return;
    }
    setMovementSubmitting(true);
    setMovementError(null);
    if (!idempotencyRef.current) idempotencyRef.current = createUuid();
    try {
      const vaultId = String(movementVault.id);
      const branchId = activeBranch?.id;
      if (movementType === 'deposit') {
        await vaultsAPI.deposit(vaultId, {
          amount,
          classification: classification as VaultDepositClassification,
          ...(branchId ? { branch_id: branchId } : {}),
          ...(movementNotes ? { notes: movementNotes } : {}),
          ...(movementReference ? { reference: movementReference } : {}),
          idempotency_key: idempotencyRef.current,
        });
      } else if (movementType === 'withdraw') {
        await vaultsAPI.withdraw(vaultId, {
          amount,
          classification: classification as VaultWithdrawClassification,
          ...(branchId ? { branch_id: branchId } : {}),
          ...(movementNotes ? { notes: movementNotes } : {}),
          ...(movementReference ? { reference: movementReference } : {}),
          idempotency_key: idempotencyRef.current,
        });
      } else {
        await vaultsAPI.transfer({
          from_vault_id: vaultId,
          to_vault_id: String(toVaultId),
          amount,
          ...(branchId ? { branch_id: branchId } : {}),
          ...(movementNotes ? { notes: movementNotes } : {}),
          ...(movementReference ? { reference: movementReference } : {}),
          idempotency_key: idempotencyRef.current,
        });
      }
      idempotencyRef.current = null;
      setMovementOpen(false);
      emitDomainInvalidation('vaults', 'shifts');
      void load();
    } catch (err) {
      setMovementError(normalizeApiError(err).message);
    } finally {
      setMovementSubmitting(false);
    }
  };

  const shiftCashRaw = Number(shift?.expected_cash ?? shift?.starting_cash ?? 0);
  const shiftCash = money(shiftCashRaw);
  const title =
    movementType === 'deposit' ? 'إيداع' : movementType === 'withdraw' ? 'سحب' : 'تحويل بين الخزن';

  if (!canViewVaults) {
    return (
      <ListScreenLayout title="الخزنة / الورديات" subtitle="إيداع وسحب وتحويل وإدارة الورديات">
        <AppErrorState message="لا تملك صلاحية عرض الخزائن." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="الخزنة / الورديات"
      subtitle="إيداع وسحب وتحويل وإدارة الورديات"
      onRefresh={load}
      refreshing={loading}
      hero={{
        eyebrow: 'المالية',
        title: 'الخزنة / الورديات',
        subtitle: 'إيداع وسحب وتحويل وإدارة الورديات',
        stats: [
          { label: 'الخزن النشطة', value: vaults.length },
          { label: 'نقدية الوردية', value: shiftCash },
        ],
        actions: (
          <>
            {canManageShifts ? (
              <AppButton title="إدارة الورديات" variant="secondary" onPress={() => navigation.navigate('ShiftManagement')} />
            ) : null}
            {canViewTransactions ? (
              <AppButton title="الحركات" variant="outline" onPress={() => navigation.navigate('VaultTransactions')} />
            ) : null}
          </>
        ),
      }}
    >
      {loading && vaults.length === 0 ? <AppLoadingState /> : null}
      {error && vaults.length === 0 ? <AppErrorState message={error} onRetry={load} /> : null}
      {!error || vaults.length > 0 ? (
        <View style={{ flex: 1, gap: spacing.md }}>
          {shift ? (
            <OperationalRow
              primary={`وردية ${shift.shift_no ?? shift.id}`}
              secondary={dateText(String(shift.opened_at ?? ''))}
              statusLabel="مفتوحة"
              statusTone="success"
              amount={shiftCashRaw}
              currency="ج.م"
            />
          ) : (
            <AppEmptyState title="لا توجد وردية نشطة" />
          )}
          <ResourceList
            data={vaults}
            loading={false}
            refreshing={loading}
            onRefresh={load}
            emptyTitle="لا توجد خزن"
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => (
              <View style={{ gap: spacing.sm }}>
                <FinancialRow
                  primary={String(item.name ?? 'خزنة')}
                  secondary={String((item.branch as any)?.name ?? '')}
                  amount={canViewBalances && item.balance != null ? Number(item.balance) : '—'}
                  currency={canViewBalances && item.balance != null ? 'ج.م' : undefined}
                  status={<AppBadge label={item.is_active === false ? 'غير نشطة' : 'نشطة'} tone={item.is_active === false ? 'warning' : 'success'} />}
                />
                {(canDeposit || canWithdraw || canTransfer) ? (
                  <View style={{ ...flexRow, gap: spacing.sm, flexWrap: 'wrap' }}>
                    {canDeposit ? <AppButton title="إيداع" variant="primary" onPress={() => openMovement(item, 'deposit')} style={{ flexGrow: 1 }} /> : null}
                    {canWithdraw ? <AppButton title="سحب" variant="secondary" onPress={() => openMovement(item, 'withdraw')} style={{ flexGrow: 1 }} /> : null}
                    {canTransfer ? <AppButton title="تحويل" variant="outline" onPress={() => openMovement(item, 'transfer')} style={{ flexGrow: 1 }} /> : null}
                  </View>
                ) : null}
              </View>
            )}
          />
        </View>
      ) : null}

      <AppBottomSheet visible={movementOpen} onClose={() => setMovementOpen(false)}>
        <View style={{ gap: spacing.md }}>
          <AppSectionHeader title={title} />
          {movementVault ? (
            <Text style={{ color: c.text, fontSize: typography.body, fontWeight: '800', ...textStart }}>
              {String(movementVault.name ?? 'خزنة')}{canViewBalances && movementVault.balance != null ? `: ${money(movementVault.balance)}` : ''}
            </Text>
          ) : null}
          {movementType === 'transfer' ? (
            <AppSelect
              label="إلى خزنة"
              value={toVaultId}
              options={transferTargets}
              onChange={setToVaultId}
            />
          ) : (
            <AppSelect
              label="تصنيف الحركة"
              value={classification}
              options={movementType === 'deposit' ? DEPOSIT_CLASSES : WITHDRAW_CLASSES}
              onChange={(value) => setClassification(value || classification)}
            />
          )}
          <AppInput
            label="المبلغ"
            keyboardType="numeric"
            value={movementAmount}
            onChangeText={setMovementAmount}
            placeholder="أدخل المبلغ"
          />
          <AppInput
            label="مرجع (اختياري)"
            value={movementReference}
            onChangeText={setMovementReference}
          />
          <AppInput
            label="ملاحظات"
            value={movementNotes}
            onChangeText={setMovementNotes}
            multiline
          />
          {movementError ? <Text style={{ color: c.danger, ...textStart, fontWeight: '800' }}>{movementError}</Text> : null}
          <AppButton
            title={`متابعة ${title}`}
            loading={movementSubmitting}
            disabled={!movementAmount}
            onPress={() => setConfirmVisible(true)}
          />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={confirmVisible}
        title={`تأكيد ${title}`}
        message={`${title} بمبلغ ${money(Number(movementAmount) || 0)}`}
        confirmLabel="تأكيد"
        onConfirm={() => { setConfirmVisible(false); void handleMovement(); }}
        onCancel={() => setConfirmVisible(false)}
        loading={movementSubmitting}
      />
    </ListScreenLayout>
  );
}

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppInput, AppSelect, AppText } from '@/components/ui';
import { shiftsAPI } from '@/api/shifts';
import { vaultsAPI } from '@/api/vaults';
import { financialAccountsAPI } from '@/api/financialAccounts';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { usePosStore } from '@/store/posStore';
import { captureBranchMutationSnapshot, isBranchMutationSnapshotCurrent, type BranchMutationSnapshot } from '@/services/session/generation';
import { parsePrintSequenceMode } from '@/utils/printSequencePolicy';
import { extractArray, extractData } from '@/utils/data';
import { money } from '@/utils/format';
import type { FinancialAccount } from '@/types/api';
import { normalizeApiError } from '@/utils/errors';
import { hasPermission, hasRole } from '@/utils/permissions';
import { flexRow, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { useToast } from '@/components/feedback';
import type { ShiftFilterUser } from '@/types/shifts';

type Props = {
  visible: boolean;
  branchId: string | null;
  onClose: () => void;
  onSuccess: () => void;
  /** POS gate: blocking sheet with exit action. Default: optional sheet from shift management. */
  mode?: 'default' | 'required';
  onExitPos?: () => void;
  registerMode?: 'legacy_shared_drawer' | 'multi_register';
};

export function OpenShiftSheet({
  visible,
  branchId,
  onClose,
  onSuccess,
  mode = 'default',
  onExitPos,
  registerMode,
}: Props) {
  const toast = useToast();
  const c = useColors();
  const isRequired = mode === 'required';
  const branches = useBranchStore((s) => s.branches);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const targetBranch = branches.find((b) => String(b.id) === String(branchId ?? '')) ?? activeBranch;
  const resolvedRegisterMode =
    registerMode ??
    ((targetBranch?.settings as { register_mode?: string } | undefined)?.register_mode === 'multi_register'
      ? 'multi_register'
      : 'legacy_shared_drawer');
  const isMultiRegister = resolvedRegisterMode === 'multi_register';
  const user = useAuthStore((s) => s.user);
  const [vaults, setVaults] = useState<Record<string, unknown>[]>([]);
  const [vaultId, setVaultId] = useState<string | null>(null);
  const [startingCash, setStartingCash] = useState('');
  const [openingCashSource, setOpeningCashSource] = useState<'retained_in_drawer' | 'internal_transfer' | 'zero' | 'manual'>('retained_in_drawer');
  const [sourceAccountId, setSourceAccountId] = useState<string | null>(null);
  const [transferSources, setTransferSources] = useState<FinancialAccount[]>([]);
  const [openingReference, setOpeningReference] = useState('');
  const [printSequenceStart, setPrintSequenceStart] = useState('1');
  const catalogSettings = usePosStore((s) => s.catalogSettings);
  const printSeqMode = parsePrintSequenceMode(catalogSettings?.print_sequence_mode);
  const printSeqMax = catalogSettings?.print_sequence_max != null ? String(catalogSettings.print_sequence_max) : '';
  const showManualPrintStart = !isMultiRegister && printSeqMode === 'manual_start';
  const showWrapPrintHint = !isMultiRegister && printSeqMode === 'wrap_from_one' && printSeqMax !== '';
  const [assignableUsers, setAssignableUsers] = useState<ShiftFilterUser[]>([]);
  const [shiftOwnerId, setShiftOwnerId] = useState<string | null>(null);
  const [loadingVaults, setLoadingVaults] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const mutationContextRef = useRef<BranchMutationSnapshot | null>(null);

  useLayoutEffect(() => {
    if (!visible) {
      mutationContextRef.current = null;
      return;
    }
    if (mutationContextRef.current) return;
    const activeBranchId = useBranchStore.getState().activeBranch?.id ?? null;
    mutationContextRef.current = captureBranchMutationSnapshot(activeBranchId, branchId);
  }, [branchId, visible]);

  const canAssignShiftOwner = Boolean(
    user &&
      (user.is_super_admin ||
        hasPermission(user, 'access_admin_routes') ||
        hasRole(user, ['owner', 'partner', 'branch_manager'])),
  );

  useEffect(() => {
    if (!visible) return;
    if (user?.id) setShiftOwnerId(String(user.id));
    setStartingCash('');
    setOpeningCashSource(isMultiRegister ? 'zero' : 'retained_in_drawer');
    setSourceAccountId(null);
    setOpeningReference('');
    setPrintSequenceStart('1');
    setErrorMsg(null);
  }, [isMultiRegister, visible, user?.id]);

  useEffect(() => {
    if (!visible || !branchId || isMultiRegister) {
      if (isMultiRegister) {
        setVaults([]);
        setVaultId(null);
        setLoadingVaults(false);
      }
      return;
    }
    setLoadingVaults(true);
    let current = true;
    Promise.all([
      vaultsAPI.list({ active_only: true, branch_id: branchId }),
      financialAccountsAPI.available({ branch_id: branchId, capability: 'transfers' }).catch(() => null),
    ])
      .then(([res, faRes]) => {
        if (!current) return;
        const list = extractArray<Record<string, unknown>>(res);
        setVaults(list);
        const chosen = list[0];
        const chosenId = chosen?.id ? String(chosen.id) : null;
        setVaultId((prev) => (prev && list.some((v) => String(v.id) === prev) ? prev : chosenId));
        if (chosen?.balance != null) {
          const bal = Math.max(0, Number(chosen.balance) || 0);
          setStartingCash(bal > 0 ? String(Number(bal.toFixed(2))) : '0');
        }
        const faRows = faRes ? (extractData<FinancialAccount[]>(faRes) ?? []) : [];
        setTransferSources(faRows);
        setSourceAccountId((prev) => (prev && faRows.some((r) => String(r.id) === prev) ? prev : (faRows[0]?.id ? String(faRows[0].id) : null)));
      })
      .catch(() => {
        if (current) {
          setVaults([]);
          setTransferSources([]);
        }
      })
      .finally(() => {
        if (current) setLoadingVaults(false);
      });
    return () => {
      current = false;
    };
  }, [visible, branchId, isMultiRegister]);

  useEffect(() => {
    if (!visible || !canAssignShiftOwner || !branchId || isMultiRegister) return;
    shiftsAPI
      .filterUsers({ branch_id: branchId })
      .then((res) => {
        const list = extractArray<ShiftFilterUser>(res);
        const merged = [...list];
        if (user?.id && !merged.some((u) => u.id === user.id)) {
          merged.unshift({ id: user.id, name: user.name || 'أنا' });
        }
        setAssignableUsers(merged);
      })
      .catch(() => {
        if (user?.id) setAssignableUsers([{ id: user.id, name: user.name || 'أنا' }]);
      });
  }, [visible, canAssignShiftOwner, branchId, user, isMultiRegister]);

  const selectedVault = vaults.find((v) => String(v.id) === String(vaultId ?? ''));
  const retainedBalance = Math.max(0, Number(selectedVault?.balance ?? 0) || 0);

  const handleOpen = async () => {
    if (!branchId) {
      setErrorMsg('اختر فرعاً أولاً');
      return;
    }
    if (!isMultiRegister && !vaultId) {
      setErrorMsg('اختر الخزنة');
      return;
    }
    const effectiveAmount = isMultiRegister
      ? 0
      : openingCashSource === 'zero'
        ? 0
        : openingCashSource === 'retained_in_drawer'
          ? (startingCash.trim() === '' ? retainedBalance : Number(startingCash))
          : Number(startingCash);
    if (!Number.isFinite(effectiveAmount) || effectiveAmount < 0) {
      setErrorMsg('أدخل مبلغ افتتاح صحيح');
      return;
    }
    if (!isMultiRegister && openingCashSource === 'internal_transfer') {
      if (effectiveAmount <= 0) {
        setErrorMsg('أدخل مبلغ التحويل الافتتاحي أكبر من صفر');
        return;
      }
      if (!sourceAccountId) {
        setErrorMsg('اختر الحساب المالي المحوّل منه رصيد الافتتاح');
        return;
      }
    }
    const mutationContext = mutationContextRef.current;
    const currentBranchId = useBranchStore.getState().activeBranch?.id ?? null;
    if (
      !mutationContext ||
      !isBranchMutationSnapshotCurrent(mutationContext, currentBranchId, branchId)
    ) {
      setErrorMsg('تغير الفرع أو الحساب. أعد فتح النموذج قبل المحاولة.');
      return;
    }
    const meId = user?.id;
    const selectedOwner = Number(shiftOwnerId);
    const forUserId =
      !isMultiRegister
      && canAssignShiftOwner
      && meId != null
      && Number.isFinite(selectedOwner)
      && selectedOwner !== meId
        ? selectedOwner
        : undefined;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await shiftsAPI.open({
        ...(isMultiRegister
          ? {
              starting_cash: 0,
              opening_cash_source: 'zero',
            }
          : {
              vault_id: vaultId,
              starting_cash: effectiveAmount,
              opening_cash_source: openingCashSource,
              ...(openingCashSource === 'internal_transfer' && sourceAccountId
                ? {
                    opening_source_financial_account_id: sourceAccountId,
                    ...(openingReference.trim() ? { opening_reference: openingReference.trim() } : {}),
                  }
                : {}),
            }),
        ...(forUserId != null ? { for_user_id: forUserId } : {}),
        ...(showManualPrintStart && printSequenceStart.trim() !== ''
          ? { print_sequence_start: Number(printSequenceStart) }
          : {}),
      }, branchId);
      if (!isRequired) {
        toast.success('تم فتح الوردية بنجاح');
      }
      onSuccess();
      if (!isRequired) onClose();
    } catch (err) {
      setErrorMsg(normalizeApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const sheetTitle = isRequired ? 'لا توجد وردية مفتوحة' : 'فتح وردية';
  const sheetDescription = isMultiRegister
    ? 'هذا الفرع يعمل بنمط الأدراج المتعددة. تُفتح وردية الفرع الإدارية بدون خزنة مشتركة، ثم تُسجَّل العهدة النقدية عند فتح جلسة كل صندوق كاشير على حدة.'
    : isRequired
      ? 'يجب فتح وردية قبل البيع. حدد الخزنة ومصدر نقدية الافتتاح.'
      : 'حدد الخزنة ومصدر نقدية الافتتاح لبدء وردية جديدة.';
  const submitDisabled = isMultiRegister
    ? !branchId
    : !branchId || !vaultId || loadingVaults || vaults.length === 0;

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title={sheetTitle}
      size="form"
      dismissable={!isRequired}
      footer={isRequired ? (
        <View style={{ ...flexRow, gap: spacing.sm }}>
          <AppButton
            title="خروج من POS"
            variant="ghost"
            onPress={onExitPos}
            disabled={submitting || !onExitPos}
            style={{ flex: 1 }}
          />
          <AppButton
            title="فتح الوردية"
            loading={submitting}
            disabled={submitDisabled}
            onPress={() => void handleOpen()}
            style={{ flex: 2 }}
          />
        </View>
      ) : (
        <View style={{ ...flexRow, gap: spacing.sm }}>
          <AppButton title="إلغاء" variant="secondary" onPress={onClose} disabled={submitting} style={{ flex: 1 }} />
          <AppButton
            title="فتح الوردية"
            loading={submitting}
            disabled={submitDisabled}
            onPress={() => void handleOpen()}
            style={{ flex: 2 }}
          />
        </View>
      )}
    >
      <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
        <AppText style={textStart}>{sheetDescription}</AppText>

        {!branchId ? (
          <AppText style={{ ...textStart, color: c.warning }}>اختر فرعاً لعرض الخزائن المتاحة.</AppText>
        ) : null}

        {canAssignShiftOwner && !isMultiRegister && assignableUsers.length > 0 ? (
          <AppSelect
            label="كاشير الوردية"
            value={shiftOwnerId}
            options={assignableUsers.map((u) => ({ label: u.name, value: String(u.id) }))}
            onChange={setShiftOwnerId}
          />
        ) : null}

        {!isMultiRegister ? (
          <>
            {loadingVaults ? (
              <AppText style={textStart}>جاري تحميل الخزائن…</AppText>
            ) : vaults.length === 0 ? (
              <AppText style={{ ...textStart, color: c.danger }}>لا توجد خزائن نقدية نشطة لهذا الفرع.</AppText>
            ) : (
              <AppSelect
                label="الخزنة"
                value={vaultId}
                options={vaults.map((v) => ({ label: String(v.name ?? ''), value: String(v.id) }))}
                onChange={(val) => {
                  setVaultId(val);
                  const found = vaults.find((v) => String(v.id) === String(val ?? ''));
                  if (openingCashSource === 'retained_in_drawer' && found?.balance != null) {
                    setStartingCash(String(Number(Math.max(0, Number(found.balance) || 0).toFixed(2))));
                  }
                }}
              />
            )}

            <AppSelect
              label="مصدر نقدية الافتتاح"
              value={openingCashSource}
              options={[
                { label: `الرصيد المحتفظ به في الدرج (${money(retainedBalance)})`, value: 'retained_in_drawer' },
                { label: 'تحويل داخلي من حساب مالي', value: 'internal_transfer' },
                { label: 'افتتاح بدون نقدية (0.00)', value: 'zero' },
                { label: 'إدخال نقد افتتاحي مباشر', value: 'manual' },
              ]}
              onChange={(val) => {
                const next = (val as typeof openingCashSource) || 'retained_in_drawer';
                setOpeningCashSource(next);
                if (next === 'zero') setStartingCash('0');
                else if (next === 'retained_in_drawer') setStartingCash(String(Number(retainedBalance.toFixed(2))));
              }}
            />

            {openingCashSource === 'internal_transfer' ? (
              <>
                <AppSelect
                  label="الحساب المالي المحوَّل منه *"
                  value={sourceAccountId}
                  options={transferSources
                    .filter((fa) => String(fa.legacy_vault_id ?? '') !== String(vaultId ?? ''))
                    .map((fa) => ({
                      label: `${fa.name}${fa.balance != null ? ` (${money(fa.balance)})` : ''}`,
                      value: String(fa.id),
                    }))}
                  onChange={setSourceAccountId}
                />
                <AppInput
                  label="مرجع التحويل (اختياري)"
                  value={openingReference}
                  onChangeText={setOpeningReference}
                />
              </>
            ) : null}

            {openingCashSource !== 'zero' ? (
              <AppInput
                label="نقدية الافتتاح"
                keyboardType="decimal-pad"
                value={startingCash}
                onChangeText={setStartingCash}
                editable={openingCashSource !== 'retained_in_drawer'}
                placeholder="0.00"
              />
            ) : null}
          </>
        ) : null}

        {showWrapPrintHint ? (
          <AppText style={textStart}>تذاكر المطبخ من 1 إلى {printSeqMax} ثم تعود إلى 1.</AppText>
        ) : null}
        {showManualPrintStart ? (
          <AppInput
            label="أول رقم لتذكرة المطبخ"
            keyboardType="number-pad"
            value={printSequenceStart}
            onChangeText={(t) => setPrintSequenceStart(t.replace(/\D/g, ''))}
          />
        ) : null}

        {errorMsg ? <AppText style={{ ...textStart, color: c.danger, fontWeight: '700' }}>{errorMsg}</AppText> : null}
      </View>
    </AppBottomSheet>
  );
}

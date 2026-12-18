import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppChip, AppInput, AppSelect, AppText } from '@/components/ui';
import { financialAccountsAPI } from '@/api/financialAccounts';
import { shiftsAPI } from '@/api/shifts';
import { vaultsAPI } from '@/api/vaults';
import { useAuthStore } from '@/store/authStore';
import { usePosStore } from '@/store/posStore';
import { parsePrintSequenceMode } from '@/utils/printSequencePolicy';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { hasPermission, hasRole } from '@/utils/permissions';
import {
  buildShiftOpenPayload,
  isCashSourceAccount,
  type OpeningCashSourceUi,
} from '@/utils/shiftOpenPayload';
import { flexRow, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { useToast } from '@/components/feedback';
import type { FinancialAccount } from '@/types/api';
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
  registerMode = 'legacy_shared_drawer',
}: Props) {
  const toast = useToast();
  const c = useColors();
  const isRequired = mode === 'required';
  const isMultiRegister = registerMode === 'multi_register';
  const user = useAuthStore((s) => s.user);
  const [vaults, setVaults] = useState<Record<string, unknown>[]>([]);
  const [vaultId, setVaultId] = useState<string | null>(null);
  const [sourceAccounts, setSourceAccounts] = useState<FinancialAccount[]>([]);
  const [sourceAccountId, setSourceAccountId] = useState<string | null>(null);
  const [openingCashSource, setOpeningCashSource] = useState<OpeningCashSourceUi>('retained_in_drawer');
  const [startingCash, setStartingCash] = useState('');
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
    setOpeningReference('');
    setOpeningCashSource('retained_in_drawer');
    setSourceAccountId(null);
    setPrintSequenceStart('1');
    setErrorMsg(null);
  }, [visible, user?.id]);

  useEffect(() => {
    if (!visible || !branchId) return;
    setLoadingVaults(true);
    const canListSourceAccounts = hasPermission(user, [
      'view_financial_accounts',
      'view_account_balances',
      'manage_financial_accounts',
      'manage_treasuries',
      'access_admin_routes',
    ]);
    Promise.all([
      vaultsAPI.list({ active_only: true }),
      canListSourceAccounts
        ? financialAccountsAPI.list({ branch_id: branchId }).catch(() => ({ data: [] as FinancialAccount[] }))
        : Promise.resolve({ data: [] as FinancialAccount[] }),
    ])
      .then(([vaultRes, faRes]) => {
        const list = extractArray<Record<string, unknown>>(vaultRes).filter((v) => {
          const b = v.branch as { id?: string } | undefined;
          return !b?.id || String(b.id) === String(branchId);
        });
        setVaults(list);
        setVaultId((prev) => (prev && list.some((v) => String(v.id) === prev) ? prev : list[0]?.id ? String(list[0].id) : null));

        const accounts = extractArray<FinancialAccount>(faRes).filter(isCashSourceAccount);
        setSourceAccounts(accounts);
        setSourceAccountId((prev) => (prev && accounts.some((a) => a.id === prev) ? prev : null));
      })
      .catch(() => {
        setVaults([]);
        setSourceAccounts([]);
      })
      .finally(() => setLoadingVaults(false));
  }, [visible, branchId]);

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

  const handleOpen = async () => {
    if (!branchId) {
      setErrorMsg('اختر فرعاً أولاً');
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

    const built = buildShiftOpenPayload({
      isMultiRegister,
      vaultId,
      startingCash,
      openingCashSource,
      sourceAccountId,
      openingReference,
      forUserId,
      printSequenceStart,
      includePrintSequenceStart: showManualPrintStart,
    });
    if (!built.ok) {
      const messages: Record<typeof built.error, string> = {
        invalid_starting_cash: 'أدخل مبلغ افتتاح صحيح',
        missing_source_account: 'اختر الحساب المصدر للتحويل',
        transfer_requires_positive_cash: 'مبلغ التحويل يجب أن يكون أكبر من صفر',
        missing_vault: 'اختر الخزنة',
      };
      setErrorMsg(messages[built.error]);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await shiftsAPI.open(built.payload);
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
  const sheetDescription = isRequired
    ? 'يجب فتح وردية قبل البيع. حدد مصدر العهدة ونقدية الافتتاح.'
    : 'حدد مصدر العهدة ونقدية الافتتاح لبدء وردية جديدة.';

  const openDisabled =
    !branchId ||
    loadingVaults ||
    (!isMultiRegister && (!vaultId || vaults.length === 0)) ||
    (!isMultiRegister && openingCashSource === 'internal_transfer' && !sourceAccountId) ||
    (!isMultiRegister && canAssignShiftOwner && !shiftOwnerId);

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title={sheetTitle}
      dismissable={!isRequired}
    >
      <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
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

        {isMultiRegister ? (
          <View style={{ gap: spacing.xs }}>
            <AppText style={{ ...textStart, fontWeight: '700' }}>رصيد افتتاح السجل</AppText>
            <AppText style={{ ...textStart, fontSize: 22, fontWeight: '800' }}>0</AppText>
            <AppText style={{ ...textStart, opacity: 0.75 }}>
              في وضع السجلات المتعددة تُفتح الوردية بدون عهدة نقدية مشتركة.
            </AppText>
          </View>
        ) : (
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
                onChange={setVaultId}
              />
            )}

            <View style={{ gap: spacing.xs }}>
              <AppText style={{ ...textStart, fontWeight: '700' }}>مصدر العهدة</AppText>
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
                <AppChip
                  label="نقد موجود في الدرج"
                  active={openingCashSource === 'retained_in_drawer'}
                  onPress={() => setOpeningCashSource('retained_in_drawer')}
                />
                <AppChip
                  label="تحويل من حساب"
                  active={openingCashSource === 'internal_transfer'}
                  onPress={() => setOpeningCashSource('internal_transfer')}
                />
                <AppChip
                  label="بدون عهدة"
                  active={openingCashSource === 'zero'}
                  onPress={() => {
                    setOpeningCashSource('zero');
                    setStartingCash('0');
                  }}
                />
              </View>
            </View>

            {openingCashSource === 'internal_transfer' ? (
              sourceAccounts.length === 0 ? (
                <AppText style={{ ...textStart, color: c.warning }}>لا توجد حسابات نقدية للتحويل.</AppText>
              ) : (
                <AppSelect
                  label="الحساب المصدر"
                  value={sourceAccountId}
                  options={sourceAccounts.map((a) => ({
                    label: [a.provider_name, a.name, a.masked_identifier].filter(Boolean).join(' - ') || a.id,
                    value: a.id,
                  }))}
                  onChange={setSourceAccountId}
                />
              )
            ) : null}

            {openingCashSource !== 'zero' ? (
              <AppInput
                label="عهدة بداية الوردية"
                keyboardType="decimal-pad"
                value={startingCash}
                onChangeText={setStartingCash}
                placeholder="0.00"
              />
            ) : null}

            <AppInput
              label="مرجع / ملاحظة"
              value={openingReference}
              onChangeText={setOpeningReference}
              placeholder="اختياري"
            />
          </>
        )}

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

        {isRequired ? (
          <View style={{ ...flexRow, gap: spacing.sm, marginTop: spacing.xs }}>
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
              disabled={openDisabled}
              onPress={() => void handleOpen()}
              style={{ flex: 1 }}
            />
          </View>
        ) : (
          <AppButton
            title="فتح الوردية"
            loading={submitting}
            disabled={openDisabled}
            onPress={() => void handleOpen()}
          />
        )}
      </View>
    </AppBottomSheet>
  );
}

import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { PosSheetHeader, usePosSheetStyles } from '@/components/pos/posSheetUi';
import { posRegistersAPI, type MobilePosRegister } from '@/api/posRegisters';
import { shiftsAPI } from '@/api/shifts';
import { useAuthStore } from '@/store/authStore';
import { usePosStore } from '@/store/posStore';
import { hasPermission } from '@/utils/permissions';
import { useColors } from '@/hooks/useColors';
import { money } from '@/utils/format';
import { extractArray } from '@/utils/data';
import { parsePrintSequenceMode } from '@/utils/printSequencePolicy';
import type { ShiftFilterUser } from '@/types/shifts';
import {
  getOrCreateMobilePosDeviceId,
  resolveSessionDrawerFinancialAccountId,
  setActiveRegisterSessionId,
  setCachedSessionDrawerFa,
  setSelectedPosRegisterId,
} from '@/services/storage/registerSessionContext';
import { normalizeApiError } from '@/utils/errors';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

type Props = {
  visible: boolean;
  branchId?: string | null;
  onReady: () => void;
  onExit?: () => void;
};

async function persistSessionDrawerCache(
  branchId: string,
  register: MobilePosRegister,
  session: {
    uuid?: string;
    id?: string;
    drawer?: { financial_account_id?: string | null } | null;
    cash_drawer_financial_account_id?: string | null;
  },
): Promise<void> {
  const sessionId = session.uuid || session.id;
  if (!sessionId) return;
  const drawerFaId = resolveSessionDrawerFinancialAccountId({
    drawerFinancialAccountId: session.drawer?.financial_account_id ?? register.drawer?.financial_account_id,
    cashDrawerFinancialAccountId: session.cash_drawer_financial_account_id,
  });
  if (!drawerFaId) return;
  await setCachedSessionDrawerFa({
    branchId,
    registerId: register.uuid,
    sessionId: String(sessionId),
    drawerFaId,
  });
}

function isOwnOpenSession(register: MobilePosRegister | undefined | null, userId?: number | string | null): boolean {
  const session = register?.current_session;
  if (!session?.uuid) return false;
  if (!session.cashier?.id || !userId) return true;
  return Number(session.cashier.id) === Number(userId);
}

export function RegisterSessionGateSheet({ visible, branchId, onReady, onExit }: Props) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const c = useColors();
  const s = usePosSheetStyles();
  const user = useAuthStore((st) => st.user);
  const canForceClose = hasPermission(user, [
    'force_close_register_session',
    'access_admin_routes',
  ]);
  const canOpenForOthers = hasPermission(user, [
    'open_register_session_for_others',
    'access_admin_routes',
  ]);
  const [registers, setRegisters] = useState<MobilePosRegister[]>([]);
  const [registerId, setRegisterId] = useState<string | null>(null);
  const [pairingWarning, setPairingWarning] = useState<string | null>(null);
  const [assignableUsers, setAssignableUsers] = useState<ShiftFilterUser[]>([]);
  const [cashierUserId, setCashierUserId] = useState<string>('');
  const [openingCash, setOpeningCash] = useState('');
  const [printSequenceStart, setPrintSequenceStart] = useState('1');
  const [forceCountedCash, setForceCountedCash] = useState('');
  const [forceReason, setForceReason] = useState('');
  const [forceBusy, setForceBusy] = useState(false);
  const catalogSettings = usePosStore((s) => s.catalogSettings);
  const printSeqMode = parsePrintSequenceMode(catalogSettings?.print_sequence_mode);
  const printSeqMax = catalogSettings?.print_sequence_max != null ? String(catalogSettings.print_sequence_max) : '';
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    (async () => {
      try {
        const rows = (await posRegistersAPI.list()).filter((r) => r.is_active);
        if (cancelled) return;
        setRegisters(rows);
        const deviceId = await getOrCreateMobilePosDeviceId();
        const pairing = await posRegistersAPI.validatePairing({ device_uuid: deviceId });
        if (cancelled) return;
        if (pairing.valid && pairing.register?.uuid) {
          setPairingWarning(null);
          setRegisterId(pairing.register.uuid);
          if (!pairing.register.current_session) {
            setOpeningCash('');
          }
          if (isOwnOpenSession(pairing.register, user?.id) && pairing.register.current_session?.uuid) {
            await setSelectedPosRegisterId(pairing.register.uuid);
            await setActiveRegisterSessionId(pairing.register.current_session.uuid);
            if (branchId) {
              await persistSessionDrawerCache(branchId, pairing.register, pairing.register.current_session);
            }
            onReady();
          }
        } else {
          const ownOpen = rows.find((r) => isOwnOpenSession(r, user?.id));
          if (pairing.reason === 'mismatch') {
            await setSelectedPosRegisterId(null);
            await setActiveRegisterSessionId(null);
            setPairingWarning('اقتران الجهاز السابق لم يعد مطابقاً. اختر صندوق الكاشير يدوياً للمتابعة.');
            setRegisterId(ownOpen?.uuid ?? null);
          } else {
            setPairingWarning(null);
            const unoccupied = rows.find((r) => !r.current_session);
            setRegisterId((prev) => (prev && rows.some((r) => r.uuid === prev) ? prev : (ownOpen?.uuid ?? (rows.length === 1 ? unoccupied?.uuid ?? rows[0]?.uuid : null) ?? null)));
          }
        }
      } catch (e) {
        if (!cancelled) setError(normalizeApiError(e).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, onReady, branchId, user?.id]);

  useEffect(() => {
    if (!visible) return;
    setCashierUserId(user?.id != null ? String(user.id) : '');
    if (!canOpenForOthers || !branchId) {
      setAssignableUsers([]);
      return;
    }
    let alive = true;
    shiftsAPI
      .filterUsers({ branch_id: branchId })
      .then((res) => {
        if (!alive) return;
        const list = extractArray<ShiftFilterUser>(res);
        if (user?.id && !list.some((u) => Number(u.id) === Number(user.id))) {
          list.unshift({ id: user.id, name: user.name || 'أنا' });
        }
        setAssignableUsers(list);
      })
      .catch(() => {
        if (alive) setAssignableUsers([]);
      });
    return () => {
      alive = false;
    };
  }, [branchId, canOpenForOthers, user?.id, user?.name, visible]);

  const selected = registers.find((r) => r.uuid === registerId);
  const selectedIsOwnOpen = isOwnOpenSession(selected, user?.id);
  const selectedOccupiedByOther = Boolean(selected?.current_session?.uuid && !selectedIsOwnOpen);

  useEffect(() => {
    if (selectedOccupiedByOther && selected?.current_session) {
      setForceCountedCash('');
    }
  }, [selected?.current_session, selectedOccupiedByOther]);

  useEffect(() => {
    if (!registerId || selected?.current_session) return;
    setOpeningCash('');
  }, [registerId, selected?.uuid, selected?.current_session]);

  const handleForceCloseOccupied = async () => {
    if (!selected?.current_session?.uuid) return;
    const trimmedReason = forceReason.trim();
    if (trimmedReason.length < 3) {
      setError('أدخل سبب الإغلاق القسري (3 أحرف على الأقل).');
      return;
    }
    const rawForceCounted = forceCountedCash.trim().replace(',', '.');
    if (rawForceCounted === '') {
      setError('أدخل النقد المعدود الفعلي (أدخل 0 إذا كان الدرج فارغاً).');
      return;
    }
    const countedNum = Number(rawForceCounted);
    if (!Number.isFinite(countedNum) || countedNum < 0) {
      setError('أدخل النقد المعدود بشكل صحيح.');
      return;
    }
    setForceBusy(true);
    setError(null);
    try {
      await posRegistersAPI.forceCloseSession(
        selected.current_session.uuid,
        {
          closing_counted_cash: String(countedNum),
          reason: trimmedReason,
        },
        branchId ?? undefined,
      );
      await setActiveRegisterSessionId(null);
      setForceReason('');
      const refreshed = (await posRegistersAPI.list(branchId ?? undefined)).filter((r) => r.is_active);
      setRegisters(refreshed);
    } catch (e) {
      setError(normalizeApiError(e).message);
    } finally {
      setForceBusy(false);
    }
  };

  const submit = async () => {
    if (!registerId) {
      setError(t('pos.registerGate.selectRequired'));
      return;
    }
    if (selectedOccupiedByOther) {
      setError(
        `هذا الصندوق مشغول بجلسة مفتوحة باسم «${selected?.current_session?.cashier?.name ?? 'كاشير آخر'}». اختر صندوقاً آخر أو أغلق الجلسة قسرياً بصلاحية المدير.`,
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const deviceId = await getOrCreateMobilePosDeviceId();
      await posRegistersAPI.pair(registerId, { device_uuid: deviceId, device_label: 'mobile' }).catch(() => undefined);
      const liveCurrent = await posRegistersAPI.currentRegisterSession(registerId, branchId ?? undefined).catch(() => null);
      if (liveCurrent?.uuid && liveCurrent.status === 'open') {
        const liveIsOwn =
          !liveCurrent.cashier?.id || !user?.id || Number(liveCurrent.cashier.id) === Number(user.id);
        if (!liveIsOwn) {
          const refreshed = (await posRegistersAPI.list(branchId ?? undefined)).filter((r) => r.is_active);
          setRegisters(refreshed);
          setError(`تم فتح جلسة على هذا الصندوق للتو بواسطة «${liveCurrent.cashier?.name ?? 'كاشير آخر'}».`);
          return;
        }
        await setSelectedPosRegisterId(registerId);
        await setActiveRegisterSessionId(liveCurrent.uuid);
        if (branchId && selected) {
          await persistSessionDrawerCache(branchId, selected, liveCurrent);
        }
        onReady();
        return;
      }
      const targetCashierNum = Number(cashierUserId);
      const forOtherCashier =
        canOpenForOthers &&
        Number.isFinite(targetCashierNum) &&
        targetCashierNum > 0 &&
        user?.id != null &&
        targetCashierNum !== Number(user.id)
          ? targetCashierNum
          : undefined;
      const residualDrawerBalance = Number(selected?.drawer?.current_balance ?? 0);
      const parsedOpening = Number((openingCash || '0').replace(',', '.'));
      const session = await posRegistersAPI.openSession(registerId, {
        opening_cash: openingCash || '0',
        ...(forOtherCashier != null ? { cashier_user_id: forOtherCashier } : {}),
        ...(residualDrawerBalance > 0.005 && parsedOpening === 0 ? { confirm_previous_cash_removed: true } : {}),
        ...(printSeqMode === 'manual_start' && printSequenceStart.trim() !== ''
          ? { print_sequence_start: Number(printSequenceStart) }
          : {}),
      }, branchId ?? undefined);
      const sessionId = session.uuid || session.id;
      if (!sessionId) throw new Error(t('pos.registerGate.openMissingId'));
      await setSelectedPosRegisterId(registerId);
      await setActiveRegisterSessionId(sessionId);
      if (branchId && selected) {
        await persistSessionDrawerCache(branchId, selected, session);
      }
      onReady();
    } catch (e) {
      setError(normalizeApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={() => onExit?.()}
      dismissable={Boolean(onExit)}
      size="form"
      footer={
        <View style={{ ...flexRow, gap: spacing.sm }}>
          {onExit ? (
            <View style={{ flex: 1 }}>
              <AppButton
                title={
                  lang === 'fr'
                    ? 'Retour'
                    : lang === 'en'
                      ? 'Back to home'
                      : 'رجوع للرئيسية'
                }
                variant="secondary"
                disabled={busy || forceBusy}
                onPress={onExit}
                fullWidth
              />
            </View>
          ) : null}
          <View style={{ flex: 1.8 }}>
            <AppButton
              title={selectedIsOwnOpen ? t('pos.registerGate.resumeSession') : t('pos.registerGate.openSession')}
              leftIcon="point-of-sale"
              loading={busy}
              disabled={selectedOccupiedByOther || busy || forceBusy}
              onPress={() => void submit()}
              fullWidth
            />
          </View>
        </View>
      }
    >
      <PosSheetHeader title={t('pos.registerGate.title')} subtitle={t('pos.registerGate.pairingNote')} />
      <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
        {pairingWarning ? <AppBanner tone="warning" message={pairingWarning} /> : null}
        <AppSelect
          label={t('pos.registerGate.register')}
          value={registerId}
          onChange={(v) => {
            setRegisterId(v);
            const next = registers.find((r) => r.uuid === v);
            if (!next?.current_session) setOpeningCash('');
          }}
          options={registers.map((r) => ({
            value: r.uuid,
            label: `${r.code} — ${r.name}${
              r.current_session
                ? isOwnOpenSession(r, user?.id)
                  ? ` (${t('pos.registerGate.yourOpenSession')})`
                  : ` (مشغول: ${r.current_session.cashier?.name ?? 'كاشير آخر'})`
                : ' (متاح)'
            }`,
          }))}
        />
        {selectedOccupiedByOther ? (
          <View style={{ gap: spacing.sm }}>
            <AppBanner
              tone="warning"
              message={`هذا الصندوق مفتوح حالياً باسم «${selected?.current_session?.cashier?.name ?? 'كاشير آخر'}». لا يمكن البيع على جلسة موظف آخر.`}
            />
            {canForceClose ? (
              <View style={{ gap: spacing.sm }}>
                <AppInput
                  label="النقد المعدود للإغلاق القسري"
                  value={forceCountedCash}
                  onChangeText={setForceCountedCash}
                  keyboardType="decimal-pad"
                />
                <AppInput
                  label="سبب الإغلاق القسري *"
                  value={forceReason}
                  onChangeText={setForceReason}
                  placeholder="مثال: استلام الصندوق بواسطة المدير"
                />
                <AppButton
                  title="إغلاق قسري لجلسة الكاشير الحالي وتحرير الصندوق"
                  variant="danger"
                  loading={forceBusy}
                  onPress={() => void handleForceCloseOccupied()}
                />
              </View>
            ) : null}
          </View>
        ) : null}
        {!selected?.current_session ? (
          <>
            {Number(selected?.drawer?.current_balance ?? 0) > 0.005 ? (
              <AppBanner
                tone="info"
                message={`الرصيد الدفتري الحالي لدرج هذا الصندوق: ${money(selected?.drawer?.current_balance ?? 0)}. أدخل النقد الفعلي المسلّم للكاشير عند فتح الجلسة.`}
              />
            ) : null}
            {canOpenForOthers && assignableUsers.length > 0 ? (
              <AppSelect
                label="الكاشير المسؤول عن الجلسة"
                value={cashierUserId}
                options={assignableUsers.map((u) => ({ label: u.name, value: String(u.id) }))}
                onChange={setCashierUserId}
              />
            ) : null}
            <AppInput
              label={t('pos.registerGate.openingCash')}
              value={openingCash}
              onChangeText={setOpeningCash}
              keyboardType="decimal-pad"
              placeholder={t('pos.registerGate.openingCashHint')}
            />
            {printSeqMode === 'wrap_from_one' && printSeqMax ? (
              <Text style={s.sheetSubtitle}>تذاكر المطبخ: 1–{printSeqMax}</Text>
            ) : null}
            {printSeqMode === 'manual_start' ? (
              <AppInput
                label="أول رقم لتذكرة المطبخ"
                value={printSequenceStart}
                onChangeText={(v) => setPrintSequenceStart(v.replace(/\D/g, ''))}
                keyboardType="number-pad"
              />
            ) : null}
            {registers
              .filter((r) => r.current_session?.print_sequence_start != null)
              .map((r) => (
                <Text key={r.uuid} style={s.sheetSubtitle}>
                  {r.name} بدأ من {r.current_session?.print_sequence_start}، آخر طلب {r.current_session?.print_sequence_last ?? r.current_session?.print_sequence_start}
                </Text>
              ))}
            <Text style={s.sheetSubtitle}>{t('pos.registerGate.openingCashIndependent')}</Text>
          </>
        ) : null}
        {error ? <AppBanner tone="danger" message={error} /> : null}
      </View>
    </AppBottomSheet>
  );
}

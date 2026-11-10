import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { PosSheetHeader, usePosSheetStyles } from '@/components/pos/posSheetUi';
import { posRegistersAPI, type MobilePosRegister } from '@/api/posRegisters';
import { settingsAPI } from '@/api/settings';
import { useAuthStore } from '@/store/authStore';
import { usePosStore } from '@/store/posStore';
import { parsePrintSequenceMode } from '@/utils/printSequencePolicy';
import {
  getOrCreateMobilePosDeviceId,
  resolveSessionDrawerFinancialAccountId,
  setActiveRegisterSessionId,
  setCachedSessionDrawerFa,
  setSelectedPosRegisterId,
} from '@/services/storage/registerSessionContext';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { hasPermission } from '@/utils/permissions';
import { isRegisterOccupiedByAnotherCashier } from '@/utils/registerSessionIdentity';
import { seedLocalKitchenPrintSequence } from '@/services/pos/printSequenceScope';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/constants/spacing';

type CashierOption = {
  id: number;
  name?: string | null;
  role?: string | null;
  roles?: string[];
  active?: boolean;
};

type Props = {
  visible: boolean;
  branchId?: string | null;
  onReady: () => void;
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

export function RegisterSessionGateSheet({ visible, branchId, onReady }: Props) {
  const { t } = useTranslation();
  const s = usePosSheetStyles();
  const c = useColors();
  const user = useAuthStore((state) => state.user);
  const [registers, setRegisters] = useState<MobilePosRegister[]>([]);
  const [registerId, setRegisterId] = useState<string | null>(null);
  const [openingCash, setOpeningCash] = useState('');
  const [printSequenceStart, setPrintSequenceStart] = useState('1');
  const [cashiers, setCashiers] = useState<CashierOption[]>([]);
  const [cashierUserId, setCashierUserId] = useState<string>('');
  const catalogSettings = usePosStore((s) => s.catalogSettings);
  const printSeqMode = parsePrintSequenceMode(catalogSettings?.print_sequence_mode);
  const printSeqMax = catalogSettings?.print_sequence_max != null ? String(catalogSettings.print_sequence_max) : '';
  const [error, setError] = useState<string | null>(null);
  const [pairWarning, setPairWarning] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canAssignCashier = useMemo(() => {
    if (!cashiers.length) return false;
    return (
      hasPermission(user, 'open_register_session_for_others') ||
      hasPermission(user, 'configure_pos_registers') ||
      hasPermission(user, 'access_admin_routes') ||
      Boolean(user?.is_super_admin)
    );
  }, [cashiers.length, user]);

  const availableCashiers = useMemo(
    () =>
      cashiers.filter(
        (cashier) =>
          cashier.active !== false &&
          (cashier.role === 'cashier' || (Array.isArray(cashier.roles) && cashier.roles.includes('cashier'))),
      ),
    [cashiers],
  );

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    (async () => {
      try {
        const rows = (await posRegistersAPI.list()).filter((r) => r.is_active);
        if (cancelled) return;
        setRegisters(rows);
        try {
          const usersRes = await settingsAPI.getUsers({ per_page: 100 });
          if (!cancelled) {
            setCashiers(extractArray<CashierOption>(usersRes));
          }
        } catch {
          if (!cancelled) setCashiers([]);
        }
        const deviceId = await getOrCreateMobilePosDeviceId();
        const pairing = await posRegistersAPI.validatePairing({ device_uuid: deviceId });
        if (cancelled) return;
        if (pairing.valid && pairing.register?.uuid) {
          setRegisterId(pairing.register.uuid);
          if (!pairing.register.current_session) {
            setOpeningCash('');
          }
          if (
            pairing.register.current_session?.uuid &&
            !isRegisterOccupiedByAnotherCashier(pairing.register.current_session, user?.id)
          ) {
            await setSelectedPosRegisterId(pairing.register.uuid);
            await setActiveRegisterSessionId(pairing.register.current_session.uuid);
            if (branchId) {
              await persistSessionDrawerCache(branchId, pairing.register, pairing.register.current_session);
              await seedLocalKitchenPrintSequence({
                branchId,
                registerId: pairing.register.uuid,
                mode: printSeqMode,
                start: pairing.register.current_session.print_sequence_start,
                last: pairing.register.current_session.print_sequence_last,
              });
            }
            onReady();
          }
        }
      } catch (e) {
        if (!cancelled) setError(normalizeApiError(e).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, onReady, branchId, user?.id, printSeqMode]);

  const selected = registers.find((r) => r.uuid === registerId);
  const occupiedByAnother = isRegisterOccupiedByAnotherCashier(selected?.current_session, user?.id);

  useEffect(() => {
    if (!registerId || selected?.current_session) return;
    setOpeningCash('');
  }, [registerId, selected?.uuid, selected?.current_session]);

  const submit = async () => {
    if (!registerId) {
      setError(t('pos.registerGate.selectRequired'));
      return;
    }
    if (occupiedByAnother) {
      const owner = selected?.current_session?.cashier?.name || selected?.current_session?.cashier?.id;
      setError(
        t('pos.registerGate.occupiedByAnother', {
          cashier: owner != null ? String(owner) : 'كاشير آخر',
        }) || `هذا السجل مفتوح بواسطة كاشير آخر${owner != null ? ` (${owner})` : ''}.`,
      );
      return;
    }
    setBusy(true);
    setError(null);
    setPairWarning(null);
    try {
      const deviceId = await getOrCreateMobilePosDeviceId();
      try {
        await posRegistersAPI.pair(registerId, { device_uuid: deviceId, device_label: 'mobile' });
      } catch (pairErr) {
        // Pairing soft-fails on some tenants; still surface so operators know identity may be unstamped.
        setPairWarning(
          `تعذر اقتران الجهاز بهذا السجل — ستُتابع الجلسة لكن هوية الجهاز قد تكون غير مؤكدة. ${normalizeApiError(pairErr).message}`,
        );
      }
      if (selected?.current_session?.uuid) {
        await setSelectedPosRegisterId(registerId);
        await setActiveRegisterSessionId(selected.current_session.uuid);
        if (branchId) {
          await persistSessionDrawerCache(branchId, selected, selected.current_session);
          await seedLocalKitchenPrintSequence({
            branchId,
            registerId,
            mode: printSeqMode,
            start: selected.current_session.print_sequence_start,
            last: selected.current_session.print_sequence_last,
          });
        }
        onReady();
        return;
      }
      const session = await posRegistersAPI.openSession(registerId, {
        opening_cash: openingCash || '0',
        ...(printSeqMode === 'manual_start' && printSequenceStart.trim() !== ''
          ? { print_sequence_start: Number(printSequenceStart) }
          : {}),
        ...(canAssignCashier && cashierUserId ? { cashier_user_id: Number(cashierUserId) } : {}),
      });
      const sessionId = session.uuid || session.id;
      if (!sessionId) throw new Error(t('pos.registerGate.openMissingId'));
      await setSelectedPosRegisterId(registerId);
      const assignedToAnotherCashier =
        canAssignCashier && !!cashierUserId && Number(cashierUserId) !== Number(user?.id);
      if (assignedToAnotherCashier) {
        // Match web: opening for another cashier does not adopt the session on this device.
        await setActiveRegisterSessionId(null);
        setError(null);
        setPairWarning(t('pos.registerGate.sessionAssigned') || 'تم فتح الجلسة للكاشير المحدد.');
        const rows = (await posRegistersAPI.list()).filter((r) => r.is_active);
        setRegisters(rows);
        return;
      }
      await setActiveRegisterSessionId(sessionId);
      if (branchId && selected) {
        await persistSessionDrawerCache(branchId, selected, session);
        await seedLocalKitchenPrintSequence({
          branchId,
          registerId,
          mode: printSeqMode,
          start: session.print_sequence_start,
          last: session.print_sequence_last,
        });
      }
      onReady();
    } catch (e) {
      setError(normalizeApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppBottomSheet visible={visible} onClose={() => undefined} dismissable={false}>
      <PosSheetHeader title={t('pos.registerGate.title')} />
      <View style={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
        <Text style={s.sheetSubtitle}>{t('pos.registerGate.pairingNote')}</Text>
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
            label: `${r.code} — ${r.name}${r.current_session ? ` (${t('pos.registerGate.yourOpenSession')})` : ''}`,
          }))}
        />
        {!selected?.current_session ? (
          <>
            <AppInput
              label={t('pos.registerGate.openingCash')}
              value={openingCash}
              onChangeText={setOpeningCash}
              keyboardType="decimal-pad"
              placeholder={t('pos.registerGate.openingCashHint')}
            />
            {canAssignCashier && availableCashiers.length > 0 ? (
              <AppSelect
                label={t('pos.registerGate.cashier') || 'الكاشير'}
                value={cashierUserId || null}
                onChange={(v) => setCashierUserId(v ? String(v) : '')}
                options={[
                  { value: '', label: t('pos.registerGate.cashierSelf') || 'أنا (هذا الجهاز)' },
                  ...availableCashiers.map((cashier) => ({
                    value: String(cashier.id),
                    label: String(cashier.name || `كاشير #${cashier.id}`),
                  })),
                ]}
              />
            ) : null}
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
        {occupiedByAnother ? (
          <Text style={{ color: c.danger }}>
            {t('pos.registerGate.occupiedByAnother', {
              cashier: String(
                selected?.current_session?.cashier?.name ||
                  selected?.current_session?.cashier?.id ||
                  'كاشير آخر',
              ),
            }) || 'هذا السجل مفتوح بواسطة كاشير آخر.'}
          </Text>
        ) : null}
        {pairWarning ? <Text style={{ color: c.warning }}>{pairWarning}</Text> : null}
        {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
        <AppButton
          title={selected?.current_session ? t('pos.registerGate.resumeSession') : t('pos.registerGate.openSession')}
          loading={busy}
          disabled={occupiedByAnother}
          onPress={() => void submit()}
        />
      </View>
    </AppBottomSheet>
  );
}

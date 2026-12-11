import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { PosSheetHeader, usePosSheetStyles } from '@/components/pos/posSheetUi';
import { posRegistersAPI, type MobilePosRegister } from '@/api/posRegisters';
import { useAuthStore } from '@/store/authStore';
import { usePosStore } from '@/store/posStore';
import { hasPermission } from '@/utils/permissions';
import { useColors } from '@/hooks/useColors';
import { parsePrintSequenceMode } from '@/utils/printSequencePolicy';
import {
  getOrCreateMobilePosDeviceId,
  resolveSessionDrawerFinancialAccountId,
  setActiveRegisterSessionId,
  setCachedSessionDrawerFa,
  setSelectedPosRegisterId,
} from '@/services/storage/registerSessionContext';
import { normalizeApiError } from '@/utils/errors';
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
    'manage_shifts',
    'access_admin_routes',
  ]);
  const [registers, setRegisters] = useState<MobilePosRegister[]>([]);
  const [registerId, setRegisterId] = useState<string | null>(null);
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
          const unoccupied = rows.find((r) => !r.current_session);
          setRegisterId((prev) => prev ?? ownOpen?.uuid ?? unoccupied?.uuid ?? rows[0]?.uuid ?? null);
        }
      } catch (e) {
        if (!cancelled) setError(normalizeApiError(e).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, onReady, branchId, user?.id]);

  const selected = registers.find((r) => r.uuid === registerId);
  const selectedIsOwnOpen = isOwnOpenSession(selected, user?.id);
  const selectedOccupiedByOther = Boolean(selected?.current_session?.uuid && !selectedIsOwnOpen);

  useEffect(() => {
    if (selectedOccupiedByOther && selected?.current_session) {
      setForceCountedCash(String(selected.current_session.expected_cash ?? '0'));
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
    const countedNum = Number((forceCountedCash || '0').replace(',', '.'));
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
      if (selectedIsOwnOpen && selected?.current_session?.uuid) {
        await setSelectedPosRegisterId(registerId);
        await setActiveRegisterSessionId(selected.current_session.uuid);
        if (branchId) {
          await persistSessionDrawerCache(branchId, selected, selected.current_session);
        }
        onReady();
        return;
      }
      const session = await posRegistersAPI.openSession(registerId, {
        opening_cash: openingCash || '0',
        ...(printSeqMode === 'manual_start' && printSequenceStart.trim() !== ''
          ? { print_sequence_start: Number(printSequenceStart) }
          : {}),
      });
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
    <AppBottomSheet visible={visible} onClose={() => onExit?.()} dismissable={Boolean(onExit)}>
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
        {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
        <AppButton
          title={selectedIsOwnOpen ? t('pos.registerGate.resumeSession') : t('pos.registerGate.openSession')}
          loading={busy}
          disabled={selectedOccupiedByOther || busy || forceBusy}
          onPress={() => void submit()}
        />
        {onExit ? (
          <AppButton
            title={
              lang === 'fr'
                ? 'Retour au tableau de bord'
                : lang === 'en'
                  ? 'Back to dashboard'
                  : 'رجوع إلى الرئيسية'
            }
            variant="outline"
            disabled={busy || forceBusy}
            onPress={onExit}
          />
        ) : null}
      </View>
    </AppBottomSheet>
  );
}

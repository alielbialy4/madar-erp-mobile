import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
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
import { fonts } from '@/constants/fonts';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { elevation } from '@/constants/elevation';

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
  onExitPos?: () => void;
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

export function RegisterSessionGateSheet({ visible, branchId, onExitPos, onReady }: Props) {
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
  const catalogSettings = usePosStore((state) => state.catalogSettings);
  const printSeqMode = parsePrintSequenceMode(catalogSettings?.print_sequence_mode);
  const printSeqMax = catalogSettings?.print_sequence_max != null ? String(catalogSettings.print_sequence_max) : '';
  const [error, setError] = useState<string | null>(null);
  const [pairWarning, setPairWarning] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canAssignOthers = useMemo(
    () =>
      hasPermission(user, 'open_register_session_for_others') ||
      hasPermission(user, 'configure_pos_registers') ||
      hasPermission(user, 'access_admin_routes') ||
      Boolean(user?.is_super_admin),
    [user],
  );
  const canAssignCashier = useMemo(() => Boolean(cashiers.length && canAssignOthers), [cashiers.length, canAssignOthers]);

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
        if (canAssignOthers) {
          try {
            const usersRes = await settingsAPI.getUsers({ per_page: 100 });
            if (!cancelled) {
              setCashiers(extractArray<CashierOption>(usersRes));
            }
          } catch {
            if (!cancelled) setCashiers([]);
          }
        } else {
          setCashiers([]);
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
  }, [visible, onReady, branchId, user?.id, printSeqMode, canAssignOthers]);

  const selected = registers.find((r) => r.uuid === registerId);
  const occupiedByAnother = isRegisterOccupiedByAnotherCashier(selected?.current_session, user?.id);

  useEffect(() => {
    if (!registerId || selected?.current_session) return;
    setOpeningCash('');
  }, [registerId, selected?.uuid, selected?.current_session]);

  const handleSelectRegister = (nextRegister: MobilePosRegister) => {
    setRegisterId(nextRegister.uuid);
    setError(null);
    if (!nextRegister.current_session) {
      setOpeningCash('');
    }
  };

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
    <AppBottomSheet
      visible={visible}
      onClose={() => undefined}
      dismissable={false}
      bottomPadding={Platform.OS === 'web' ? spacing.lg : undefined}
      headerContent={
        <View
          style={{
            ...flexRow,
            alignItems: 'center',
            gap: spacing.md,
            paddingBottom: spacing.md,
            marginBottom: spacing.xs,
            borderBottomWidth: 1,
            borderBottomColor: c.borderSubtle,
          }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.lg,
              backgroundColor: c.heroNavy,
              borderWidth: 1,
              borderColor: c.elevatedNavy,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialIcons name="point-of-sale" size={22} color={c.primaryForeground} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <PosSheetHeader
              title={t('pos.registerGate.title')}
              subtitle={t('pos.registerGate.pairingNote')}
            />
          </View>
          {onExitPos ? (
            <Pressable
              onPress={onExitPos}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('Close') || 'إغلاق'}
              style={({ pressed }) => ({
                width: 34,
                height: 34,
                borderRadius: radius.pill,
                backgroundColor: pressed ? c.borderSubtle : c.surfaceMuted,
                borderWidth: 1,
                borderColor: c.borderSubtle,
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                opacity: busy ? 0.5 : 1,
              })}
            >
              <MaterialIcons name="close" size={18} color={c.textMuted} />
            </Pressable>
          ) : null}
        </View>
      }
      footer={
        <View style={s.footerBar}>
          {occupiedByAnother && onExitPos ? (
            <View style={{ ...flexRow, gap: spacing.sm, alignItems: 'center' }}>
              <AppButton
                title={t('pos.registerGate.occupiedByBtn')}
                variant="secondary"
                disabled
                style={{ flex: 2 }}
              />
              <AppButton
                title={t('Back') || 'رجوع'}
                variant="outline"
                disabled={busy}
                onPress={onExitPos}
                style={{ flex: 1 }}
              />
            </View>
          ) : (
            <AppButton
              title={
                occupiedByAnother
                  ? t('pos.registerGate.occupiedByBtn')
                  : selected?.current_session
                    ? t('pos.registerGate.resumeSession')
                    : t('pos.registerGate.openSession')
              }
              variant={occupiedByAnother ? 'secondary' : 'primary'}
              loading={busy}
              disabled={occupiedByAnother}
              onPress={() => void submit()}
              fullWidth
            />
          )}
        </View>
      }
    >
      <View style={{ gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.xs }}>
        <View style={s.section}>
          <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 }}>
            <Text style={s.sectionLabel}>{t('pos.registerGate.register')}</Text>
            {registers.length > 0 ? (
              <View
                style={{
                  paddingHorizontal: spacing.sm,
                  paddingVertical: 2,
                  borderRadius: radius.pill,
                  backgroundColor: c.surfaceMuted,
                  borderWidth: 1,
                  borderColor: c.borderSubtle,
                }}
              >
                <Text style={{ fontSize: 11, fontFamily: fonts.bold, fontWeight: '700', color: c.textMuted }}>
                  {registers.length}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={{ gap: spacing.sm }}>
            {registers.map((r) => {
              const isSelected = r.uuid === registerId;
              const hasSession = Boolean(r.current_session);
              const isOccupied = isRegisterOccupiedByAnotherCashier(r.current_session, user?.id);
              const cashierLabel = String(r.current_session?.cashier?.name || r.current_session?.cashier?.id || '');
              const badgeText = hasSession
                ? isOccupied
                  ? t('pos.registerGate.occupiedByShort', { cashier: cashierLabel })
                  : t('pos.registerGate.yourOpenSession')
                : t('pos.registerGate.available');

              const badgeBg = hasSession
                ? isOccupied
                  ? c.softDanger
                  : c.softSuccess
                : c.softInfo;
              const badgeBorder = hasSession
                ? isOccupied
                  ? c.softDangerBorder
                  : c.softSuccessBorder
                : c.softInfoBorder;
              const badgeFg = hasSession
                ? isOccupied
                  ? c.danger
                  : c.success
                : c.heroNavy;

              const cardBorder = isSelected
                ? isOccupied
                  ? c.danger
                  : c.accent
                : c.border;
              const cardBg = isSelected
                ? isOccupied
                  ? c.softDanger
                  : c.primarySoftMuted
                : c.surface;

              const tileBg = isOccupied
                ? c.softDanger
                : isSelected
                  ? c.primarySoftStrong
                  : c.surfaceMuted;
              const tileBorder = isOccupied
                ? c.softDangerBorder
                : isSelected
                  ? c.primarySoftBorder
                  : c.borderSubtle;
              const tileFg = isOccupied
                ? c.danger
                : isSelected
                  ? c.accent
                  : c.heroNavy;

              return (
                <Pressable
                  key={r.uuid}
                  onPress={() => handleSelectRegister(r)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected, disabled: false }}
                  style={({ pressed }) => [
                    {
                      ...flexRow,
                      alignItems: 'center',
                      gap: spacing.md,
                      paddingVertical: spacing.sm + 4,
                      paddingHorizontal: spacing.md,
                      borderRadius: radius.xl,
                      borderWidth: isSelected ? 1.5 : 1,
                      borderColor: pressed && !isSelected ? c.borderStrong : cardBorder,
                      backgroundColor: pressed && !isSelected ? c.surfaceMuted : cardBg,
                    },
                    isSelected && !isOccupied ? elevation(c, 'sm') : null,
                  ]}
                >
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: radius.lg,
                      backgroundColor: tileBg,
                      borderWidth: 1,
                      borderColor: tileBorder,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <MaterialIcons
                      name={isOccupied ? 'lock-outline' : 'point-of-sale'}
                      size={20}
                      color={tileFg}
                    />
                  </View>

                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <Text
                      numberOfLines={1}
                      style={{
                        ...textStart,
                        fontFamily: fonts.bold,
                        fontWeight: '700',
                        fontSize: typography.body,
                        color: c.text,
                      }}
                    >
                      {r.code} — {r.name}
                    </Text>

                    <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
                      <View
                        style={{
                          ...flexRow,
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: radius.pill,
                          backgroundColor: badgeBg,
                          borderWidth: 1,
                          borderColor: badgeBorder,
                          maxWidth: '100%',
                        }}
                      >
                        <View
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: badgeFg,
                          }}
                        />
                        <Text
                          numberOfLines={1}
                          style={{
                            fontFamily: fonts.bold,
                            fontWeight: '700',
                            fontSize: 11,
                            color: badgeFg,
                          }}
                        >
                          {badgeText}
                        </Text>
                      </View>
                      {r.drawer?.name ? (
                        <Text
                          numberOfLines={1}
                          style={{
                            ...textStart,
                            fontFamily: fonts.medium,
                            fontSize: typography.metadata,
                            color: c.textMuted,
                          }}
                        >
                          · {r.drawer.name}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: radius.pill,
                      borderWidth: 1.5,
                      borderColor: isSelected
                        ? isOccupied
                          ? c.danger
                          : c.accent
                        : c.borderStrong,
                      backgroundColor: isSelected
                        ? isOccupied
                          ? c.danger
                          : c.accent
                        : c.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {isSelected ? (
                      <MaterialIcons
                        name={isOccupied ? 'lock' : 'check'}
                        size={13}
                        color={c.primaryForeground}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {!selected ? (
          <View
            style={{
              ...flexRow,
              alignItems: 'center',
              gap: spacing.sm,
              padding: spacing.md,
              borderRadius: radius.surface,
              backgroundColor: c.surfaceMuted,
              borderWidth: 1,
              borderColor: c.borderSubtle,
            }}
          >
            <MaterialIcons name="touch-app" size={18} color={c.primary} />
            <Text style={{ ...textStart, flex: 1, fontSize: typography.small, fontFamily: fonts.medium, color: c.textMuted }}>
              {t('pos.registerGate.choosePrompt')}
            </Text>
          </View>
        ) : null}

        {selected?.current_session && !occupiedByAnother ? (
          <View
            style={{
              ...flexRow,
              alignItems: 'center',
              gap: spacing.md,
              padding: spacing.md,
              borderRadius: radius.surface,
              backgroundColor: c.softSuccess,
              borderWidth: 1,
              borderColor: c.softSuccessBorder,
            }}
          >
            <MaterialIcons name="verified-user" size={20} color={c.success} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ ...textStart, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.small, color: c.success }}>
                {t('pos.registerGate.yourOpenSession')} · {selected.code} — {selected.name}
              </Text>
              {selected.drawer?.name ? (
                <Text style={{ ...textStart, fontFamily: fonts.medium, fontSize: typography.metadata, color: c.textMuted }}>
                  {selected.drawer.name}
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}

        {selected && !selected.current_session ? (
          <View
            style={{
              backgroundColor: c.surfaceMuted,
              borderRadius: radius.surface,
              borderWidth: 1,
              borderColor: c.borderSubtle,
              padding: spacing.md,
              gap: spacing.md,
            }}
          >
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
              <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
                <MaterialIcons name="confirmation-number" size={16} color={c.primary} />
                <Text style={{ ...textStart, fontSize: typography.small, fontFamily: fonts.medium, color: c.textMuted }}>
                  تذاكر المطبخ: <Text style={{ ...textLtr, fontFamily: fonts.bold, color: c.text }}>1–{printSeqMax}</Text>
                </Text>
              </View>
            ) : null}
            {printSeqMode === 'manual_start' ? (
              <AppInput
                label="أول رقم لتذكرة المطبخ"
                value={printSequenceStart}
                onChangeText={(v) => setPrintSequenceStart(v.replace(/\D/g, ''))}
                keyboardType="number-pad"
              />
            ) : null}
            <View
              style={{
                ...flexRow,
                alignItems: 'flex-start',
                gap: spacing.sm,
                padding: spacing.sm,
                borderRadius: radius.md,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.borderSubtle,
              }}
            >
              <MaterialIcons name="info-outline" size={16} color={c.primary} style={{ marginTop: 2 }} />
              <Text style={{ ...textStart, flex: 1, fontSize: typography.metadata, lineHeight: 18, fontFamily: fonts.medium, color: c.textMuted }}>
                {t('pos.registerGate.openingCashIndependent')}
              </Text>
            </View>
          </View>
        ) : null}

        {occupiedByAnother ? (
          <View
            style={{
              ...flexRow,
              alignItems: 'center',
              gap: spacing.md,
              padding: spacing.md,
              borderRadius: radius.xl,
              backgroundColor: c.softDanger,
              borderWidth: 1,
              borderColor: c.softDangerBorder,
            }}
          >
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: radius.md,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.softDangerBorder,
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <MaterialIcons name="lock-outline" size={18} color={c.danger} />
            </View>
            <Text style={{ ...textStart, flex: 1, fontSize: typography.small, lineHeight: 20, fontFamily: fonts.bold, color: c.danger }}>
              {t('pos.registerGate.occupiedByAnother', {
                cashier: String(
                  selected?.current_session?.cashier?.name ||
                    selected?.current_session?.cashier?.id ||
                    'كاشير آخر',
                ),
              }) || 'هذا السجل مفتوح بواسطة كاشير آخر.'}
            </Text>
          </View>
        ) : null}

        {pairWarning ? (
          <View
            style={{
              ...flexRow,
              alignItems: 'center',
              gap: spacing.sm,
              padding: spacing.md,
              borderRadius: radius.xl,
              backgroundColor: c.softWarning,
              borderWidth: 1,
              borderColor: c.softWarningBorder,
            }}
          >
            <MaterialIcons name="warning-amber" size={18} color={c.warning} />
            <Text style={{ ...textStart, flex: 1, fontSize: typography.small, lineHeight: 20, fontFamily: fonts.bold, color: c.warning }}>{pairWarning}</Text>
          </View>
        ) : null}

        {error ? (
          <View
            style={{
              ...flexRow,
              alignItems: 'center',
              gap: spacing.sm,
              padding: spacing.md,
              borderRadius: radius.xl,
              backgroundColor: c.softDanger,
              borderWidth: 1,
              borderColor: c.softDangerBorder,
            }}
          >
            <MaterialIcons name="error-outline" size={18} color={c.danger} />
            <Text style={{ ...textStart, flex: 1, fontSize: typography.small, lineHeight: 20, fontFamily: fonts.bold, color: c.danger }}>{error}</Text>
          </View>
        ) : null}
      </View>
    </AppBottomSheet>
  );
}

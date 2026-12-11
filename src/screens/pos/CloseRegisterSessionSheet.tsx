import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppInput } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { AppBanner } from '@/components/feedback';
import { PosSheetHeader, usePosSheetStyles } from '@/components/pos/posSheetUi';
import { posRegistersAPI, type MobileRegisterSession } from '@/api/posRegisters';
import {
  getActiveRegisterSessionId,
  setActiveRegisterSessionId,
} from '@/services/storage/registerSessionContext';
import { getPendingOrders } from '@/services/offline/posOrders';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';
import { money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';

type Props = {
  visible: boolean;
  onClose: () => void;
  onClosed?: () => void;
};

export function CloseRegisterSessionSheet({ visible, onClose, onClosed }: Props) {
  const s = usePosSheetStyles();
  const user = useAuthStore((st) => st.user);
  const canViewExpected = hasPermission(user, [
    'view_shift_discrepancy',
    'view_shift_Discrepancy',
    'view_register_session_reconciliation',
    'force_close_register_session',
    'access_admin_routes',
  ]);
  const canForceClose = hasPermission(user, [
    'force_close_register_session',
    'access_admin_routes',
  ]);
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState('');
  const [expected, setExpected] = useState<string | null>(null);
  const [sessionCashierId, setSessionCashierId] = useState<number | null>(null);
  const [closedResult, setClosedResult] = useState<MobileRegisterSession | null>(null);
  const [pendingLocal, setPendingLocal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) {
      setCounted('');
      setReason('');
      setExpected(null);
      setSessionCashierId(null);
      setClosedResult(null);
      setError(null);
      return;
    }
    (async () => {
      const sessionId = await getActiveRegisterSessionId();
      if (!sessionId) {
        onClose();
        return;
      }
      const pending = await getPendingOrders();
      setPendingLocal(
        pending.filter(
          (o) =>
            (o.status === 'pending' || o.status === 'failed') &&
            String(o.register_session_id || '') === String(sessionId || ''),
        ).length,
      );
      try {
        const detail = await posRegistersAPI.getSession(sessionId);
        setSessionCashierId(detail.cashier?.id != null ? Number(detail.cashier.id) : null);
        if (canViewExpected) {
          setExpected(detail.expected_cash || detail.expected_cash_snapshot || null);
        } else {
          setExpected(null);
        }
      } catch {
        setExpected(null);
      }
    })();
  }, [canViewExpected, onClose, visible]);

  const isOtherCashierSession =
    sessionCashierId != null && user?.id != null && Number(sessionCashierId) !== Number(user.id);

  const close = async (force = false) => {
    const sessionId = await getActiveRegisterSessionId();
    if (!sessionId) {
      setError('لا توجد جلسة نشطة');
      return;
    }
    if (!force && pendingLocal > 0) {
      setError('توجد عمليات أوفلاين معلّقة لهذه الجلسة. زامن أولاً قبل الإغلاق.');
      return;
    }
    const rawCounted = counted.trim().replace(',', '.');
    if (rawCounted === '') {
      setError('أدخل النقد المعدود الفعلي (أدخل 0 إذا كان الدرج فارغاً).');
      return;
    }
    const parsedCounted = Number(rawCounted);
    if (!Number.isFinite(parsedCounted) || parsedCounted < 0) {
      setError('قيمة النقد المعدود غير صالحة.');
      return;
    }
    if (force && reason.trim().length < 3) {
      setError('أدخل سبب الإغلاق القسري (3 أحرف على الأقل).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = force
        ? await posRegistersAPI.forceCloseSession(sessionId, {
            closing_counted_cash: String(parsedCounted),
            reason: reason.trim(),
          })
        : await posRegistersAPI.closeSession(sessionId, {
            closing_counted_cash: String(parsedCounted),
            reason: reason.trim() || undefined,
            has_local_pending_cash: pendingLocal > 0,
          });
      await setActiveRegisterSessionId(null);
      onClosed?.();
      if (canViewExpected && res) {
        setClosedResult(res);
      } else {
        onClose();
      }
    } catch (e) {
      setError(normalizeApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppBottomSheet visible={visible} onClose={onClose}>
      <PosSheetHeader title="إغلاق جلسة نقطة البيع" />
      <View style={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
        {closedResult ? (
          <>
            <AppBanner tone="success" message="تم إغلاق جلسة الدرج بنجاح." />
            <Text style={s.sheetSubtitle}>النقد المعدود: {money(closedResult.counted_cash ?? closedResult.closing_counted_cash ?? counted)}</Text>
            <Text style={s.sheetSubtitle}>النقد المتوقع: {money(closedResult.expected_cash ?? closedResult.expected_cash_snapshot ?? 0)}</Text>
            <Text style={s.sheetSubtitle}>الفرق: {money(closedResult.effective_variance ?? closedResult.variance ?? 0)}</Text>
            <AppButton title="تم" onPress={onClose} />
          </>
        ) : (
          <>
            {canViewExpected && expected != null ? (
              <Text style={s.sheetSubtitle}>المتوقع: {money(expected)}</Text>
            ) : (
              <Text style={s.sheetSubtitle}>جرد أعمى — عدّ النقد الفعلي في الدرج وأدخله أدناه.</Text>
            )}
            {pendingLocal > 0 ? (
              <AppBanner tone="danger" message={`عمليات أوفلاين معلّقة: ${pendingLocal}. زامن الطلبات قبل الإغلاق العادي.`} />
            ) : null}
            <AppInput
              label="النقد المعدود الفعلي *"
              value={counted}
              onChangeText={setCounted}
              keyboardType="decimal-pad"
              placeholder="أدخل المبلغ المعدود في الدرج"
            />
            <AppInput
              label={isOtherCashierSession ? 'سبب الإغلاق القسري *' : 'ملاحظة'}
              value={reason}
              onChangeText={setReason}
            />
            <Text style={s.sheetSubtitle}>إغلاق الجلسة تسوية فقط ولا يختلق تسوية درج فرع موحّدة.</Text>
            {error ? <AppBanner tone="danger" message={error} /> : null}
            {!isOtherCashierSession ? (
              <AppButton
                title="إغلاق الجلسة"
                loading={busy}
                disabled={pendingLocal > 0 || counted.trim() === ''}
                onPress={() => void close(false)}
              />
            ) : null}
            {canForceClose && (isOtherCashierSession || pendingLocal > 0) ? (
              <AppButton
                title="إغلاق قسري (صلاحية المشرف)"
                variant="danger"
                loading={busy}
                disabled={counted.trim() === '' || reason.trim().length < 3}
                onPress={() => void close(true)}
              />
            ) : null}
          </>
        )}
      </View>
    </AppBottomSheet>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppInput } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { PosSheetHeader, usePosSheetStyles } from '@/components/pos/posSheetUi';
import { posRegistersAPI, type MobileRegisterSession } from '@/api/posRegisters';
import {
  getActiveRegisterSessionId,
  setActiveRegisterSessionId,
} from '@/services/storage/registerSessionContext';
import { getPendingOrders } from '@/services/offline/posOrders';
import {
  completeIdempotencyAttempt,
  idempotencyKeyForAttempt,
  resolveIdempotencyAttemptAfterError,
} from '@/utils/idempotencyAttempt';
import { normalizeApiError } from '@/utils/errors';
import { money } from '@/utils/format';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/constants/spacing';

type Props = {
  visible: boolean;
  onClose: () => void;
  onClosed?: () => void;
};

/**
 * CERT-GAP-026: Blind cash count (do not reveal expected before submit) + force-close + idempotency.
 * Mirrors web CloseRegisterSessionModal.
 */
export function CloseRegisterSessionSheet({ visible, onClose, onClosed }: Props) {
  const s = usePosSheetStyles();
  const c = useColors();
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState('');
  const [force, setForce] = useState(false);
  const [pendingLocal, setPendingLocal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [closedSession, setClosedSession] = useState<MobileRegisterSession | null>(null);
  const closeOpRef = useRef<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setCounted('');
    setReason('');
    setForce(false);
    setError(null);
    setClosedSession(null);
    completeIdempotencyAttempt(closeOpRef);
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
    })();
  }, [visible, onClose]);

  const close = async () => {
    const sessionId = await getActiveRegisterSessionId();
    if (!sessionId) {
      setError('لا توجد جلسة نشطة');
      return;
    }
    if (!force && pendingLocal > 0) {
      setError('توجد عمليات أوفلاين معلّقة لهذه الجلسة. زامن أولاً أو استخدم الإغلاق القسري.');
      return;
    }
    if (!counted.trim()) {
      setError('أدخل النقد المعدود قبل الإغلاق.');
      return;
    }
    if (force && !reason.trim()) {
      setError('سبب الإغلاق القسري مطلوب.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const idempotencyKey = idempotencyKeyForAttempt(closeOpRef);
      const result = force
        ? await posRegistersAPI.forceCloseSession(sessionId, {
            closing_counted_cash: counted || '0',
            reason: reason.trim(),
            idempotency_key: idempotencyKey,
          })
        : await posRegistersAPI.closeSession(sessionId, {
            closing_counted_cash: counted,
            reason: reason.trim() || undefined,
            has_local_pending_cash: pendingLocal > 0,
            idempotency_key: idempotencyKey,
          });
      completeIdempotencyAttempt(closeOpRef);
      await setActiveRegisterSessionId(null);
      setClosedSession(result);
    } catch (e) {
      const normalized = normalizeApiError(e);
      resolveIdempotencyAttemptAfterError(closeOpRef, normalized);
      setError(normalized.message);
    } finally {
      setBusy(false);
    }
  };

  const dismiss = () => {
    const shouldNotifyClosed = closedSession !== null;
    onClose();
    if (shouldNotifyClosed) onClosed?.();
  };

  const expectedAfterClose =
    closedSession?.expected_cash || closedSession?.expected_cash_snapshot || null;
  const countedAfterClose = closedSession?.counted_cash ?? counted;
  const varianceAfterClose = closedSession?.variance ?? null;

  return (
    <AppBottomSheet visible={visible} onClose={dismiss}>
      <PosSheetHeader title="إغلاق جلسة نقطة البيع" />
      <View style={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
        {closedSession ? (
          <>
            <Text style={s.sheetSubtitle}>تم إغلاق الجلسة{force ? ' قسرياً' : ''}.</Text>
            <Text style={s.sheetSubtitle}>المتوقع: {expectedAfterClose != null ? money(Number(expectedAfterClose)) : '—'}</Text>
            <Text style={s.sheetSubtitle}>المعدود: {money(Number(countedAfterClose || 0))}</Text>
            {varianceAfterClose != null ? (
              <Text style={s.sheetSubtitle}>الفرق: {money(Number(varianceAfterClose))}</Text>
            ) : null}
            <AppButton title="تم" onPress={dismiss} />
          </>
        ) : (
          <>
            <Text style={s.sheetSubtitle}>
              عدّ النقد أولاً دون إظهار المتوقع (عدّ أعمى)، ثم أغلق الجلسة لعرض التسوية.
            </Text>
            {pendingLocal > 0 ? (
              <Text style={{ color: c.danger }}>
                عمليات أوفلاين معلّقة: {pendingLocal}. الإغلاق العادي محظور — يمكن الإغلاق القسري بسبب.
              </Text>
            ) : null}
            <AppInput label="النقد المعدود" value={counted} onChangeText={setCounted} keyboardType="decimal-pad" />
            <AppInput label="ملاحظة / سبب" value={reason} onChangeText={setReason} />
            {pendingLocal > 0 ? (
              <AppButton
                title={force ? 'وضع الإغلاق القسري مفعّل' : 'تفعيل الإغلاق القسري'}
                variant={force ? 'danger' : 'outline'}
                onPress={() => setForce((v) => !v)}
              />
            ) : null}
            <Text style={s.sheetSubtitle}>إغلاق الجلسة تسوية فقط ولا يختلق تسوية درج فرع موحّدة.</Text>
            {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
            <AppButton
              title={force ? 'إغلاق قسري للجلسة' : 'إغلاق الجلسة'}
              loading={busy}
              disabled={!force && pendingLocal > 0}
              onPress={() => void close()}
            />
          </>
        )}
      </View>
    </AppBottomSheet>
  );
}

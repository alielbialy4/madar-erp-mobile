import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppBanner, ConfirmDialog } from '@/components/feedback';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { salesAPI } from '@/api/sales';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import type { Sale } from '@/types/api';
import { registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';
import { decideRefundClientUuidLifecycle } from '@/utils/refundClientUuidLifecycle';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { normalizeApiError } from '@/utils/errors';
import { createUuid } from '@/utils/uuid';
import { money } from '@/utils/format';
import { textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';

type RefundSourceMode = 'original' | 'drawer' | 'source';

type Props = {
  visible: boolean;
  sale: Sale & Record<string, unknown>;
  branchId: string;
  onClose: () => void;
  onRefunded: (message: string, refundId?: number) => void;
};

function isElectronicPaymentType(paymentType: unknown): boolean {
  return ['card', 'electronic_wallet', 'instapay', 'vodafone_cash', 'payment_gateway'].includes(
    String(paymentType ?? '').toLowerCase(),
  );
}

/**
 * Web `useFullRefund` parity: choose original / drawer / alternative source before full refund.
 */
export function FullRefundSheet({ visible, sale, branchId, onClose, onRefunded }: Props) {
  const c = useColors();
  const { can } = usePermissions();
  const canAlternative = can(['refund_to_alternative_account', 'access_admin_routes']);
  const clientUuidRef = useRef<string | null>(null);

  const [mode, setMode] = useState<RefundSourceMode>('original');
  const [sources, setSources] = useState<PaymentSource[]>([]);
  const [accountId, setAccountId] = useState('');
  const [reason, setReason] = useState('');
  const [payoutSessionId, setPayoutSessionId] = useState('');
  const [payoutSession, setPayoutSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerBlocked, setDrawerBlocked] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const paymentType = String(sale.payment_type ?? '');
  const requiresCashPayout = sale.refund_requires_cash_payout === true;
  const blockedByDriverCash = sale.refund_blocked_by_driver_cash === true;
  const electronic = isElectronicPaymentType(paymentType);
  const creditLike = ['credit', 'layaway'].includes(paymentType.toLowerCase()) && !requiresCashPayout;

  useEffect(() => {
    if (!visible) return;
    setMode('original');
    setAccountId('');
    setReason('');
    setPayoutSessionId('');
    setPayoutSession(null);
    setDrawerBlocked(false);
    setConfirmOpen(false);
    setNotice(null);
    clientUuidRef.current = null;
  }, [visible, sale.id]);

  useEffect(() => {
    if (!visible || !branchId) return;
    let active = true;
    void financialAccountsAPI
      .paymentSources({ operation: 'refund', branch_id: branchId, include_unavailable: true })
      .then((response) => {
        if (active) setSources((response.data ?? []).filter((row) => row.is_available !== false));
      })
      .catch(() => {
        if (active) setSources([]);
      });
    return () => {
      active = false;
    };
  }, [visible, branchId]);

  const selectedSource = useMemo(
    () => sources.find((row) => row.id === accountId) ?? null,
    [sources, accountId],
  );

  const modeOptions = useMemo(() => {
    const options = [
      { label: 'الحساب الأصلي', value: 'original' },
      { label: 'درج الوردية (نقدي)', value: 'drawer' },
    ];
    if (canAlternative && sources.length > 0) {
      options.push({ label: 'حساب بديل', value: 'source' });
    }
    return options;
  }, [canAlternative, sources.length]);

  const openConfirm = () => {
    setNotice(null);
    if (blockedByDriverCash) {
      setNotice('لا يمكن الاسترداد قبل تسوية تحصيل السائق لهذا الطلب.');
      return;
    }
    if (mode === 'source' && !selectedSource) {
      setNotice('اختر الحساب المالي البديل.');
      return;
    }
    if (mode === 'source' && !reason.trim()) {
      setNotice('سبب استخدام الحساب البديل مطلوب.');
      return;
    }
    if (mode === 'drawer' && drawerBlocked) {
      setNotice('اختر درجاً مفتوحاً لرد النقد.');
      return;
    }
    if (creditLike) {
      setConfirmOpen(true);
      return;
    }
    setConfirmOpen(true);
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    if (!clientUuidRef.current) clientUuidRef.current = createUuid();
    try {
      const body =
        mode === 'source' && selectedSource
          ? {
              client_uuid: clientUuidRef.current,
              cash_refund_source: 'vault' as const,
              refund_financial_account_id: selectedSource.id,
              refund_channel: selectedSource.payment_method,
              alternative_refund_reason: reason.trim(),
            }
          : {
              client_uuid: clientUuidRef.current,
              ...(mode === 'drawer' ? { cash_refund_source: 'drawer' as const } : {}),
              ...(mode === 'drawer'
                ? await registerMoneyContextFromSession(payoutSession)
                : await (await import('@/services/storage/registerSessionContext')).registerMoneyContextFields()),
            };
      const response = await salesAPI.refund(Number(sale.id), body);
      const raw = response as unknown as {
        refund?: { id?: number | string | null } | null;
        refund_id?: number | string | null;
        data?: { refund_id?: number | string | null } | null;
      };
      const refundId = Number(raw.refund?.id ?? raw.refund_id ?? raw.data?.refund_id ?? 0) || undefined;
      clientUuidRef.current = null;
      emitDomainInvalidation('sales', 'vaults', 'inventory', 'shifts', 'customers');
      setConfirmOpen(false);
      onRefunded(response.message || 'تم تسجيل الاسترداد الكامل', refundId);
      onClose();
    } catch (err) {
      const normalized = normalizeApiError(err);
      const decision = decideRefundClientUuidLifecycle({
        status: normalized.status,
        code: normalized.code,
      });
      if (decision.action === 'clear') clientUuidRef.current = null;
      setNotice(normalized.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AppBottomSheet
        visible={visible}
        onClose={onClose}
        title="استرداد كامل"
        subtitle={`فاتورة ${sale.invoice_number ?? sale.id} · ${money(sale.total ?? 0)}`}
        size="form"
      >
        <View style={{ gap: spacing.md }}>
          {notice ? <AppBanner tone="danger" message={notice} onDismiss={() => setNotice(null)} /> : null}
          {blockedByDriverCash ? (
            <AppBanner tone="danger" message="الاسترداد محظور حتى تتم تسوية نقد السائق لهذا الطلب." />
          ) : null}
          {electronic ? (
            <Text style={{ ...textStart, fontSize: typography.small, color: c.textMuted }}>
              البيع إلكتروني — اختر المصدر بعناية (أصلي / درج / حساب بديل).
            </Text>
          ) : null}

          {!creditLike ? (
            <AppSelect
              label="مصدر رد المبلغ"
              value={mode}
              options={modeOptions}
              onChange={(value) => setMode((value as RefundSourceMode) || 'original')}
            />
          ) : (
            <AppBanner tone="info" message="بيع آجل/تقسيط بدون صرف نقدي — سيتم الاسترداد على الحساب الأصلي." />
          )}

          {mode === 'drawer' && !creditLike ? (
            <RegisterDrawerSessionPicker
              visible
              saleId={sale.id}
              value={payoutSessionId}
              required
              onChange={(sessionId, session) => {
                setPayoutSessionId(sessionId);
                setPayoutSession(session);
              }}
              onAvailabilityChange={(info) => setDrawerBlocked(info.requiredBlocked)}
            />
          ) : null}

          {mode === 'source' && !creditLike ? (
            <>
              <AppSelect
                label="الحساب البديل"
                value={accountId || null}
                onChange={(value) => setAccountId(value ?? '')}
                options={sources.map((row) => ({
                  label: [row.name, row.provider_name, row.masked_identifier].filter(Boolean).join(' · '),
                  value: row.id,
                }))}
              />
              <AppInput
                label="سبب الحساب البديل"
                value={reason}
                onChangeText={setReason}
                multiline
                placeholder="سبب إداري واضح"
              />
            </>
          ) : null}

          <AppButton title="متابعة التأكيد" variant="danger" onPress={openConfirm} disabled={busy || blockedByDriverCash} />
          <AppButton title="إلغاء" variant="secondary" onPress={onClose} disabled={busy} />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={confirmOpen}
        title="تأكيد الاسترداد الكامل"
        message="سيتم إرسال طلب استرداد كامل للخادم. لا تُعتبر العملية ناجحة إلا بعد قبول الخادم."
        confirmLabel="تنفيذ الاسترداد"
        onConfirm={() => void submit()}
        onCancel={() => setConfirmOpen(false)}
        loading={busy}
      />
    </>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import type { WaiterSettlePayload } from '@/api/waiter';
import { AppBottomSheet } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppAmountInput, AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { registerMoneyContextFields } from '@/services/storage/registerSessionContext';
import { cashAppliedAmount, cashChangeAmount, cashShortfallAmount } from '@/utils/cashTender';
import { money } from '@/utils/format';
import { textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';

type Props = {
  visible: boolean;
  total: number;
  customerId?: number | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (payload: WaiterSettlePayload) => void;
};

/**
 * Web WaiterSettleDialog parity — payment source / credit settle for waiter.
 */
export function WaiterSettleSheet({ visible, total, customerId, busy, onClose, onConfirm }: Props) {
  const c = useColors();
  const branchId = useBranchStore((s) => s.activeBranch?.id);
  const [mode, setMode] = useState<'collection' | 'credit'>('collection');
  const [sources, setSources] = useState<PaymentSource[]>([]);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [paid, setPaid] = useState(String(total));
  const [notes, setNotes] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const selected = useMemo(
    () => sources.find((row) => row.id === sourceId) ?? null,
    [sources, sourceId],
  );
  const isCash = Boolean(selected?.is_cash || selected?.payment_method === 'cash');
  const tendered = Number(paid);
  const amountDue = Number(total) || 0;
  const cashApplied = isCash ? cashAppliedAmount(tendered, amountDue) : amountDue;
  const cashChange = isCash ? cashChangeAmount(tendered, amountDue) : 0;
  const cashShortfall = isCash ? cashShortfallAmount(tendered, amountDue) : 0;

  useEffect(() => {
    if (!visible) return;
    setMode('collection');
    setSourceId(null);
    setPaid(String(total));
    setNotes('');
    setNotice(null);
    void financialAccountsAPI
      .paymentSources({
        operation: 'sale_collection',
        branch_id: branchId,
        amount: total,
        include_unavailable: true,
      })
      .then((response) => {
        setSources((response.data ?? []).filter((row) => row.is_available !== false));
      })
      .catch(() => setSources([]));
  }, [visible, total, branchId]);

  const submit = async () => {
    setNotice(null);
    if (mode === 'credit') {
      if (!customerId) {
        setNotice('البيع الآجل يتطلب عميلاً مرتبطاً بالطلب.');
        return;
      }
      onConfirm({
        payment_type: 'credit',
        paid: 0,
        customer_id: customerId,
        notes: notes.trim() || undefined,
        price_defining_options_version: 1,
        ...(await registerMoneyContextFields()),
      });
      return;
    }
    if (!selected) {
      setNotice('اختر مصدر الدفع.');
      return;
    }
    if (isCash && cashShortfall > 0) {
      setNotice(`المبلغ المستلم غير كافٍ. المتبقي ${money(cashShortfall)}`);
      return;
    }
    const method = String(selected.payment_method ?? 'cash') as WaiterSettlePayload['payment_type'];
    const lineAmount = isCash ? cashApplied : amountDue;
    onConfirm({
      payment_type: method,
      paid: lineAmount,
      ...(isCash ? { cash_tendered: tendered } : {}),
      customer_id: customerId ?? undefined,
      notes: notes.trim() || undefined,
      price_defining_options_version: 1,
      payment_lines: [
        {
          financial_account_id: selected.id,
          vault_id: selected.linked_vault_id ?? null,
          amount: lineAmount,
          payment_method: String(selected.payment_method ?? 'cash'),
          client_line_id: `waiter-${Date.now()}`,
        },
      ],
      ...(await registerMoneyContextFields()),
    });
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="تحصيل الطلب"
      subtitle={`المطلوب ${money(amountDue)}`}
      size="form"
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <AppButton title="إلغاء" variant="secondary" style={{ flex: 1 }} onPress={onClose} disabled={busy} />
          <AppButton title="تأكيد التحصيل" style={{ flex: 2 }} onPress={() => void submit()} loading={busy} />
        </View>
      }
    >
      <View style={{ gap: spacing.md }}>
        {notice ? <AppBanner tone="danger" message={notice} onDismiss={() => setNotice(null)} /> : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <AppButton
            title="تحصيل"
            style={{ flex: 1 }}
            variant={mode === 'collection' ? 'primary' : 'outline'}
            onPress={() => setMode('collection')}
          />
          <AppButton
            title="آجل"
            style={{ flex: 1 }}
            variant={mode === 'credit' ? 'primary' : 'outline'}
            disabled={!customerId}
            onPress={() => setMode('credit')}
          />
        </View>

        {mode === 'collection' ? (
          <>
            <AppSelect
              label="مصدر الدفع"
              value={sourceId}
              options={sources.map((row) => ({
                label: [row.name, row.provider_name, row.masked_identifier].filter(Boolean).join(' · '),
                value: row.id,
              }))}
              onChange={(value) => setSourceId(value)}
            />
            <AppAmountInput
              label={isCash ? 'المبلغ المستلم نقداً' : 'المبلغ المدفوع'}
              value={paid}
              onChangeText={setPaid}
            />
            {isCash ? (
              <Text style={{ ...textStart, fontSize: typography.small, color: c.textMuted }}>
                {cashShortfall > 0
                  ? `متبقي للتحصيل: ${money(cashShortfall)}`
                  : cashChange > 0.001
                    ? `الباقي للعميل: ${money(cashChange)}`
                    : 'مبلغ مطابق بدون باقي'}
              </Text>
            ) : null}
          </>
        ) : (
          <AppBanner tone="info" message="سيتم تسجيل البيع كآجل على حساب العميل." />
        )}

        <AppInput label="ملاحظات (اختياري)" value={notes} onChangeText={setNotes} multiline />
      </View>
    </AppBottomSheet>
  );
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { textStart, flexRow } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { purchasesAPI, purchaseReturnsAPI } from '@/api/purchases';
import { supplierPaymentsAPI } from '@/api/supplierPayments';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { AppButton, AppInput, AppListItem, AppSectionHeader, AppSelect } from '@/components/ui';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { DocumentHeader, MadarSection, MadarSurface, MetricBlock, QuickActionBar, FinancialRow } from '@/components/madar';
import { ConfirmDialog, AppErrorState, AppBanner, useToast } from '@/components/feedback';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { useAsyncResource } from '@/hooks/useAsyncResource';
import { useAuthStore } from '@/store/authStore';
import { canReverseSupplierPayment } from '@/utils/supplierPaymentPermissions';
import { extractArray } from '@/utils/data';
import { calendarDateText, dateText, money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { todayLocalDateString } from '@/utils/dateLocal';
import { createUuid } from '@/utils/uuid';
import { spacing } from '@/constants/spacing';
import { purchaseRemainingAmount } from '@/utils/supplierPurchaseFinancials';

export function PurchaseDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const rawId = route.params?.id;
  if (!rawId) {
    return (
      <AppScreen title="خطأ" onBack={navigation.goBack}>
        <AppErrorState message="معرّف الشراء مفقود" onRetry={navigation.goBack} />
      </AppScreen>
    );
  }
  return (
    <PurchaseDetail
      id={Number(rawId)}
      navigation={navigation}
      onBack={navigation.goBack}
      embedded={Boolean(route.params?.embedded)}
    />
  );
}

export function PurchaseDetail({
  id,
  navigation,
  onBack,
  embedded = false,
}: {
  id: number;
  navigation: any;
  onBack?: () => void;
  embedded?: boolean;
}) {
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canReverse = canReverseSupplierPayment(user);

  const loadPurchase = useCallback(() => purchasesAPI.getById(id), [id]);
  const loadReturns = useCallback(() => purchaseReturnsAPI.getByPurchase(id), [id]);
  const loadPayments = useCallback(() => purchasesAPI.getPayments(id), [id]);

  const returns = useAsyncResource<Record<string, unknown>[]>(loadReturns);
  const paymentsRes = useAsyncResource<unknown>(loadPayments);
  const returnItems = extractArray<Record<string, unknown>>(returns.data);
  const paymentActivity = Array.isArray((paymentsRes.data as Record<string, unknown> | null)?.payment_activity)
    ? ((paymentsRes.data as Record<string, unknown>).payment_activity as Record<string, unknown>[])
    : [];

  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [paymentSources, setPaymentSources] = useState<PaymentSource[]>([]);
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [payConfirm, setPayConfirm] = useState(false);

  const [creditOpen, setCreditOpen] = useState(false);
  const [creditAmount, setCreditAmount] = useState('');
  const [creditNotes, setCreditNotes] = useState('');
  const [creditSubmitting, setCreditSubmitting] = useState(false);
  const [availableCredit, setAvailableCredit] = useState(0);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [reverseTarget, setReverseTarget] = useState<Record<string, unknown> | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseSubmitting, setReverseSubmitting] = useState(false);

  const deletedRef = useRef(false);
  const firstFocusRef = useRef(true);
  const detailRefreshRef = useRef<(() => void) | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (firstFocusRef.current) {
        firstFocusRef.current = false;
        return;
      }
      if (deletedRef.current) return;
      detailRefreshRef.current?.();
      void returns.refresh();
      void paymentsRes.refresh();
    }, [returns.refresh, paymentsRes.refresh]),
  );

  useEffect(() => {
    let cancelled = false;
    financialAccountsAPI
      .paymentSources({ operation: 'purchase_payment', include_unavailable: true })
      .then((response) => {
        if (!cancelled) setPaymentSources(extractArray<PaymentSource>(response));
      })
      .catch(() => {
        if (!cancelled) setPaymentSources([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availablePaymentSources = paymentSources.filter((source) => source.is_available !== false);
  const paymentAccountOptions = availablePaymentSources.map((source) => ({
    label: [source.name, source.provider_name, source.masked_identifier].filter(Boolean).join(' · '),
    value: String(source.id),
  }));

  useEffect(() => {
    if (!paymentAccountId && availablePaymentSources[0]?.id) {
      setPaymentAccountId(
        String(availablePaymentSources.find((source) => source.is_default)?.id ?? availablePaymentSources[0].id),
      );
    }
  }, [availablePaymentSources, paymentAccountId]);

  const recordPayment = async (refresh: () => void) => {
    setPayConfirm(false);
    setPaySubmitting(true);
    try {
      const paymentSource = availablePaymentSources.find((source) => String(source.id) === paymentAccountId);
      await purchasesAPI.addPayment(id, {
        client_uuid: createUuid(),
        amount: Number(payAmount),
        payment_date: todayLocalDateString(),
        financial_account_id: paymentAccountId || undefined,
        payment_branch_id: paymentSource?.branch_id ?? undefined,
        vault_id: paymentSource?.payment_method === 'cash' ? paymentSource.linked_vault_id ?? undefined : undefined,
      });
      toast.success('تم تسجيل الدفعة');
      setPayOpen(false);
      setPayAmount('');
      refresh();
      paymentsRes.refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setPaySubmitting(false);
    }
  };

  const applySupplierCredit = async (refresh: () => void) => {
    const val = Number(creditAmount);
    if (!Number.isFinite(val) || val <= 0) {
      toast.error('أدخل مبلغاً صالحاً');
      return;
    }
    setCreditSubmitting(true);
    try {
      await supplierPaymentsAPI.applyPurchaseCredit(id, {
        client_uuid: createUuid(),
        amount: val,
        allocated_at: todayLocalDateString(),
        notes: creditNotes.trim() || undefined,
      });
      toast.success('تم تطبيق رصيد المورد الدائن على الفاتورة');
      setCreditOpen(false);
      setCreditAmount('');
      setCreditNotes('');
      refresh();
      paymentsRes.refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setCreditSubmitting(false);
    }
  };

  const submitReversePayment = async (refresh: () => void) => {
    if (!reverseTarget) return;
    if (!reverseReason.trim()) {
      toast.error('أدخل سبب عكس الدفعة');
      return;
    }
    setReverseSubmitting(true);
    try {
      const supplierPaymentId = reverseTarget.supplier_payment_id ?? (reverseTarget.payment_type === 'supplier_payment' ? reverseTarget.id : null);
      const legacyPaymentId = reverseTarget.purchase_payment_id ?? reverseTarget.id;
      const payload = { reason: reverseReason.trim(), client_uuid: createUuid() };
      if (supplierPaymentId) {
        await supplierPaymentsAPI.reverse(String(supplierPaymentId), payload);
      } else {
        await purchasesAPI.reverseLegacyPayment(id, String(legacyPaymentId), payload);
      }
      toast.success('تم عكس الدفعة');
      setReverseTarget(null);
      setReverseReason('');
      refresh();
      paymentsRes.refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setReverseSubmitting(false);
    }
  };

  const openCreditModal = async (supplierId: number, remaining: number) => {
    try {
      const res = await supplierPaymentsAPI.getAvailableCredit(supplierId);
      const data = ((res as Record<string, unknown>).data ?? res) as Record<string, unknown>;
      const avail = Number(data?.available_credit ?? 0);
      setAvailableCredit(avail);
      const suggested = Math.min(avail, remaining);
      setCreditAmount(suggested > 0 ? String(suggested.toFixed(2)) : '');
      setCreditOpen(true);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    }
  };

  return (
    <DetailScreen<Record<string, unknown>>
      title="تفاصيل الشراء"
      onBack={onBack}
      embedded={embedded}
      loader={loadPurchase}
      fields={[
        { label: 'رقم الفاتورة', value: (item) => String(item.invoice_number ?? item.reference_no ?? '—'), ltr: true },
        { label: 'التاريخ', value: (item) => (item.purchase_date ? calendarDateText(String(item.purchase_date)) : dateText(String(item.created_at ?? ''))) },
        { label: 'المورد', value: (item) => String((item.supplier as { name?: string } | undefined)?.name ?? item.supplier_name ?? '—') },
        { label: 'المستودع', value: (item) => String((item.warehouse as { name?: string } | undefined)?.name ?? item.warehouse_name ?? '—') },
        { label: 'المجموع الفرعي', value: (item) => money(item.subtotal ?? item.total ?? 0) },
        { label: 'الضريبة', value: (item) => money(item.tax ?? 0) },
        { label: 'الخصم', value: (item) => money(item.discount ?? 0) },
        { label: 'الإجمالي', value: (item) => money(item.total ?? item.subtotal ?? 0) },
        { label: 'المدفوع', value: (item) => money(item.paid ?? 0) },
        { label: 'مرتجعات مكتملة', value: (item) => money(item.completed_returns_sum ?? 0) },
        { label: 'الحالة', value: (item) => String(item.status ?? '—') },
        { label: 'ملاحظات', value: (item) => String(item.notes ?? '—') },
      ]}
    >
      {(purchase, { refresh }) => {
        detailRefreshRef.current = refresh;
        const total = Number(purchase.total ?? purchase.subtotal ?? 0);
        const paid = Number(purchase.paid ?? 0);
        const remaining = purchaseRemainingAmount(purchase as Parameters<typeof purchaseRemainingAmount>[0]);
        const items = Array.isArray(purchase.items) ? purchase.items : [];
        const supplierId = Number((purchase.supplier as { id?: number } | undefined)?.id ?? purchase.supplier_id ?? 0);
        const canDelete = returnItems.length === 0 && paid <= 0.0001 && paymentActivity.length === 0;

        return (
          <>
            <DocumentHeader
              title={String(purchase.invoice_number ?? purchase.reference_no ?? `شراء #${id}`)}
              subtitle={String((purchase.supplier as { name?: string } | undefined)?.name ?? purchase.supplier_name ?? 'مورد')}
              meta={purchase.purchase_date ? calendarDateText(String(purchase.purchase_date)) : dateText(String(purchase.created_at ?? ''))}
              statusLabel={String(purchase.status ?? '—')}
              amount={total}
              currency="ج.م"
            />
            <QuickActionBar
              actions={[
                { id: 'edit', label: 'تعديل', icon: 'pencil', onPress: () => navigation.navigate('EditPurchase', { id }) },
                ...(remaining > 0.01
                  ? [{ id: 'pay', label: 'تسجيل دفعة', icon: 'wallet' as const, onPress: () => setPayOpen(true), tone: 'accent' as const }]
                  : []),
                ...(remaining > 0.01 && supplierId > 0
                  ? [{ id: 'credit', label: 'رصيد المورد', icon: 'credit-card' as const, onPress: () => void openCreditModal(supplierId, remaining) }]
                  : []),
                { id: 'return', label: 'مرتجع', icon: 'arrow-u-up-left', onPress: () => navigation.navigate('CreatePurchaseReturn', { purchaseId: id }) },
                ...(canDelete
                  ? [{ id: 'delete', label: 'حذف', icon: 'trash' as const, onPress: () => setDeleteOpen(true), tone: 'danger' as const }]
                  : []),
              ]}
            />

            <MadarSection title="الملخص المالي">
              <View style={styles.metricRow}>
                <MetricBlock label="المدفوع" value={money(paid)} level="C" tone="positive" style={styles.metric} />
                <MetricBlock
                  label="المتبقي"
                  value={money(remaining)}
                  level="C"
                  tone={remaining > 0.01 ? 'negative' : 'neutral'}
                  style={styles.metric}
                />
              </View>
            </MadarSection>

            <MadarSection title="الأصناف">
              <MadarSurface padded={false}>
                {items.length === 0 ? (
                  <Text style={{ ...textStart, padding: spacing.md }}>لا توجد أصناف</Text>
                ) : (
                  items.map((item: Record<string, unknown>, index: number) => (
                    <FinancialRow
                      key={String(item.id ?? index)}
                      primary={String((item.product as { name?: string } | undefined)?.name ?? item.product_name ?? 'صنف')}
                      secondary={[
                        `الكمية: ${numberText(item.quantity)}${(item.unit as { name?: string } | undefined)?.name ? ` ${(item.unit as { name?: string }).name}` : ''}`,
                        item.batch_number ? `تشغيلة ${String(item.batch_number)}` : null,
                        item.expiry_date ? `صلاحية ${String(item.expiry_date)}` : null,
                      ].filter(Boolean).join(' · ')}
                      amount={Number(item.cost_price ?? item.unit_price ?? 0) * Number(item.quantity ?? 1)}
                      currency="ج.م"
                      showDivider={index < items.length - 1}
                    />
                  ))
                )}
              </MadarSurface>
            </MadarSection>

            <MadarSection title={`سجل الدفعات (${paymentActivity.length})`}>
              <MadarSurface padded={false}>
                {paymentActivity.length === 0 ? (
                  <Text style={{ ...textStart, padding: spacing.md }}>لا توجد دفعات مسجلة</Text>
                ) : (
                  paymentActivity.map((event, idx) => {
                    const isReversed = Boolean(event.is_reversed);
                    const isReversal = String(event.economic_type ?? event.payment_type ?? '').includes('reversal');
                    const canRevRow = canReverse && !isReversed && !isReversal;
                    return (
                      <View
                        key={String(event.id ?? idx)}
                        style={{
                          ...flexRow,
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: spacing.sm,
                          paddingEnd: canRevRow ? spacing.md : 0,
                        }}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <AppListItem
                            title={`${String(event.label_ar ?? event.payment_type_label ?? event.payment_type ?? 'دفعة')} · ${money(event.amount ?? 0)}`}
                            subtitle={[
                              event.payment_date ? calendarDateText(String(event.payment_date)) : dateText(String(event.date ?? '')),
                              isReversed ? 'معكوسة' : null,
                              event.notes ? String(event.notes) : null,
                            ].filter(Boolean).join(' · ')}
                          />
                        </View>
                        {canRevRow ? (
                          <AppButton
                            title="عكس"
                            size="sm"
                            variant="outline"
                            onPress={() => {
                              setReverseReason('');
                              setReverseTarget(event);
                            }}
                          />
                        ) : null}
                      </View>
                    );
                  })
                )}
              </MadarSurface>
            </MadarSection>

            <MadarSection title="مرتجعات الشراء">
              <MadarSurface padded={false}>
                {returnItems.length === 0 ? (
                  <Text style={{ ...textStart, padding: spacing.md }}>لا توجد مرتجعات</Text>
                ) : (
                  returnItems.map((item, index) => (
                    <AppListItem
                      key={String(item.id ?? index)}
                      title={String(item.reference_no ?? item.id)}
                      subtitle={dateText(String(item.created_at ?? ''))}
                      meta={money(item.total ?? 0)}
                      onPress={() => navigation.navigate('PurchaseReturnDetail', { id: Number(item.id) })}
                    />
                  ))
                )}
              </MadarSurface>
              <AppButton title="كل المرتجعات" variant="ghost" size="sm" onPress={() => navigation.navigate('PurchaseReturnsList')} />
            </MadarSection>

            <AppBottomSheet visible={payOpen} onClose={() => setPayOpen(false)} title="دفعة على الفاتورة">
              <View style={{ gap: spacing.md }}>
                <AppInput label="المبلغ" keyboardType="decimal-pad" value={payAmount} onChangeText={setPayAmount} />
                <AppSelect label="حساب الدفع" value={paymentAccountId} options={paymentAccountOptions} onChange={setPaymentAccountId} />
                <AppButton title="تسجيل" disabled={!payAmount || Number(payAmount) <= 0 || !paymentAccountId} onPress={() => setPayConfirm(true)} />
              </View>
            </AppBottomSheet>

            <AppBottomSheet visible={creditOpen} onClose={() => setCreditOpen(false)} title="تطبيق رصيد المورد الدائن">
              <View style={{ gap: spacing.md }}>
                <AppBanner tone="info" message={`الرصيد الدائن المتاح للمورد: ${money(availableCredit)}`} />
                <AppInput label="المبلغ المراد تخصيصه" keyboardType="decimal-pad" value={creditAmount} onChangeText={setCreditAmount} />
                <AppInput label="ملاحظات" value={creditNotes} onChangeText={setCreditNotes} />
                <AppButton
                  title="تطبيق الرصيد"
                  loading={creditSubmitting}
                  disabled={!creditAmount || Number(creditAmount) <= 0}
                  onPress={() => void applySupplierCredit(refresh)}
                />
              </View>
            </AppBottomSheet>

            <AppBottomSheet visible={Boolean(reverseTarget)} onClose={() => !reverseSubmitting && setReverseTarget(null)} title="عكس دفعة المورد">
              <View style={{ gap: spacing.md }}>
                <Text style={{ ...textStart }}>
                  {`سيتم عكس مبلغ ${money(reverseTarget?.amount ?? 0)}. لا يمكن التراجع بعد التنفيذ.`}
                </Text>
                <AppInput label="سبب العكس *" value={reverseReason} onChangeText={setReverseReason} multiline />
                <AppButton
                  title="تأكيد العكس"
                  variant="danger"
                  loading={reverseSubmitting}
                  onPress={() => void submitReversePayment(refresh)}
                />
              </View>
            </AppBottomSheet>

            <ConfirmDialog
              visible={payConfirm}
              title="تأكيد الدفعة"
              message={money(Number(payAmount) || 0)}
              confirmLabel="تسجيل"
              loading={paySubmitting}
              onCancel={() => setPayConfirm(false)}
              onConfirm={() => void recordPayment(refresh)}
            />

            <ConfirmDialog
              visible={deleteOpen}
              title="حذف فاتورة الشراء"
              message="سيتم حذف الفاتورة وإلغاء أثرها المخزني. لا يمكن الحذف إذا كانت هناك دفعات أو مرتجعات."
              confirmLabel="حذف الفاتورة"
              tone="danger"
              loading={deleting}
              onCancel={() => setDeleteOpen(false)}
              onConfirm={() => {
                setDeleteOpen(false);
                setDeleting(true);
                void purchasesAPI
                  .delete(id)
                  .then(() => {
                    deletedRef.current = true;
                    toast.success('تم حذف فاتورة الشراء');
                    if (embedded) onBack?.();
                    else navigation.goBack();
                  })
                  .catch((err) => {
                    setDeleting(false);
                    toast.error(normalizeApiError(err).message);
                  });
              }}
            />
          </>
        );
      }}
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  metricRow: {
    ...flexRow,
    gap: spacing.sm,
  },
  metric: {
    flex: 1,
  },
});

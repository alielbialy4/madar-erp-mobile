import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { textStart, flexRow } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { purchasesAPI, purchaseReturnsAPI } from '@/api/purchases';
import { supplierPaymentsAPI } from '@/api/supplierPayments';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { AppButton, AppDatePicker, AppInput, AppSelect, AppSwitch } from '@/components/ui';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { DenseRow, DocumentHeader, MadarSection, MadarSurface, MetricBlock, QuickActionBar, FinancialRow } from '@/components/madar';
import { ConfirmDialog, AppErrorState, AppBanner, useToast } from '@/components/feedback';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { useAsyncResource } from '@/hooks/useAsyncResource';
import { usePermissions } from '@/hooks/usePermissions';
import { hasFeature } from '@/utils/permissions';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { canCreateSupplierPayment, canReverseSupplierPayment } from '@/utils/supplierPaymentPermissions';
import { buildSupplierPaymentReversePayload } from '@/utils/supplierPaymentPayload';
import { resolvePurchaseDisplayBadge } from '@/utils/supplierPaymentLabels';
import { extractArray, extractData } from '@/utils/data';
import { calendarDateText, dateText, money, normalizeCurrencyLabel, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { todayLocalDateString } from '@/utils/dateLocal';
import { createUuid } from '@/utils/uuid';
import { spacing } from '@/constants/spacing';
import { purchaseRemainingAmount } from '@/utils/supplierPurchaseFinancials';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { isCashDrawerPaymentSource, registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';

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

const PURCHASE_TIMELINE_EVENT_LABELS: Record<string, string> = {
  purchase_created: 'إنشاء فاتورة الشراء',
  purchase_metadata_updated: 'تحديث بيانات المستند',
  field_changes: 'تعديل حقول المستند',
  purchase_payment: 'تسجيل دفعة',
  supplier_payment: 'دفعة مورد',
  credit_allocation: 'تخصيص رصيد دائن',
  balance_settlement: 'تسوية رصيد',
  payment_reversal: 'عكس دفعة',
  purchase_return_created: 'إنشاء مرتجع شراء',
};

const PURCHASE_AUDIT_FIELD_LABELS: Record<string, string> = {
  purchase_date: 'تاريخ الشراء',
  invoice_number: 'رقم فاتورة المورد',
  notes: 'الملاحظات',
};

function formatTimelineEventLabel(type: unknown): string {
  const key = String(type ?? '').trim();
  return PURCHASE_TIMELINE_EVENT_LABELS[key] ?? (key || 'حدث');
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
  const { can } = usePermissions();
  const user = useAuthStore((s) => s.user);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const activeBranchId = activeBranch?.id;
  const currencyLabel = normalizeCurrencyLabel(
    (activeBranch?.settings as Record<string, unknown> | null | undefined)?.currency as string | undefined,
  );
  const hasPurchasesFeature = hasFeature(user, 'purchases');
  const canManagePurchases = can(['manage_purchases']) && hasPurchasesFeature;
  const canCreateReturn = can(['manage_purchases']) && hasPurchasesFeature;
  const canPay = canCreateSupplierPayment(user);
  const canReverse = canReverseSupplierPayment(user);

  const loadPurchase = useCallback(() => purchasesAPI.getById(id), [id]);
  const loadReturns = useCallback(() => purchaseReturnsAPI.getByPurchase(id), [id]);
  const loadPayments = useCallback(() => purchasesAPI.getPayments(id), [id]);
  const loadTimeline = useCallback(() => purchasesAPI.getTimeline(id), [id]);

  const returns = useAsyncResource<Record<string, unknown>[]>(loadReturns);
  const paymentsRes = useAsyncResource<unknown>(loadPayments);
  const timelineRes = useAsyncResource<unknown>(loadTimeline);
  const returnItems = extractArray<Record<string, unknown>>(returns.data);
  const paymentsPayload = (extractData<Record<string, unknown>>(paymentsRes.data as any) ??
    (paymentsRes.data as Record<string, unknown> | null)) ?? null;
  const paymentActivity = Array.isArray(paymentsPayload?.payment_activity)
    ? (paymentsPayload!.payment_activity as Record<string, unknown>[])
    : [];
  const activitySummary =
    paymentsPayload?.activity_summary && typeof paymentsPayload.activity_summary === 'object'
      ? (paymentsPayload.activity_summary as Record<string, unknown>)
      : null;
  const timelinePayload = (extractData<Record<string, unknown>>(timelineRes.data as any) ??
    (timelineRes.data as Record<string, unknown> | null)) ?? null;
  const timelineEvents = Array.isArray(timelinePayload?.events)
    ? (timelinePayload!.events as Record<string, unknown>[])
    : [];

  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayLocalDateString);
  const [payReferenceNo, setPayReferenceNo] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payBranchId, setPayBranchId] = useState<string | undefined>(activeBranchId ?? undefined);
  const [paymentSources, setPaymentSources] = useState<PaymentSource[]>([]);
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [payDrawerSessionId, setPayDrawerSessionId] = useState('');
  const [payDrawerSession, setPayDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [payDrawerBlocked, setPayDrawerBlocked] = useState(false);
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [payConfirm, setPayConfirm] = useState(false);
  const payClientUuidRef = useRef<string | null>(null);

  const [creditOpen, setCreditOpen] = useState(false);
  const [creditAmount, setCreditAmount] = useState('');
  const [creditDate, setCreditDate] = useState(todayLocalDateString);
  const [creditNotes, setCreditNotes] = useState('');
  const [creditSubmitting, setCreditSubmitting] = useState(false);
  const [availableCredit, setAvailableCredit] = useState(0);
  const creditClientUuidRef = useRef<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [reverseTarget, setReverseTarget] = useState<Record<string, unknown> | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseConfirm, setReverseConfirm] = useState(false);
  const [reverseNeedsCashReturn, setReverseNeedsCashReturn] = useState(false);
  const [reverseCashReturned, setReverseCashReturned] = useState(false);
  const [reverseCashReturnRef, setReverseCashReturnRef] = useState('');
  const [reverseError, setReverseError] = useState<string | null>(null);
  const [reverseSubmitting, setReverseSubmitting] = useState(false);
  const reverseClientUuidRef = useRef<string | null>(null);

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
      void timelineRes.refresh();
    }, [returns.refresh, paymentsRes.refresh, timelineRes.refresh]),
  );

  useEffect(() => {
    let cancelled = false;
    financialAccountsAPI
      .paymentSources({
        operation: 'purchase_payment',
        branch_id: payBranchId,
        include_unavailable: true,
      })
      .then((response) => {
        if (!cancelled) {
          const list = extractArray<PaymentSource>(response);
          setPaymentSources(list);
          const available = list.filter((s) => s.is_available !== false);
          setPaymentAccountId((prev) => {
            if (prev && available.some((s) => String(s.id) === prev)) return prev;
            const preferred = available.find((s) => s.is_default) ?? available[0];
            return preferred?.id ? String(preferred.id) : '';
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPaymentSources([]);
          setPaymentAccountId('');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [payBranchId]);

  const availablePaymentSources = paymentSources.filter((source) => source.is_available !== false);
  const paymentAccountOptions = availablePaymentSources.map((source) => ({
    label: [source.name, source.provider_name, source.masked_identifier].filter(Boolean).join(' · '),
    value: String(source.id),
  }));

  const openPayModal = (remaining: number, branchId?: string) => {
    if (branchId && branchId !== payBranchId) setPayBranchId(branchId);
    setPayAmount(remaining > 0 ? String(Number(remaining.toFixed(2))) : '');
    setPayDate(todayLocalDateString());
    setPayReferenceNo('');
    setPayNotes('');
    setPayDrawerSessionId('');
    setPayDrawerSession(null);
    setPayDrawerBlocked(false);
    payClientUuidRef.current = null;
    setPayOpen(true);
  };

  const recordPayment = async (refresh: () => void, remaining: number) => {
    setPayConfirm(false);
    const val = Number(payAmount);
    if (!Number.isFinite(val) || val <= 0) {
      toast.error('أدخل مبلغاً صالحاً');
      return;
    }
    if (val > remaining + 0.01) {
      toast.error('المبلغ يتجاوز المتبقي على الفاتورة');
      return;
    }
    const paymentSource = availablePaymentSources.find((source) => String(source.id) === paymentAccountId);
    const usesDrawer = isCashDrawerPaymentSource(paymentSource);
    if (usesDrawer && payDrawerBlocked) {
      toast.error('اختر جلسة درج مفتوحة للصرف من درج النقدية');
      return;
    }
    if (!payClientUuidRef.current) payClientUuidRef.current = createUuid();
    setPaySubmitting(true);
    try {
      const sessionFields = usesDrawer ? await registerMoneyContextFromSession(payDrawerSession) : {};
      await purchasesAPI.addPayment(id, {
        client_uuid: payClientUuidRef.current,
        amount: val,
        payment_date: payDate || todayLocalDateString(),
        financial_account_id: paymentAccountId || undefined,
        payment_method: paymentSource?.payment_method ?? undefined,
        payment_branch_id: paymentSource?.branch_id ?? payBranchId ?? undefined,
        vault_id: paymentSource?.payment_method === 'cash' ? paymentSource.linked_vault_id ?? undefined : undefined,
        ...(payReferenceNo.trim() ? { reference_no: payReferenceNo.trim() } : {}),
        ...(payNotes.trim() ? { notes: payNotes.trim() } : {}),
        ...sessionFields,
      });
      payClientUuidRef.current = null;
      toast.success('تم تسجيل الدفعة');
      setPayOpen(false);
      setPayAmount('');
      setPayReferenceNo('');
      setPayNotes('');
      refresh();
      paymentsRes.refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setPaySubmitting(false);
    }
  };

  const applySupplierCredit = async (refresh: () => void, remaining: number) => {
    const val = Number(creditAmount);
    if (!Number.isFinite(val) || val <= 0) {
      toast.error('أدخل مبلغاً صالحاً');
      return;
    }
    if (val > availableCredit + 0.0001) {
      toast.error('المبلغ أكبر من الرصيد الدائن المتاح للمورد');
      return;
    }
    if (val > remaining + 0.01) {
      toast.error('المبلغ يتجاوز المتبقي على الفاتورة');
      return;
    }
    if (!creditClientUuidRef.current) creditClientUuidRef.current = createUuid();
    setCreditSubmitting(true);
    try {
      await supplierPaymentsAPI.applyPurchaseCredit(id, {
        client_uuid: creditClientUuidRef.current,
        amount: val,
        allocated_at: creditDate || todayLocalDateString(),
        notes: creditNotes.trim() || undefined,
      });
      creditClientUuidRef.current = null;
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
    const isLegacyPayment =
      reverseTarget.source_table === 'payments' ||
      (reverseTarget.source_table !== 'supplier_payments' &&
        !reverseTarget.supplier_payment_id &&
        Boolean(reverseTarget.purchase_payment_id));
    const cashReq = !isLegacyPayment && (Boolean(reverseTarget.cash_return_required) || reverseNeedsCashReturn);
    const built = buildSupplierPaymentReversePayload({
      reason: reverseReason,
      clientUuid: reverseClientUuidRef.current ?? (reverseClientUuidRef.current = createUuid()),
      cashReturnRequired: cashReq,
      cashReturned: reverseCashReturned,
      cashReturnReference: reverseCashReturnRef,
    });
    if (!built.ok) {
      const msg =
        built.error === 'cash_return_required'
          ? 'يجب تأكيد استرداد النقدية للخزنة قبل عكس هذه الدفعة'
          : 'سبب العكس مطلوب (٣ أحرف على الأقل)';
      setReverseError(msg);
      toast.error(msg);
      return;
    }
    if (!reverseConfirm) {
      setReverseError(null);
      setReverseConfirm(true);
      return;
    }
    setReverseSubmitting(true);
    setReverseError(null);
    try {
      if (isLegacyPayment) {
        const legacyPaymentId = reverseTarget.source_id ?? reverseTarget.purchase_payment_id ?? reverseTarget.id;
        await purchasesAPI.reverseLegacyPayment(id, String(legacyPaymentId), {
          reason: built.payload.reason,
          client_uuid: built.payload.client_uuid,
        });
      } else {
        const supplierPaymentId = reverseTarget.source_id ?? reverseTarget.supplier_payment_id ?? reverseTarget.id;
        await supplierPaymentsAPI.reverse(String(supplierPaymentId), built.payload);
      }
      reverseClientUuidRef.current = null;
      toast.success('تم عكس الدفعة');
      setReverseTarget(null);
      setReverseConfirm(false);
      setReverseNeedsCashReturn(false);
      setReverseCashReturned(false);
      setReverseCashReturnRef('');
      setReverseReason('');
      refresh();
      paymentsRes.refresh();
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.code === 'cash_return_required' || String(normalized.message).includes('cash_return')) {
        setReverseNeedsCashReturn(true);
        setReverseConfirm(false);
      }
      setReverseError(normalized.message);
      toast.error(normalized.message);
    } finally {
      setReverseSubmitting(false);
    }
  };

  const openCreditModal = async (supplierId: number, remaining: number, branchId?: string) => {
    try {
      const res = await supplierPaymentsAPI.getAvailableCredit(
        supplierId,
        branchId ? { branch_id: branchId } : undefined,
      );
      const data = ((res as Record<string, unknown>).data ?? res) as Record<string, unknown>;
      const avail = Number(data?.available_credit ?? 0);
      setAvailableCredit(avail);
      const suggested = Math.min(avail, remaining);
      setCreditAmount(suggested > 0 ? String(Number(suggested.toFixed(2))) : '');
      setCreditDate(todayLocalDateString());
      setCreditNotes('');
      creditClientUuidRef.current = null;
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
        { label: 'إجمالي المطبق على الفاتورة', value: (item) => money(item.applied_amount ?? item.paid ?? 0) },
        { label: 'مرتجعات مكتملة', value: (item) => money(item.completed_returns_sum ?? 0) },
        {
          label: 'رصيد المورد',
          value: (item) =>
            item.supplier_balance != null
              ? money(item.supplier_balance)
              : (item.supplier as Record<string, unknown> | undefined)?.balance != null
                ? money((item.supplier as Record<string, unknown>).balance)
                : '—',
        },
        {
          label: 'الرصيد الدائن المتاح للمورد',
          value: (item) => (item.supplier_available_credit != null ? money(item.supplier_available_credit) : '—'),
        },
        { label: 'أنشئ بواسطة', value: (item) => String((item.user as { name?: string } | undefined)?.name ?? item.created_by_name ?? '—') },
        { label: 'آخر تحديث بواسطة', value: (item) => String((item.updated_by_user as { name?: string } | undefined)?.name ?? (item.updater as { name?: string } | undefined)?.name ?? '—') },
        { label: 'الحالة', value: (item) => resolvePurchaseDisplayBadge(item).label },
        { label: 'ملاحظات', value: (item) => String(item.notes ?? '—') },
      ]}
    >
      {(purchase, { refresh }) => {
        detailRefreshRef.current = refresh;
        const total = Number(purchase.total ?? purchase.subtotal ?? 0);
        const paid = Number(purchase.paid ?? 0);
        const remaining = purchaseRemainingAmount(purchase as Parameters<typeof purchaseRemainingAmount>[0]);
        const items = Array.isArray(purchase.items) ? purchase.items : [];
        const supplierObj = purchase.supplier as { id?: number; name?: string } | undefined;
        const supplierId = Number(supplierObj?.id ?? purchase.supplier_id ?? 0);
        const supplierName = String(supplierObj?.name ?? purchase.supplier_name ?? 'مورد');
        const purchaseBranchId =
          String((purchase.branch as { id?: string } | undefined)?.id ?? purchase.branch_id ?? activeBranchId ?? '') ||
          undefined;
        if (purchaseBranchId && purchaseBranchId !== payBranchId) {
          setTimeout(() => setPayBranchId(purchaseBranchId), 0);
        }
        const canDelete = canManagePurchases && returnItems.length === 0 && paid <= 0.0001 && paymentActivity.length === 0;

        return (
          <>
            <DocumentHeader
              title={String(purchase.invoice_number ?? purchase.reference_no ?? `شراء #${id}`)}
              subtitle={supplierName}
              meta={purchase.purchase_date ? calendarDateText(String(purchase.purchase_date)) : dateText(String(purchase.created_at ?? ''))}
              statusLabel={resolvePurchaseDisplayBadge(purchase).label}
              amount={total}
              currency={currencyLabel}
            />
            <QuickActionBar
              actions={[
                ...(canManagePurchases
                  ? [{ id: 'edit', label: 'تعديل', icon: 'pencil' as const, onPress: () => navigation.navigate('EditPurchase', { id }) }]
                  : []),
                ...(canPay && remaining > 0.01
                  ? [{ id: 'pay', label: 'تسجيل دفعة', icon: 'wallet' as const, onPress: () => openPayModal(remaining, purchaseBranchId), tone: 'accent' as const }]
                  : []),
                ...(canPay && remaining > 0.01 && supplierId > 0
                  ? [{ id: 'credit', label: 'رصيد المورد', icon: 'credit-card' as const, onPress: () => void openCreditModal(supplierId, remaining, purchaseBranchId) }]
                  : []),
                ...(canCreateReturn && String(purchase.status ?? '') !== 'returned'
                  ? [{ id: 'return', label: 'مرتجع', icon: 'arrow-u-up-left' as const, onPress: () => navigation.navigate('CreatePurchaseReturn', { purchaseId: id }) }]
                  : []),
                ...(supplierId > 0
                  ? [{ id: 'statement', label: 'كشف المورد', icon: 'receipt' as const, onPress: () => navigation.navigate('SupplierStatement', { id: supplierId, name: supplierName }) }]
                  : []),
                {
                  id: 'movements',
                  label: 'حركات المخزون',
                  icon: 'arrows-left-right' as const,
                  onPress: () =>
                    navigation.navigate('InventoryList', {
                      preset: 'movements',
                      reference_type: 'purchase',
                      reference_id: String(id),
                    }),
                },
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
              {(() => {
                const breakdown =
                  (purchase.applied_breakdown as Record<string, unknown> | undefined) ?? activitySummary;
                if (!breakdown) return null;
                const cashPaid = Number(breakdown.money_paid_amount ?? 0);
                const creditAlloc = Number(breakdown.credit_allocated_amount ?? 0);
                const balSettled = Number(breakdown.balance_settled_amount ?? 0);
                const revAmt = Number(breakdown.reversal_amount ?? activitySummary?.reversal_amount ?? 0);
                return (
                  <MadarSurface padded={false}>
                    <FinancialRow primary="نقدي / بنكي مسدد" amount={cashPaid} currency={currencyLabel} />
                    <FinancialRow
                      primary="رصيد دائن مخصّص"
                      amount={creditAlloc}
                      currency={currencyLabel}
                      showDivider={balSettled > 0 || revAmt > 0}
                    />
                    {balSettled > 0 ? (
                      <FinancialRow
                        primary="تسويات غير نقدية"
                        amount={balSettled}
                        currency={currencyLabel}
                        showDivider={revAmt > 0}
                      />
                    ) : null}
                    {revAmt > 0 ? (
                      <FinancialRow
                        primary="إجمالي الحركات المعكوسة"
                        amount={revAmt}
                        currency={currencyLabel}
                        showDivider={false}
                      />
                    ) : null}
                  </MadarSurface>
                );
              })()}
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
                      currency={currencyLabel}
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
                      <DenseRow
                        key={String(event.id ?? idx)}
                        primary={`${String(event.label_ar ?? event.payment_type_label ?? event.payment_type ?? 'دفعة')} · ${money(event.amount ?? 0)}`}
                        secondary={[
                          event.payment_date ? calendarDateText(String(event.payment_date)) : dateText(String(event.date ?? '')),
                          isReversed ? 'معكوسة' : null,
                          event.notes ? String(event.notes) : null,
                        ].filter(Boolean).join(' · ')}
                        showDivider={idx < paymentActivity.length - 1}
                        trailing={
                          canRevRow ? (
                            <AppButton
                              title="عكس"
                              size="sm"
                              variant="secondary"
                              onPress={() => {
                                reverseClientUuidRef.current = null;
                                setReverseReason('');
                                setReverseConfirm(false);
                                setReverseNeedsCashReturn(Boolean(event.cash_return_required));
                                setReverseCashReturned(false);
                                setReverseCashReturnRef('');
                                setReverseError(null);
                                setReverseTarget(event);
                              }}
                            />
                          ) : undefined
                        }
                      />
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
                    <FinancialRow
                      key={String(item.id ?? index)}
                      primary={String(item.reference_no ?? item.id)}
                      secondary={dateText(String(item.created_at ?? ''))}
                      amount={Number(item.total ?? 0)}
                      currency={currencyLabel}
                      showDivider={index < returnItems.length - 1}
                      onPress={() => navigation.navigate('PurchaseReturnDetail', { id: Number(item.id) })}
                    />
                  ))
                )}
              </MadarSurface>
              <AppButton title="كل المرتجعات" variant="ghost" size="sm" onPress={() => navigation.navigate('PurchaseReturnsList')} />
            </MadarSection>

            <MadarSection title={`السجل الزمني (${timelineEvents.length})`}>
              <MadarSurface padded={false}>
                {timelineEvents.length === 0 ? (
                  <Text style={{ ...textStart, padding: spacing.md }}>لا توجد أحداث مسجلة بعد</Text>
                ) : (
                  timelineEvents.map((ev, idx) => {
                    const evPayload =
                      ev.payload && typeof ev.payload === 'object'
                        ? (ev.payload as Record<string, unknown>)
                        : null;
                    const changes = Array.isArray(evPayload?.changes)
                      ? (evPayload!.changes as Record<string, unknown>[])
                      : [];
                    const actorName = String(
                      (ev.user as { name?: string } | undefined)?.name ?? ev.actor_name ?? '',
                    ).trim();
                    const detailParts = [
                      ev.at ? dateText(String(ev.at)) : null,
                      actorName || null,
                      evPayload?.amount != null ? `المبلغ: ${money(evPayload.amount)}` : null,
                      evPayload?.purchase_return_id != null
                        ? `مرتجع #${String(evPayload.purchase_return_id)} (${money(evPayload.total ?? 0)})`
                        : null,
                      ...changes.map((ch) => {
                        const fName = String(ch.field ?? '');
                        const label = PURCHASE_AUDIT_FIELD_LABELS[fName] ?? fName;
                        const oldVal = ch.old == null || ch.old === '' ? '—' : String(ch.old);
                        const newVal = ch.new == null || ch.new === '' ? '—' : String(ch.new);
                        return `${label}: ${oldVal} ← ${newVal}`;
                      }),
                    ].filter(Boolean);
                    return (
                      <DenseRow
                        key={`${String(ev.type ?? 'ev')}-${idx}`}
                        primary={formatTimelineEventLabel(ev.type ?? ev.title)}
                        secondary={detailParts.join(' · ') || undefined}
                        showDivider={idx < timelineEvents.length - 1}
                      />
                    );
                  })
                )}
              </MadarSurface>
            </MadarSection>

            <AppBottomSheet visible={payOpen} onClose={() => !paySubmitting && setPayOpen(false)} title="دفعة على الفاتورة">
              <View style={{ gap: spacing.md }}>
                <AppBanner tone="info" message={`المتبقي على الفاتورة: ${money(remaining)}`} />
                <AppInput label="المبلغ" keyboardType="decimal-pad" value={payAmount} onChangeText={setPayAmount} />
                <AppDatePicker label="تاريخ الدفع" value={payDate} onChange={setPayDate} />
                <AppSelect label="حساب الدفع" value={paymentAccountId} options={paymentAccountOptions} onChange={setPaymentAccountId} />
                {isCashDrawerPaymentSource(availablePaymentSources.find((s) => String(s.id) === paymentAccountId)) ? (
                  <RegisterDrawerSessionPicker
                    visible={payOpen}
                    required
                    branchId={payBranchId ?? null}
                    value={payDrawerSessionId}
                    onChange={(sid, session) => {
                      setPayDrawerSessionId(sid);
                      setPayDrawerSession(session);
                    }}
                    onAvailabilityChange={({ requiredBlocked }) => setPayDrawerBlocked(requiredBlocked)}
                  />
                ) : null}
                <AppInput label="رقم المرجع (اختياري)" value={payReferenceNo} onChangeText={setPayReferenceNo} />
                <AppInput label="ملاحظات (اختياري)" value={payNotes} onChangeText={setPayNotes} multiline />
                <AppButton
                  title="تسجيل"
                  disabled={!payAmount || Number(payAmount) <= 0 || Number(payAmount) > remaining + 0.01 || !paymentAccountId}
                  onPress={() => setPayConfirm(true)}
                />
              </View>
            </AppBottomSheet>

            <AppBottomSheet visible={creditOpen} onClose={() => !creditSubmitting && setCreditOpen(false)} title="تطبيق رصيد المورد الدائن">
              <View style={{ gap: spacing.md }}>
                <AppBanner tone="info" message={`الرصيد الدائن المتاح للمورد: ${money(availableCredit)} · المتبقي: ${money(remaining)}`} />
                <AppInput label="المبلغ المراد تخصيصه" keyboardType="decimal-pad" value={creditAmount} onChangeText={setCreditAmount} />
                <AppDatePicker label="تاريخ التخصيص" value={creditDate} onChange={setCreditDate} />
                <AppInput label="ملاحظات" value={creditNotes} onChangeText={setCreditNotes} />
                <AppButton
                  title="تطبيق الرصيد"
                  loading={creditSubmitting}
                  disabled={
                    !creditAmount ||
                    Number(creditAmount) <= 0 ||
                    Number(creditAmount) > availableCredit + 0.0001 ||
                    Number(creditAmount) > remaining + 0.01
                  }
                  onPress={() => void applySupplierCredit(refresh, remaining)}
                />
              </View>
            </AppBottomSheet>

            <AppBottomSheet visible={Boolean(reverseTarget)} onClose={() => !reverseSubmitting && setReverseTarget(null)} title="عكس دفعة المورد">
              <View style={{ gap: spacing.md }}>
                <Text style={{ ...textStart }}>
                  {`سيتم عكس مبلغ ${money(reverseTarget?.amount ?? 0)}. لا يمكن التراجع بعد التنفيذ.`}
                </Text>
                <AppInput
                  label="سبب العكس *"
                  value={reverseReason}
                  onChangeText={(v) => {
                    setReverseReason(v);
                    setReverseConfirm(false);
                  }}
                  multiline
                />
                {Boolean(reverseTarget?.cash_return_required) || reverseNeedsCashReturn ? (
                  <>
                    <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
                      <Text style={{ ...textStart, flex: 1 }}>تم استرداد النقدية فعلياً للخزنة</Text>
                      <AppSwitch
                        value={reverseCashReturned}
                        onValueChange={(val) => {
                          setReverseCashReturned(val);
                          setReverseConfirm(false);
                        }}
                      />
                    </View>
                    <AppInput
                      label="مرجع استرداد النقدية (اختياري)"
                      value={reverseCashReturnRef}
                      onChangeText={setReverseCashReturnRef}
                    />
                  </>
                ) : null}
                {reverseError ? <AppBanner tone="danger" message={reverseError} /> : null}
                <AppButton
                  title={reverseConfirm ? 'تأكيد العكس نهائياً' : 'متابعة'}
                  variant={reverseConfirm ? 'danger' : 'primary'}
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
              onConfirm={() => void recordPayment(refresh, remaining)}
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

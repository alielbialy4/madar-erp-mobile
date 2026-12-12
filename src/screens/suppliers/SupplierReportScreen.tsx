import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { suppliersAPI } from '@/api/suppliers';
import { supplierPaymentsAPI } from '@/api/supplierPayments';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppDatePicker, AppIcon, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { DenseRow, FinancialRow, FinancialValue, MadarSection, MadarSurface, MetricBlock, QuickActionBar } from '@/components/madar';
import { AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money, calendarDateText, asText } from '@/utils/format';
import { completeIdempotencyAttempt, idempotencyKeyForAttempt, resolveIdempotencyAttemptAfterError } from '@/utils/idempotencyAttempt';
import { getCurrentBalanceInterpretation } from '@/utils/supplierBalanceLabels';
import { purchaseStatusLabel, supplierPaymentMethodLabel, supplierVoucherTypeLabel } from '@/utils/supplierPaymentLabels';
import { todayLocalDateString } from '@/utils/dateLocal';
import { parsePositiveMoneyInput, purchaseRemainingAmount } from '@/utils/supplierPurchaseFinancials';
import { FormError } from '@/components/forms';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { canCreateSupplierPayment } from '@/utils/supplierPaymentPermissions';
import { statusTone } from '@/utils/statusTone';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { isCashDrawerPaymentSource, registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';

type SheetMode = 'vault' | 'purchase_pay' | 'credit' | null;

export function SupplierReportScreen({ route, navigation }: { route: any; navigation: any }) {
  const rawId = route.params?.id;
  if (!rawId) {
    return (
      <AppScreen title="خطأ" onBack={navigation.goBack}>
        <AppErrorState message="معرّف المورد مفقود" onRetry={navigation.goBack} />
      </AppScreen>
    );
  }
  return <SupplierReport id={Number(rawId)} name={route.params?.name} navigation={navigation} />;
}

function SupplierReport({ id, name, navigation }: { id: number; name?: string; navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canPay = canCreateSupplierPayment(user);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [supplier, setSupplier] = useState<Record<string, unknown> | null>(null);
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [purchases, setPurchases] = useState<Record<string, unknown>[]>([]);
  const [payments, setPayments] = useState<Record<string, unknown>[]>([]);
  const [purchasesPage, setPurchasesPage] = useState(1);
  const [purchasesLastPage, setPurchasesLastPage] = useState(1);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [paymentsLastPage, setPaymentsLastPage] = useState(1);

  const [sheetMode, setSheetMode] = useState<SheetMode>(null);
  const [selectedPurchase, setSelectedPurchase] = useState<Record<string, unknown> | null>(null);
  const [amount, setAmount] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState<string | null>(null);
  const [paymentSources, setPaymentSources] = useState<PaymentSource[]>([]);
  const [paymentDate, setPaymentDate] = useState(() => todayLocalDateString());
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [availableCredit, setAvailableCredit] = useState(0);
  const [drawerSessionId, setDrawerSessionId] = useState('');
  const [drawerSession, setDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerBlocked, setDrawerBlocked] = useState(false);
  const mutationIdempotencyKeyRef = useRef<string | null>(null);

  const loadReport = useCallback(async (nextPurchasesPage = 1, nextPaymentsPage = 1) => {
    setLoading(true);
    setError(null);
    try {
      const res = await suppliersAPI.report(id, {
        per_page: 50,
        page: nextPurchasesPage,
        payments_per_page: 50,
        payments_page: nextPaymentsPage,
      });
      const data = (extractData(res) ?? res) as Record<string, unknown>;
      setSupplier((data.supplier as Record<string, unknown>) ?? null);
      setSummary((data.summary as Record<string, unknown>) ?? null);
      const nextPurchases = Array.isArray(data.purchases) ? (data.purchases as Record<string, unknown>[]) : [];
      const nextPayments = Array.isArray(data.payments) ? (data.payments as Record<string, unknown>[]) : [];
      setPurchases((prev) => (nextPurchasesPage > 1 ? [...prev, ...nextPurchases] : nextPurchases));
      setPayments((prev) => (nextPaymentsPage > 1 ? [...prev, ...nextPayments] : nextPayments));
      const pPag = (data.pagination ?? data.purchases_pagination ?? {}) as Record<string, unknown>;
      const payPag = (data.payments_pagination ?? {}) as Record<string, unknown>;
      setPurchasesPage(Number(pPag.current_page ?? nextPurchasesPage));
      setPurchasesLastPage(Number(pPag.last_page ?? 1));
      setPaymentsPage(Number(payPag.current_page ?? nextPaymentsPage));
      setPaymentsLastPage(Number(payPag.last_page ?? 1));
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const currentBalance = Number(summary?.current_balance ?? summary?.total_balance ?? 0);

  const openSheet = async (mode: SheetMode, purchase?: Record<string, unknown>) => {
    setSheetMode(mode);
    setSelectedPurchase(purchase ?? null);
    setSheetError(null);
    setPaymentDate(todayLocalDateString());
    setReferenceNo('');
    setNotes('');
    const remaining = purchase ? purchaseRemainingAmount(purchase) : null;
    setAmount(remaining && remaining > 0 ? String(remaining.toFixed(2)) : '');
    setPaymentAccountId(null);
    setPaymentSources([]);
    setDrawerSessionId('');
    setDrawerSession(null);
    setDrawerBlocked(false);

    if (mode === 'vault' || mode === 'purchase_pay') {
      try {
        const branchId = purchase?.branch_id ? String(purchase.branch_id) : undefined;
        const response = await financialAccountsAPI.paymentSources({
          operation: mode === 'purchase_pay' ? 'purchase_payment' : 'supplier_payment',
          ...(branchId ? { branch_id: branchId } : {}),
          ...(remaining && remaining > 0 ? { amount: remaining } : {}),
          include_unavailable: true,
        });
        const rows = (response.data ?? []).filter((source) => source.is_available !== false);
        setPaymentSources(rows);
        if (rows[0]?.id) setPaymentAccountId(String(rows.find((source) => source.is_default)?.id ?? rows[0].id));
      } catch {
        setPaymentSources([]);
      }
    }

    if (mode === 'credit') {
      try {
        const branchId = purchase?.branch_id ? String(purchase.branch_id) : undefined;
        const res = await supplierPaymentsAPI.getAvailableCredit(id, branchId ? { branch_id: branchId } : undefined);
        const row = extractData(res) as Record<string, unknown> | undefined;
        setAvailableCredit(Number(row?.available_credit ?? 0));
      } catch {
        setAvailableCredit(Number(summary?.available_credit ?? 0));
      }
    }
  };

  const submitSheet = async () => {
    const num = parsePositiveMoneyInput(amount);
    if (num == null) {
      setSheetError('أدخل مبلغاً موجباً صحيحاً');
      return;
    }
    const maxRemaining = selectedPurchase ? purchaseRemainingAmount(selectedPurchase) : null;
    if (maxRemaining != null && num > maxRemaining + 0.01) {
      setSheetError('المبلغ المدخل يتجاوز المتبقي على الفاتورة');
      return;
    }
    if (sheetMode === 'credit' && num > availableCredit + 0.01) {
      setSheetError('المبلغ يتجاوز الرصيد الدائن المتاح للمورد');
      return;
    }
    setSubmitting(true);
    setSheetError(null);
    try {
      const clientUuid = idempotencyKeyForAttempt(mutationIdempotencyKeyRef);
      const effectiveDate = paymentDate || todayLocalDateString();
      if (sheetMode === 'vault' || sheetMode === 'purchase_pay') {
        if (!paymentAccountId) {
          setSheetError('اختر حساب الدفع');
          setSubmitting(false);
          return;
        }
        const paymentSource = paymentSources.find((source) => String(source.id) === paymentAccountId);
        const usesDrawer = isCashDrawerPaymentSource(paymentSource);
        if (usesDrawer && drawerBlocked) {
          setSheetError('اختر جلسة درج مفتوحة للصرف من درج النقدية');
          setSubmitting(false);
          return;
        }
        const sessionContext = usesDrawer ? await registerMoneyContextFromSession(drawerSession) : {};
        const purchaseBranchId = selectedPurchase?.branch_id ? String(selectedPurchase.branch_id) : paymentSource?.branch_id ?? undefined;
        await supplierPaymentsAPI.create({
          client_uuid: clientUuid,
          supplier_id: id,
          purchase_id: selectedPurchase?.id ? Number(selectedPurchase.id) : null,
          ...(purchaseBranchId ? { branch_id: purchaseBranchId } : {}),
          financial_account_id: paymentAccountId,
          ...(paymentSource?.payment_method ? { payment_method: paymentSource.payment_method } : {}),
          vault_id: paymentSource?.payment_method === 'cash' ? paymentSource.linked_vault_id ?? undefined : undefined,
          amount: num,
          payment_date: effectiveDate,
          ...(referenceNo.trim() ? { reference_no: referenceNo.trim() } : {}),
          notes: notes || undefined,
          ...sessionContext,
        });
      } else if (sheetMode === 'credit' && selectedPurchase?.id) {
        await supplierPaymentsAPI.applyPurchaseCredit(Number(selectedPurchase.id), {
          client_uuid: clientUuid,
          amount: num,
          allocated_at: effectiveDate,
          notes: notes || undefined,
        });
      }
      completeIdempotencyAttempt(mutationIdempotencyKeyRef);
      setSheetMode(null);
      setConfirmOpen(false);
      toast.success('تمت العملية بنجاح');
      await loadReport();
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(mutationIdempotencyKeyRef, normalized);
      setSheetError(normalized.message);
    } finally {
      setSubmitting(false);
    }
  };

  const balanceInfo = getCurrentBalanceInterpretation(
    currentBalance,
    summary?.current_balance_interpretation as never,
  );

  const sheetTitle = useMemo(() => {
    if (sheetMode === 'vault') return selectedPurchase ? 'دفع من الخزنة — فاتورة' : 'دفع من الخزنة';
    if (sheetMode === 'purchase_pay') return 'سداد فاتورة شراء';
    if (sheetMode === 'credit') return 'استخدام رصيد دائن';
    return '';
  }, [sheetMode, selectedPurchase]);

  if (loading && !supplier) {
    return (
      <AppScreen title="تقرير المورد" onBack={navigation.goBack}>
        <AppLoadingState />
      </AppScreen>
    );
  }

  if (error && !supplier) {
    return (
      <AppScreen title="تقرير المورد" onBack={navigation.goBack}>
        <AppErrorState message={error} onRetry={() => void loadReport()} />
      </AppScreen>
    );
  }

  const supplierDisplayName = asText(supplier?.name ?? name, 'مورد');
  const supplierMetaParts = [
    supplier?.phone ? `\u2066${String(supplier.phone)}\u2069` : null,
    supplier?.email ? `\u2066${String(supplier.email)}\u2069` : null,
    supplier?.tax_number ? `ضريبي: \u2066${String(supplier.tax_number)}\u2069` : null,
  ].filter(Boolean);

  return (
    <AppScreen
      title="تقرير المورد"
      subtitle={supplierDisplayName}
      onBack={navigation.goBack}
      onRefresh={() => void loadReport()}
      refreshing={loading}
    >
      <View style={styles.container}>
        <MadarSurface style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroIdentity}>
              <View style={[styles.heroIconWrap, { backgroundColor: c.softPrimary, borderColor: c.accentBorder }]}>
                <AppIcon name="local-shipping" size={22} color={c.accent} weight="duotone" />
              </View>
              <View style={styles.heroTextCol}>
                <View style={styles.heroBadgeRow}>
                  <AppBadge
                    label={balanceInfo.label_ar}
                    tone={currentBalance > 0.01 ? 'warning' : currentBalance < -0.01 ? 'info' : 'success'}
                    dot
                  />
                </View>
                <Text style={[styles.heroTitle, { color: c.text }]}>{supplierDisplayName}</Text>
                <Text style={[styles.heroSub, { color: c.textMuted }]}>
                  {supplierMetaParts.length > 0 ? supplierMetaParts.join(' · ') : 'ملف المورد المالي وسجل الفواتير والسداد'}
                </Text>
              </View>
            </View>
            <View style={styles.heroBalanceCol}>
              <Text style={[styles.heroBalanceLabel, { color: c.textMuted }]}>الرصيد الحالي</Text>
              <FinancialValue
                amount={currentBalance}
                currency="ج.م"
                level="large"
                tone={currentBalance > 0.01 ? 'negative' : currentBalance < -0.01 ? 'accent' : 'default'}
              />
            </View>
          </View>
          <View style={[styles.heroActionsWrap, { borderTopColor: c.borderSubtle }]}>
            <QuickActionBar
              actions={[
                ...(canPay
                  ? [{ id: 'vault', label: 'دفع من الخزنة', icon: 'wallet' as const, onPress: () => void openSheet('vault'), tone: 'accent' as const }]
                  : []),
                {
                  id: 'statement',
                  label: 'كشف حساب',
                  icon: 'document',
                  onPress: () => navigation.navigate('SupplierStatement', { id, name: supplier?.name ?? name }),
                },
                {
                  id: 'payments',
                  label: 'دفعات الموردين',
                  icon: 'wallet',
                  onPress: () => navigation.navigate('SupplierPayments'),
                },
              ]}
            />
          </View>
        </MadarSurface>

        <View style={styles.kpiGrid}>
          <MetricBlock
            label="الرصيد الحالي"
            value={currentBalance}
            currency="ج.م"
            hint={balanceInfo.label_ar}
            level="A"
            style={styles.kpiCell}
          />
          <MetricBlock
            label="إجمالي المشتريات"
            value={Number(summary?.total_purchases ?? 0)}
            currency="ج.م"
            level="B"
            style={styles.kpiCell}
          />
          <MetricBlock
            label="سندات الصرف"
            value={Number(summary?.total_payments ?? 0)}
            currency="ج.م"
            level="B"
            tone="positive"
            style={styles.kpiCell}
          />
          <MetricBlock
            label="رصيد دائن متاح"
            value={Number(summary?.available_credit ?? 0)}
            currency="ج.م"
            level="B"
            tone="info"
            style={styles.kpiCell}
          />
          <MetricBlock
            label="التسويات"
            value={Number(summary?.total_credit_allocations ?? 0)}
            currency="ج.م"
            level="B"
            tone="info"
            style={styles.kpiCell}
          />
          <MetricBlock
            label="عدد الفواتير"
            value={Number(summary?.purchases_count ?? 0)}
            level="C"
            style={styles.kpiCell}
          />
        </View>

        <MadarSection title={`فواتير الشراء (${purchases.length})`}>
          <MadarSurface padded={false}>
            {purchases.length === 0 ? (
              <DenseRow primary="لا توجد فواتير شراء مسجلة لهذا المورد" showDivider={false} />
            ) : (
              purchases.map((purchase, index) => {
                const purchaseId = Number(purchase.id ?? 0);
                const balance = purchaseRemainingAmount(purchase);
                const branchCredit = Number(purchase.supplier_available_credit ?? 0);
                const canSettleCredit = balance > 0 && branchCredit > 0.0001;
                const payStatus = String(
                  purchase.payment_status ??
                    (balance <= 0.009 ? 'paid' : Number(purchase.paid ?? 0) > 0 ? 'partial' : 'unpaid'),
                );
                const invCode = String(purchase.invoice_number ?? `#${purchaseId}`);
                return (
                  <View
                    key={String(purchase.id ?? index)}
                    style={[
                      styles.invoiceItemWrap,
                      index < purchases.length - 1 && { borderBottomWidth: 1, borderBottomColor: c.borderSubtle },
                    ]}
                  >
                    <FinancialRow
                      primary={`\u2066${invCode}\u2069`}
                      secondary={`${calendarDateText(String(purchase.purchase_date ?? ''))} · متبقي: ${money(balance)}`}
                      amount={Number(purchase.total ?? 0)}
                      currency="ج.م"
                      showDivider={false}
                      onPress={purchaseId > 0 ? () => navigation.navigate('PurchaseDetail', { id: purchaseId }) : undefined}
                      status={
                        <AppBadge
                          label={purchaseStatusLabel(payStatus)}
                          tone={statusTone(payStatus)}
                          dot
                        />
                      }
                    />
                    <View style={styles.invoiceActionRow}>
                      {purchaseId > 0 ? (
                        <AppButton
                          title="عرض"
                          size="sm"
                          variant="ghost"
                          onPress={() => navigation.navigate('PurchaseDetail', { id: purchaseId })}
                        />
                      ) : null}
                      <AppButton
                        title="تعديل"
                        size="sm"
                        variant="secondary"
                        onPress={() => navigation.navigate('EditPurchase', { id: purchase.id })}
                      />
                      {balance > 0 && canPay ? (
                        <>
                          <AppButton title="دفع" size="sm" onPress={() => void openSheet('vault', purchase)} />
                          {canSettleCredit ? (
                            <AppButton title="رصيد دائن" size="sm" variant="secondary" onPress={() => void openSheet('credit', purchase)} />
                          ) : null}
                        </>
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
            {purchasesPage < purchasesLastPage ? (
              <View style={{ padding: spacing.md }}>
                <AppButton title="تحميل المزيد من الفواتير" variant="secondary" size="sm" onPress={() => void loadReport(purchasesPage + 1, 1)} />
              </View>
            ) : null}
          </MadarSurface>
        </MadarSection>

        <MadarSection title={`سجل المدفوعات (${payments.length})`}>
          <MadarSurface padded={false}>
            {payments.length === 0 ? (
              <DenseRow primary="لا توجد مدفوعات مسجلة" showDivider={false} />
            ) : (
              payments.map((payment, index) => (
                <FinancialRow
                  key={String(payment.id ?? index)}
                  primary={supplierVoucherTypeLabel(payment)}
                  secondary={calendarDateText(String(payment.payment_date ?? ''))}
                  amount={Number(payment.amount ?? 0)}
                  currency="ج.م"
                  showDivider={index < payments.length - 1}
                  status={
                    <AppBadge
                      label={String(
                        (payment.financial_account as Record<string, unknown> | undefined)?.name ??
                          (payment.vault as Record<string, unknown> | undefined)?.name ??
                          (payment.payment_method ? supplierPaymentMethodLabel(String(payment.payment_method)) : null) ??
                          'حساب مالي',
                      )}
                      tone="default"
                    />
                  }
                />
              ))
            )}
            {paymentsPage < paymentsLastPage ? (
              <View style={{ padding: spacing.md }}>
                <AppButton title="تحميل المزيد من المدفوعات" variant="secondary" size="sm" onPress={() => void loadReport(1, paymentsPage + 1)} />
              </View>
            ) : null}
          </MadarSurface>
        </MadarSection>
      </View>

      <AppBottomSheet
        visible={!!sheetMode}
        onClose={() => !submitting && setSheetMode(null)}
        title={sheetTitle}
        size="form"
        footer={
          <View style={styles.sheetFooter}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              style={{ flex: 1 }}
              disabled={submitting}
              onPress={() => setSheetMode(null)}
            />
            <AppButton
              title="تأكيد"
              style={{ flex: 1 }}
              onPress={() => setConfirmOpen(true)}
              loading={submitting}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          {selectedPurchase ? (
            <AppInput label="الفاتورة" value={String(selectedPurchase.invoice_number ?? '')} editable={false} />
          ) : null}
          {sheetMode === 'credit' ? (
            <AppInput label="الرصيد الدائن المتاح" value={money(availableCredit)} editable={false} />
          ) : null}
          <AppInput label="المبلغ" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" required />
          <AppDatePicker label="تاريخ العملية" value={paymentDate} onChange={setPaymentDate} />
          {sheetMode === 'vault' || sheetMode === 'purchase_pay' ? (
            <>
              <AppSelect
                label="حساب الدفع"
                value={paymentAccountId}
                options={paymentSources.map((source) => ({
                  label: [source.name, source.provider_name, source.masked_identifier].filter(Boolean).join(' · '),
                  value: String(source.id),
                }))}
                onChange={setPaymentAccountId}
              />
              {isCashDrawerPaymentSource(paymentSources.find((source) => String(source.id) === paymentAccountId)) ? (
                <RegisterDrawerSessionPicker
                  visible={Boolean(sheetMode)}
                  required
                  branchId={selectedPurchase?.branch_id ? String(selectedPurchase.branch_id) : null}
                  value={drawerSessionId}
                  onChange={(sid, session) => {
                    setDrawerSessionId(sid);
                    setDrawerSession(session);
                  }}
                  onAvailabilityChange={({ requiredBlocked }) => setDrawerBlocked(requiredBlocked)}
                />
              ) : null}
              <AppInput label="رقم المرجع (اختياري)" value={referenceNo} onChangeText={setReferenceNo} />
            </>
          ) : null}
          <AppInput label="ملاحظات" value={notes} onChangeText={setNotes} multiline numberOfLines={3} />
          <FormError message={sheetError} />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={confirmOpen}
        title="تأكيد العملية"
        message={`تنفيذ «${sheetTitle}» بمبلغ ${money(Number(amount) || 0)}؟`}
        confirmLabel="تأكيد"
        variant="primary"
        onConfirm={() => void submitSheet()}
        onCancel={() => setConfirmOpen(false)}
        loading={submitting}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  heroCard: {
    gap: spacing.md,
  },
  heroTop: {
    ...flexRow,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  heroIdentity: {
    ...flexRow,
    alignItems: 'flex-start',
    gap: spacing.md,
    flex: 1,
    minWidth: 220,
  },
  heroIconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  heroBadgeRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs,
  },
  heroTitle: {
    ...textStart,
    fontFamily: fonts.extraBold,
    fontWeight: '800',
    fontSize: typography.h3,
  },
  heroSub: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.small,
  },
  heroBalanceCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  heroBalanceLabel: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.tiny,
  },
  heroActionsWrap: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  kpiGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  kpiCell: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 185,
  },
  invoiceItemWrap: {
    paddingBottom: spacing.sm,
  },
  invoiceActionRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
  sheetFooter: {
    ...flexRow,
    gap: spacing.sm,
  },
});

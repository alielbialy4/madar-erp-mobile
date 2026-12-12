import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { layawayAPI, type LayawayInstallment, type LayawayPlan } from '@/api/layaway';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { useBranchStore } from '@/store/branchStore';
import { AppBottomSheet } from '@/components/layout';
import { ListScreenLayout } from '@/components/layout/ListScreenLayout';
import { AppBadge, AppButton, AppIcon, AppInput, AppSelect } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import { FinancialValue, MadarSurface } from '@/components/madar';
import { AppEmptyState, ConfirmDialog, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useColors } from '@/hooks/useColors';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { asText, calendarDateText, money } from '@/utils/format';
import { completeIdempotencyAttempt, idempotencyKeyForAttempt, resolveIdempotencyAttemptAfterError } from '@/utils/idempotencyAttempt';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { statusTone } from '@/utils/statusTone';
import { hapticSuccess } from '@/utils/haptics';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { isCashDrawerPaymentSource, registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';

function amount(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 0;
  return Number.isFinite(n) ? n : 0;
}

function remaining(plan: LayawayPlan): number {
  return Math.max(0, amount(plan.total_amount) - amount(plan.paid_amount));
}

function installmentRemaining(row: LayawayInstallment): number {
  return Math.max(0, amount(row.amount) - amount(row.paid_amount));
}

type PaymentTarget =
  | { type: 'plan'; plan: LayawayPlan }
  | { type: 'installment'; plan: LayawayPlan; installment: LayawayInstallment };

const LAYAWAY_STATUS_OPTIONS = [
  { label: 'كل الحالات', value: '' },
  { label: 'نشطة', value: 'active' },
  { label: 'مكتملة', value: 'completed' },
  { label: 'ملغاة', value: 'cancelled' },
];

const LAYAWAY_SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الاستحقاق الأقرب', value: 'next_due_date:asc' },
  { label: 'الأعلى إجمالياً', value: 'total_amount:desc' },
];

function layawayStatusLabel(status?: string | null): string {
  switch (String(status ?? '')) {
    case 'active':
      return 'نشطة';
    case 'completed':
      return 'مكتملة';
    case 'cancelled':
      return 'ملغاة';
    case 'paid':
      return 'مدفوع';
    case 'pending':
      return 'معلق';
    case 'overdue':
      return 'متأخر';
    case 'partial':
    case 'partially_paid':
      return 'مدفوع جزئياً';
    default:
      return asText(status);
  }
}

export function LayawayScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const styles = useMemo(() => createStyles(c), [c]);
  const [statusFilter, setStatusFilter] = useState('');
  const [sortChoice, setSortChoice] = useState('created_at:desc');
  const listParams = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      per_page: 50,
      sort_by,
      sort_dir,
      ...(statusFilter ? { status: statusFilter } : {}),
    };
  }, [sortChoice, statusFilter]);
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<LayawayPlan & Record<string, unknown>>(
    layawayAPI.list,
    listParams,
  );
  useFocusRefresh(refresh);
  const [detailsPlan, setDetailsPlan] = useState<LayawayPlan | null>(null);
  const [installments, setInstallments] = useState<LayawayInstallment[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [paymentConfirmOpen, setPaymentConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentSources, setPaymentSources] = useState<PaymentSource[]>([]);
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [drawerSessionId, setDrawerSessionId] = useState('');
  const [drawerSession, setDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerSessionCount, setDrawerSessionCount] = useState(0);
  const [drawerIsMultiRegister, setDrawerIsMultiRegister] = useState(false);
  const [cancelPlan, setCancelPlan] = useState<LayawayPlan | null>(null);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const paymentIdempotencyKeyRef = useRef<string | null>(null);
  const activeBranch = useBranchStore((s) => s.activeBranch);

  const targetBranchId = String(
    (paymentTarget?.plan as (LayawayPlan & { branch_id?: string | null }) | undefined)?.branch_id ??
    activeBranch?.id ??
    '',
  );

  useEffect(() => {
    if (!targetBranchId) {
      setPaymentSources([]);
      setPaymentAccountId('');
      return;
    }
    setPaymentAccountId('');
    financialAccountsAPI.paymentSources({ operation: 'layaway_collection', branch_id: targetBranchId, include_unavailable: true })
      .then((response) => {
        const rows = extractArray<PaymentSource>(response).filter((source) => source.is_available !== false);
        setPaymentSources(rows);
        if (rows[0]?.id) setPaymentAccountId(String(rows.find((source) => source.is_default)?.id ?? rows[0].id));
      })
      .catch(() => {
        setPaymentSources([]);
        setPaymentAccountId('');
      });
  }, [targetBranchId]);

  const openDetails = useCallback(async (plan: LayawayPlan) => {
    setDetailsPlan(plan);
    setInstallments([]);
    setDetailsError(null);
    setDetailsLoading(true);
    try {
      const response = await layawayAPI.installments(plan.id);
      setInstallments(extractData(response) ?? []);
    } catch (err) {
      setDetailsError(normalizeApiError(err).message);
    } finally {
      setDetailsLoading(false);
    }
  }, []);

  const startPlanPayment = useCallback((plan: LayawayPlan) => {
    setPaymentTarget({ type: 'plan', plan });
    setPayAmount(remaining(plan).toFixed(2));
  }, []);

  const startInstallmentPayment = useCallback((plan: LayawayPlan, installment: LayawayInstallment) => {
    setPaymentTarget({ type: 'installment', plan, installment });
    setPayAmount(installmentRemaining(installment).toFixed(2));
  }, []);

  const submitCancel = useCallback(async () => {
    if (!cancelPlan) return;
    setCancelSubmitting(true);
    try {
      await layawayAPI.cancel(cancelPlan.id);
      setCancelConfirmOpen(false);
      setCancelPlan(null);
      void hapticSuccess();
      toast.success('تم إلغاء خطة التقسيط');
      await refresh();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setDetailsError(msg);
      toast.error(msg);
    } finally {
      setCancelSubmitting(false);
    }
  }, [cancelPlan, refresh, toast]);

  const submitPayment = useCallback(async () => {
    if (!paymentTarget) return;
    const parsed = Number(payAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setSubmitting(true);
    try {
      const paymentSource = paymentSources.find((source) => String(source.id) === paymentAccountId);
      if (isCashDrawerPaymentSource(paymentSource) && (drawerIsMultiRegister || drawerSessionCount > 0) && !drawerSessionId) {
        const msg = drawerSessionCount === 0 ? 'لا توجد جلسة كاشير مفتوحة للتحصيل على درج النقدية.' : 'اختر درجاً مفتوحاً.';
        setDetailsError(msg);
        toast.error(msg);
        return;
      }
      const idempotencyKey = idempotencyKeyForAttempt(paymentIdempotencyKeyRef);
      const sessionFields = isCashDrawerPaymentSource(paymentSource)
        ? await registerMoneyContextFromSession(drawerSession)
        : {};
      if (paymentTarget.type === 'plan') {
        await layawayAPI.addPayment(paymentTarget.plan.id, {
          amount: parsed,
          payment_method: paymentSource?.payment_method ?? 'cash',
          financial_account_id: paymentAccountId || null,
          vault_id: paymentSource?.payment_method === 'cash' ? paymentSource.linked_vault_id ?? null : null,
          idempotency_key: idempotencyKey,
          ...sessionFields,
        });
      } else {
        await layawayAPI.payInstallment(paymentTarget.plan.id, paymentTarget.installment.id, {
          amount: parsed,
          payment_method: paymentSource?.payment_method ?? 'cash',
          financial_account_id: paymentAccountId || null,
          vault_id: paymentSource?.payment_method === 'cash' ? paymentSource.linked_vault_id ?? null : null,
          idempotency_key: idempotencyKey,
          ...sessionFields,
        });
      }
      completeIdempotencyAttempt(paymentIdempotencyKeyRef);
      setPaymentConfirmOpen(false);
      const planToReload = paymentTarget.plan;
      setPaymentTarget(null);
      setPayAmount('');
      void hapticSuccess();
      toast.success('تم تسجيل الدفعة');
      await refresh();
      if (detailsPlan?.id === planToReload.id) await openDetails(planToReload);
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(paymentIdempotencyKeyRef, normalized);
      setDetailsError(normalized.message);
      toast.error(normalized.message);
    } finally {
      setSubmitting(false);
    }
  }, [detailsPlan, drawerSession, drawerSessionCount, drawerSessionId, openDetails, payAmount, paymentAccountId, paymentSources, paymentTarget, refresh, toast]);

  const nextDue = useMemo(() => {
    return installments
      .filter((row) => row.status !== 'paid' && row.status !== 'cancelled')
      .sort((a, b) => Number(a.installment_no) - Number(b.installment_no))[0];
  }, [installments]);

  const heroStats = useMemo(() => {
    let activeCount = 0;
    let totalRemaining = 0;
    for (const plan of items) {
      if (plan.status === 'active') activeCount += 1;
      totalRemaining += remaining(plan);
    }
    return [
      { label: 'إجمالي الخطط', value: items.length },
      { label: 'نشطة', value: activeCount, tone: 'default' as const },
      { label: 'إجمالي المتبقي', value: money(totalRemaining), tone: 'warning' as const },
    ];
  }, [items]);

  const openPos = useCallback(() => {
    if (navigation.getParent?.()) {
      navigation.getParent().navigate('POSTab');
      return;
    }
    navigation.navigate('POS');
  }, [navigation]);

  return (
    <>
    <ListScreenLayout
      title="خطط التقسيط"
      subtitle="جدولة الأقساط وتحصيل الدفعات"
      onBack={navigation.goBack}
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={{ ...flexRow, gap: spacing.sm, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 160 }}>
            <AppSelect
              label="الحالة"
              value={statusFilter}
              options={LAYAWAY_STATUS_OPTIONS}
              onChange={setStatusFilter}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <AppSelect
              label="الترتيب"
              value={sortChoice}
              options={LAYAWAY_SORT_OPTIONS}
              onChange={setSortChoice}
            />
          </View>
        </View>
      }
      hero={{
        eyebrow: 'المبيعات',
        title: 'خطط التقسيط',
        subtitle: 'متابعة خطط البيع بالتقسيط وتحصيل الأقساط المستحقة للعملاء',
        stats: heroStats,
        actions: (
          <AppButton title="فتح نقطة البيع" size="sm" variant="secondary" leftIcon="point-of-sale" onPress={openPos} />
        ),
        compact: true,
      }}
    >
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد خطط تقسيط حالياً"
        emptyMessage="تُنشأ خطط التقسيط عند إتمام فاتورة بيع بطريقة دفع «تقسيط» لعميل مسجل من شاشة نقطة البيع."
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const totalVal = amount(item.total_amount);
          const paidVal = amount(item.paid_amount);
          const remVal = remaining(item);
          const progressPct = totalVal > 0 ? Math.min(100, Math.round((paidVal / totalVal) * 100)) : 0;
          const canPay = item.status === 'active' && remVal > 0.01;
          return (
            <Pressable onPress={() => void openDetails(item)}>
              <MadarSurface style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.customerHead}>
                    <View style={styles.iconWell}>
                      <AppIcon name="person" size={18} color={c.accent} weight="duotone" />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <AppText style={styles.customer} numberOfLines={1}>
                        {item.customer?.name ?? `\u2066#${item.customer_id ?? item.id}\u2069`}
                      </AppText>
                      <AppText style={styles.meta}>
                        الاستحقاق القادم: {calendarDateText(item.next_due_date)}
                      </AppText>
                    </View>
                  </View>
                  <AppBadge label={layawayStatusLabel(item.status)} tone={statusTone(item.status)} dot />
                </View>

                <View style={styles.metricsStrip}>
                  <View style={styles.metricCell}>
                    <AppText style={styles.metricLabel}>الإجمالي</AppText>
                    <FinancialValue amount={totalVal} currency="ج.م" level="inline" />
                  </View>
                  <View style={styles.metricCell}>
                    <AppText style={styles.metricLabel}>المدفوع ({progressPct}%)</AppText>
                    <FinancialValue amount={paidVal} currency="ج.م" level="inline" tone="positive" />
                  </View>
                  <View style={[styles.metricCell, { alignItems: 'flex-end' }]}>
                    <AppText style={styles.metricLabel}>المتبقي</AppText>
                    <FinancialValue amount={remVal} currency="ج.م" level="inline" tone={remVal > 0.01 ? 'negative' : 'muted'} />
                  </View>
                </View>

                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
                </View>

                <View style={styles.actions}>
                  <AppButton title="جدول الأقساط" size="sm" variant="secondary" onPress={() => void openDetails(item)} />
                  <AppButton title="تسجيل دفعة" size="sm" disabled={!canPay} onPress={() => startPlanPayment(item)} />
                  {item.status === 'active' ? (
                    <AppButton title="إلغاء الخطة" size="sm" variant="dangerGhost" onPress={() => { setCancelPlan(item); setCancelConfirmOpen(true); }} />
                  ) : null}
                </View>
              </MadarSurface>
            </Pressable>
          );
        }}
      />
    </ListScreenLayout>

      <AppBottomSheet
        visible={Boolean(detailsPlan)}
        onClose={() => { setDetailsPlan(null); setInstallments([]); setDetailsError(null); }}
        title="جدول الأقساط"
        footer={
          <View style={styles.actions}>
            <AppButton
              title="إغلاق"
              variant="secondary"
              onPress={() => { setDetailsPlan(null); setInstallments([]); setDetailsError(null); }}
              style={{ flex: 1 }}
            />
            {detailsPlan?.status === 'active' ? (
              <AppButton
                title="إلغاء الخطة"
                variant="dangerGhost"
                onPress={() => { if (detailsPlan) { setCancelPlan(detailsPlan); setCancelConfirmOpen(true); } }}
                style={{ flex: 1 }}
              />
            ) : null}
          </View>
        }
      >
        {detailsPlan ? (
          <View style={{ gap: spacing.md }}>
            <MadarSurface style={{ gap: spacing.xs }}>
              <AppText style={styles.customer}>{detailsPlan.customer?.name ?? `\u2066#${detailsPlan.customer_id ?? detailsPlan.id}\u2069`}</AppText>
              <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
                <AppText style={styles.metric}>الإجمالي: {money(detailsPlan.total_amount ?? 0)}</AppText>
                <FinancialValue amount={remaining(detailsPlan)} currency="ج.م" level="inline" tone="negative" />
              </View>
              {nextDue ? <AppText style={styles.remaining}>القسط القادم: {calendarDateText(nextDue.due_date)} بقيمة {money(installmentRemaining(nextDue))}</AppText> : null}
            </MadarSurface>
            {detailsError ? <AppEmptyState title="تعذر تحميل الجدول" message={detailsError} /> : null}
            {detailsLoading ? <AppEmptyState title="جاري تحميل جدول الأقساط..." /> : null}
            {!detailsLoading && installments.length === 0 && !detailsError ? <AppEmptyState title="لا توجد أقساط مسجلة" /> : null}
            {installments.map((row) => {
              const canPay = detailsPlan.status === 'active' && row.status !== 'paid' && installmentRemaining(row) > 0.01;
              return (
                <MadarSurface key={row.id} style={styles.installmentCard}>
                  <View style={styles.cardTop}>
                    <AppText style={styles.customer}>{`القسط \u2066#${row.installment_no}\u2069`}</AppText>
                    <AppBadge label={layawayStatusLabel(row.status)} tone={row.status === 'paid' ? 'success' : 'warning'} dot />
                  </View>
                  <AppText style={styles.metric}>تاريخ الاستحقاق: {calendarDateText(row.due_date)}</AppText>
                  <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
                    <AppText style={styles.metric}>المبلغ: {money(row.amount)} · المدفوع: {money(row.paid_amount ?? 0)}</AppText>
                    <AppButton title="دفع القسط" size="sm" disabled={!canPay} onPress={() => startInstallmentPayment(detailsPlan, row)} />
                  </View>
                </MadarSurface>
              );
            })}
          </View>
        ) : null}
      </AppBottomSheet>

      <AppBottomSheet
        visible={Boolean(paymentTarget)}
        onClose={() => { setPaymentTarget(null); setPayAmount(''); }}
        title={paymentTarget?.type === 'installment' ? 'دفع قسط' : 'تسجيل دفعة'}
        footer={
          <View style={styles.actions}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              onPress={() => { setPaymentTarget(null); setPayAmount(''); }}
              style={{ flex: 1 }}
            />
            <AppButton
              title="متابعة للتأكيد"
              onPress={() => setPaymentConfirmOpen(true)}
              disabled={!Number(payAmount) || Number(payAmount) <= 0 || !paymentAccountId}
              style={{ flex: 2 }}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput label="المبلغ" value={payAmount} onChangeText={setPayAmount} keyboardType="decimal-pad" />
          {paymentSources.length > 0 ? (
            <>
              <RegisterDrawerSessionPicker
                visible={Boolean(paymentTarget)}
                branchId={targetBranchId || null}
                hideWhenEmpty={!isCashDrawerPaymentSource(paymentSources.find((s) => String(s.id) === paymentAccountId))}
                required={isCashDrawerPaymentSource(paymentSources.find((s) => String(s.id) === paymentAccountId))}
                value={drawerSessionId}
                onChange={(sessionId, session) => {
                  setDrawerSessionId(sessionId);
                  setDrawerSession(session);
                  if (session?.drawer?.financial_account_id) {
                    const match = paymentSources.find((source) => String(source.id) === String(session.drawer?.financial_account_id));
                    if (match) setPaymentAccountId(String(match.id));
                  }
                }}
                onAvailabilityChange={({ sessions, isMultiRegister }) => {
                  setDrawerSessionCount(sessions.length);
                  setDrawerIsMultiRegister(isMultiRegister);
                }}
              />
              <AppSelect
                label="حساب التحصيل"
                value={paymentAccountId}
                options={paymentSources
                  .filter((source) => {
                    if (!isCashDrawerPaymentSource(source)) return true;
                    if (drawerIsMultiRegister && drawerSessionCount === 0) return false;
                    if (drawerSessionCount === 0) return true;
                    return drawerSession?.drawer?.financial_account_id
                      ? String(source.id) === String(drawerSession.drawer.financial_account_id)
                      : false;
                  })
                  .map((source) => ({
                    label: [source.name, source.provider_name, source.masked_identifier].filter(Boolean).join(' · '),
                    value: String(source.id),
                  }))}
                onChange={setPaymentAccountId}
              />
            </>
          ) : (
            <AppText style={styles.meta}>لا يوجد حساب تحصيل متاح لهذا الفرع.</AppText>
          )}
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={paymentConfirmOpen}
        title="تأكيد دفعة التقسيط"
        message={`سيتم تسجيل دفعة بقيمة ${money(payAmount)}. تأكد من استلام النقد قبل المتابعة.`}
        confirmLabel="تسجيل الدفعة"
        loading={submitting}
        variant="primary"
        onConfirm={() => void submitPayment()}
        onCancel={() => setPaymentConfirmOpen(false)}
      />

      <ConfirmDialog
        visible={cancelConfirmOpen}
        title="إلغاء خطة التقسيط"
        message="سيتم إلغاء الخطة وتخفيض دين العميل بالمتبقي. لا يُسترجع المخزون تلقائياً."
        confirmLabel="إلغاء الخطة"
        loading={cancelSubmitting}
        variant="danger"
        onConfirm={() => void submitCancel()}
        onCancel={() => { setCancelConfirmOpen(false); setCancelPlan(null); }}
      />
    </>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    card: { gap: spacing.sm },
    cardTop: { ...flexRow, justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
    customerHead: { ...flexRow, alignItems: 'center', gap: spacing.sm, flex: 1, minWidth: 0 },
    iconWell: {
      width: 38,
      height: 38,
      borderRadius: radius.md,
      backgroundColor: c.primarySoftMuted,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    customer: { ...textStart, color: c.text, fontSize: typography.body, fontFamily: fonts.bold, fontWeight: '700' },
    metricsStrip: {
      ...flexRow,
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: c.surfaceMuted,
    },
    metricCell: { flex: 1, gap: 2 },
    metricLabel: { ...textStart, color: c.textCaption, fontSize: typography.tiny, fontFamily: fonts.medium },
    progressTrack: {
      height: 6,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: radius.pill,
      backgroundColor: c.success,
    },
    metric: { ...textStart, color: c.textMuted, fontSize: typography.small },
    remaining: { ...textStart, color: c.success, fontSize: typography.small, fontFamily: fonts.bold, fontWeight: '700' },
    meta: { ...textStart, color: c.textCaption, fontSize: typography.tiny },
    actions: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
    installmentCard: { gap: spacing.sm, backgroundColor: c.surfaceMuted },
  });
}

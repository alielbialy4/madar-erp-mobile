import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  hrAPI,
  type PayrollPaymentRow,
  type PayrollRun,
  type Payslip,
} from '@/api/hr';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBanner, ConfirmDialog, useToast } from '@/components/feedback';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppAmountInput, AppButton, AppDatePicker, AppIcon, AppInput, AppSelect, AppText as Text } from '@/components/ui';
import type { SelectOption } from '@/components/ui/AppSelect';
import {
  DocumentHeader,
  FinancialRow,
  MadarSection,
  MadarSurface,
  MetricBlock,
  QuickActionBar,
} from '@/components/madar';
import {
  completeIdempotencyAttempt,
  idempotencyKeyForAttempt,
  resolveIdempotencyAttemptAfterError,
} from '@/utils/idempotencyAttempt';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { extractArray } from '@/utils/data';
import { todayLocalDateString } from '@/utils/dateLocal';
import { calendarDateText, dateText, normalizeCurrencyLabel } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { hasPermission } from '@/utils/permissions';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

const MONTH_NAMES_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

function formatPayrollPeriod(year?: number | string, month?: number | string): string {
  if (!year || !month) return 'مسير رواتب';
  const m = Number(month);
  const ym = `\u2066${year}-${String(month).padStart(2, '0')}\u2069`;
  if (m >= 1 && m <= 12) {
    return `مسير رواتب ${MONTH_NAMES_AR[m - 1]} ${year} (${ym})`;
  }
  return `مسير رواتب ${ym}`;
}

const money = (value: unknown) =>
  Number(value ?? 0).toLocaleString('ar-EG-u-nu-latn', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const statusLabel = (status: string) =>
  ({ draft: 'مسودة', approved: 'معتمد', partially_paid: 'مدفوع جزئياً', paid: 'مدفوع', cancelled: 'ملغي' })[status] ??
  status;

const statusTone = (status: string): 'success' | 'warning' | 'info' | 'danger' | 'neutral' => {
  if (status === 'paid') return 'success';
  if (status === 'approved') return 'info';
  if (status === 'cancelled') return 'danger';
  if (status === 'draft' || status === 'partially_paid') return 'warning';
  return 'neutral';
};

type Params = { id: string };

export function PayrollRunDetailScreen({ route, navigation }: { route: { params: Params }; navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((state) => state.user);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const currencyLabel = normalizeCurrencyLabel(
    (activeBranch?.settings as Record<string, unknown> | null | undefined)?.currency as string | undefined,
  );
  const canManage = hasPermission(user, 'manage_payroll');
  const canApprove = hasPermission(user, ['approve_payroll', 'manage_payroll']);
  const canPayOnly = hasPermission(user, 'pay_payroll');
  const runId = route.params.id;

  const [run, setRun] = useState<PayrollRun | null>(null);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'approve' | 'cancel' | 'regenerate' | null>(null);

  const [paymentSources, setPaymentSources] = useState<PaymentSource[]>([]);
  const [accountId, setAccountId] = useState('');
  const [paymentPayslipId, setPaymentPayslipId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentPaidAt, setPaymentPaidAt] = useState(todayLocalDateString());
  const [paymentReference, setPaymentReference] = useState('');
  const paymentIdempotencyRef = useRef<string | null>(null);

  const [reverseTarget, setReverseTarget] = useState<PayrollPaymentRow | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseBusy, setReverseBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await hrAPI.payroll.get(runId);
      const detail = res.data;
      setRun(detail ?? null);
      const rows = detail?.payslips ?? [];
      setPayslips(rows);
      const firstPayable = rows.find((row) => Number(row.net) > Number(row.amount_paid ?? 0));
      setPaymentPayslipId(firstPayable ? String(firstPayable.id) : '');
      setPaymentAmount(
        firstPayable ? String(Math.max(0, Number(firstPayable.net) - Number(firstPayable.amount_paid ?? 0))) : '',
      );
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    const parsedAmt = Number(paymentAmount);
    financialAccountsAPI
      .paymentSources({
        operation: 'payroll',
        branch_id: run?.branch?.id ?? undefined,
        ...(Number.isFinite(parsedAmt) && parsedAmt > 0 ? { amount: parsedAmt } : {}),
        include_unavailable: true,
      })
      .then((res) => {
        if (cancelled) return;
        const sources = extractArray<PaymentSource>(res).filter((s) => s.is_available !== false);
        setPaymentSources(sources);
        setAccountId((prev) => {
          if (prev && sources.some((s) => String(s.id) === prev)) return prev;
          const preferred = sources.find((s) => s.is_default) ?? sources[0];
          return preferred?.id ? String(preferred.id) : '';
        });
      })
      .catch(() => {
        /* payment source loading is optional */
      });
    return () => {
      cancelled = true;
    };
  }, [paymentAmount, run?.branch?.id]);

  const payablePayslips = useMemo(
    () => payslips.filter((p) => Number(p.net) > Number(p.amount_paid ?? 0)),
    [payslips],
  );

  const payslipOptions = useMemo<SelectOption[]>(
    () =>
      payablePayslips.map((p) => ({
        label: `${p.user?.name ?? `\u2066#${p.id}\u2069`}\u200F — \u200Fمتبقي ${money(Number(p.net) - Number(p.amount_paid ?? 0))}`,
        value: String(p.id),
      })),
    [payablePayslips],
  );

  const accountOptions = useMemo<SelectOption[]>(
    () =>
      paymentSources.map((source) => {
        const bal = (source as { current_balance?: number | string | null; balance?: number | string | null }).current_balance ??
          (source as { balance?: number | string | null }).balance;
        return {
          label: [source.name, bal != null ? `الرصيد ${money(bal)}` : null].filter(Boolean).join('\u200F · \u200F'),
          value: String(source.id),
        };
      }),
    [paymentSources],
  );

  const act = async (action: 'approve' | 'cancel' | 'regenerate') => {
    setConfirmAction(null);
    setBusy(true);
    setError(null);
    try {
      if (action === 'approve') await hrAPI.payroll.approve(runId);
      else if (action === 'cancel') await hrAPI.payroll.cancel(runId);
      else await hrAPI.payroll.regenerate(runId);
      toast.success('تم تنفيذ الإجراء بنجاح');
      await load();
    } catch (err) {
      const message = normalizeApiError(err).message;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const paySelectedPayslip = async () => {
    if (!paymentPayslipId || !accountId || Number(paymentAmount) <= 0) return;
    setBusy(true);
    setError(null);
    const idempotencyKey = idempotencyKeyForAttempt(paymentIdempotencyRef);
    try {
      await hrAPI.payroll.pay(runId, {
        payments: [
          {
            payslip_id: Number(paymentPayslipId),
            financial_account_id: accountId,
            amount: paymentAmount,
            branch_id: run?.branch?.id ?? undefined,
            ...(paymentPaidAt ? { paid_at: paymentPaidAt } : {}),
            ...(paymentReference.trim() ? { reference: paymentReference.trim() } : {}),
            idempotency_key: `payroll:${runId}:${paymentPayslipId}:${idempotencyKey}`,
          },
        ],
      });
      completeIdempotencyAttempt(paymentIdempotencyRef);
      setPaymentReference('');
      toast.success('تم صرف الدفعة بنجاح');
      await load();
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(paymentIdempotencyRef, { status: normalized.status ?? null, message: normalized.message });
      setError(normalized.message);
      toast.error(normalized.message);
    } finally {
      setBusy(false);
    }
  };

  const submitReversePayment = async () => {
    if (!reverseTarget) return;
    if (reverseReason.trim().length < 3) {
      toast.error('أدخل سبب عكس الدفعة (٣ أحرف على الأقل)');
      return;
    }
    setReverseBusy(true);
    try {
      await hrAPI.payroll.reversePayment(runId, reverseTarget.id, { reason: reverseReason.trim() });
      toast.success('تم عكس دفعة الراتب بنجاح');
      setReverseTarget(null);
      setReverseReason('');
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setReverseBusy(false);
    }
  };

  const allPayments = useMemo<PayrollPaymentRow[]>(() => {
    if (Array.isArray(run?.payments) && run!.payments.length > 0) return run!.payments;
    const flat: PayrollPaymentRow[] = [];
    for (const ps of payslips) {
      if (Array.isArray(ps.payments)) {
        for (const pay of ps.payments) {
          if (!flat.some((existing) => String(existing.id) === String(pay.id))) {
            flat.push(pay);
          }
        }
      }
    }
    return flat;
  }, [payslips, run]);

  const totals = useMemo(() => {
    let gross = 0;
    let deductions = 0;
    let net = 0;
    let paid = 0;
    for (const p of payslips) {
      const g =
        Number((p as { gross?: number | string | null }).gross ?? 0) ||
        Number(p.base_salary ?? 0) + Number(p.commission_amount ?? 0) + Number(p.incentives_total ?? 0);
      const d =
        Number(p.penalties_total ?? 0) +
        Number(p.absence_deductions ?? 0) +
        Number(p.late_deductions ?? 0);
      gross += g;
      deductions += d;
      net += Number(p.net ?? 0);
      paid += Number(p.amount_paid ?? 0);
    }
    const finalNet = Number(run?.total_net ?? net);
    const remaining = Math.max(0, finalNet - paid);
    return { gross, deductions, net: finalNet, paid, remaining };
  }, [payslips, run?.total_net]);

  const canCancelRun = Boolean(
    run &&
      run.status !== 'cancelled' &&
      (run.status === 'paid' || run.status === 'partially_paid'
        ? canPayOnly
        : canManage || hasPermission(user, 'approve_payroll') || canPayOnly),
  );

  const quickActions: ComponentProps<typeof QuickActionBar>['actions'] = run && run.status !== 'cancelled' ? [
    ...(run.status === 'draft' && hasPermission(user, 'approve_payroll') ? [{
      id: 'approve',
      label: 'اعتماد المسير',
      icon: 'check-circle' as const,
      tone: 'accent' as const,
      onPress: () => setConfirmAction('approve'),
    }] : []),
    ...(run.status === 'draft' && canManage ? [{
      id: 'regenerate',
      label: 'إعادة توليد القسائم',
      icon: 'sync' as const,
      onPress: () => setConfirmAction('regenerate'),
    }] : []),
    ...(canCancelRun ? [{
      id: 'cancel',
      label: 'إلغاء المسير',
      icon: 'cancel' as const,
      tone: 'danger' as const,
      onPress: () => setConfirmAction('cancel'),
    }] : []),
  ] : [];

  const confirmTitle =
    confirmAction === 'approve' ? 'اعتماد المسير' : confirmAction === 'cancel' ? 'إلغاء المسير' : 'إعادة التوليد';
  const confirmMessage =
    confirmAction === 'approve'
      ? 'سيتم اعتماد المسير ويصبح جاهزاً للصرف.'
      : confirmAction === 'cancel'
        ? 'سيتم إلغاء المسير بالكامل ولا يمكن الصرف منه.'
        : 'سيتم إعادة حساب القسائم من الحضور والتسويات الحالية.';

  return (
    <ListScreenLayout
      title="تفاصيل مسير الرواتب"
      subtitle={run ? `\u2066${run.year}-${String(run.month).padStart(2, '0')}\u2069` : ''}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {error ? <AppBanner tone="danger" message={error} onDismiss={() => setError(null)} /> : null}

        {run ? (
          <>
            <MadarSurface style={{ gap: spacing.md }}>
              <DocumentHeader
                title={formatPayrollPeriod(run.year, run.month)}
                subtitle={[
                  run.scope === 'company' ? 'الشركة بالكامل' : run.branch?.name ?? 'فرع محدد',
                  `${payslips.length} قسيمة راتب`,
                ].filter(Boolean).join('\u200F · \u200F')}
                statusLabel={statusLabel(run.status)}
                statusTone={statusTone(run.status)}
                amount={totals.net}
                currency={currencyLabel}
              />
              {quickActions.length > 0 ? <QuickActionBar actions={quickActions} /> : null}
            </MadarSurface>

            <View style={styles.kpiGrid}>
              <MetricBlock
                label="إجمالي الاستحقاق"
                value={totals.gross}
                currency={currencyLabel}
                level="B"
                style={styles.kpiCard}
              />
              <MetricBlock
                label="الاستقطاعات والجزاءات"
                value={totals.deductions}
                currency={currencyLabel}
                level="B"
                tone={totals.deductions > 0 ? 'negative' : 'neutral'}
                style={styles.kpiCard}
              />
              <MetricBlock
                label="المبلغ المسدد"
                value={totals.paid}
                currency={currencyLabel}
                level="B"
                tone="positive"
                style={styles.kpiCard}
              />
              <MetricBlock
                label="المتبقي للصرف"
                value={totals.remaining}
                currency={currencyLabel}
                level="B"
                tone={totals.remaining > 0 ? 'warning' : 'neutral'}
                style={styles.kpiCard}
              />
            </View>
          </>
        ) : null}

        {canPayOnly && run && (run.status === 'approved' || run.status === 'partially_paid') && payablePayslips.length > 0 ? (
          <MadarSection title="صرف قسيمة راتب">
            <MadarSurface style={{ gap: spacing.md }}>
              <View style={styles.twoColWrap}>
                <View style={styles.fieldCol}>
                  <AppSelect
                    label="القسيمة"
                    value={paymentPayslipId}
                    options={payslipOptions}
                    onChange={(value) => {
                      paymentIdempotencyRef.current = null;
                      setPaymentPayslipId(value);
                      const row = payablePayslips.find((p) => String(p.id) === value);
                      setPaymentAmount(row ? String(Math.max(0, Number(row.net) - Number(row.amount_paid ?? 0))) : '');
                    }}
                    required
                  />
                </View>
                <View style={styles.fieldCol}>
                  <AppSelect
                    label="الدفع من"
                    value={accountId}
                    options={accountOptions}
                    onChange={(v) => {
                      paymentIdempotencyRef.current = null;
                      setAccountId(v);
                    }}
                    required
                  />
                </View>
              </View>
              <View style={styles.twoColWrap}>
                <View style={styles.fieldCol}>
                  <AppAmountInput
                    label="المبلغ"
                    value={paymentAmount}
                    onChangeText={(v) => {
                      paymentIdempotencyRef.current = null;
                      setPaymentAmount(v);
                    }}
                    required
                  />
                </View>
                <View style={styles.fieldCol}>
                  <AppDatePicker
                    label="تاريخ الصرف"
                    value={paymentPaidAt}
                    onChange={(v) => {
                      paymentIdempotencyRef.current = null;
                      setPaymentPaidAt(v);
                    }}
                  />
                </View>
              </View>
              <AppInput
                label="المرجع (اختياري)"
                value={paymentReference}
                onChangeText={(v) => {
                  paymentIdempotencyRef.current = null;
                  setPaymentReference(v);
                }}
                placeholder="رقم الحوالة أو السند"
              />
              <View style={{ alignSelf: 'flex-start' }}>
                <AppButton
                  title="صرف الدفعة"
                  leftIcon="payments"
                  onPress={() => void paySelectedPayslip()}
                  disabled={busy || !accountId || !paymentPayslipId || Number(paymentAmount) <= 0}
                  loading={busy}
                />
              </View>
            </MadarSurface>
          </MadarSection>
        ) : null}

        <MadarSection title={`القسائم (${payslips.length})`}>
          {payslips.length === 0 && !loading ? (
            <MadarSurface>
              <Text style={[styles.empty, { color: c.textMuted }]}>لا توجد قسائم في هذا المسير.</Text>
            </MadarSurface>
          ) : (
            <MadarSurface padded={false}>
              {payslips.map((p, index) => {
                const remaining = Math.max(0, Number(p.net) - Number(p.amount_paid ?? 0));
                const gross =
                  Number((p as { gross?: number | string | null }).gross ?? 0) ||
                  Number(p.base_salary ?? 0) + Number(p.commission_amount ?? 0) + Number(p.incentives_total ?? 0);
                const deductions =
                  Number(p.penalties_total ?? 0) +
                  Number(p.absence_deductions ?? 0) +
                  Number(p.late_deductions ?? 0);
                const isSettled = remaining === 0;
                return (
                  <FinancialRow
                    key={p.id}
                    leading={(
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: radius.md,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isSettled ? c.softSuccess : c.softWarning,
                          borderWidth: StyleSheet.hairlineWidth,
                          borderColor: isSettled ? c.softSuccessBorder : c.softWarningBorder,
                        }}
                      >
                        <AppIcon
                          name="person-outline"
                          size={18}
                          color={isSettled ? c.success : c.warning}
                        />
                      </View>
                    )}
                    primary={p.user?.name ?? `\u2066#${p.id}\u2069`}
                    secondary={[
                      `إجمالي ${money(gross)}`,
                      `أساسي ${money(p.base_salary)}`,
                      Number(p.commission_amount ?? 0) > 0 ? `عمولة ${money(p.commission_amount)}` : null,
                      Number(p.incentives_total ?? 0) > 0 ? `حوافز ${money(p.incentives_total)}` : null,
                    ].filter(Boolean).join('\u200F · \u200F')}
                    meta={[
                      deductions > 0 ? `استقطاعات ${money(deductions)}` : 'بدون استقطاعات',
                      `مدفوع ${money(p.amount_paid ?? 0)}`,
                      remaining > 0 ? `متبقي ${money(remaining)}` : 'مسدد بالكامل',
                    ].join('\u200F · \u200F')}
                    amount={Number(p.net ?? 0)}
                    currency={currencyLabel}
                    amountTone={isSettled ? 'positive' : 'default'}
                    showDivider={index < payslips.length - 1}
                    status={
                      <AppBadge
                        label={isSettled ? 'مسدد' : remaining < Number(p.net) ? 'جزئي' : 'غير مسدد'}
                        tone={isSettled ? 'success' : 'warning'}
                      />
                    }
                  />
                );
              })}
            </MadarSurface>
          )}
        </MadarSection>

        {allPayments.length > 0 ? (
          <MadarSection title={`سجل دفعات المسير (${allPayments.length})`}>
            <MadarSurface padded={false}>
              {allPayments.map((pay, idx) => {
                const payslipUser = payslips.find((ps) => Number(ps.id) === Number(pay.payslip_id))?.user?.name;
                const accountName = pay.financial_account?.name ?? pay.vault?.name ?? 'حساب مالي';
                const isReversed = Boolean(pay.is_reversed) || pay.status === 'reversed';
                const isReversal = Boolean(pay.is_reversal);
                const canRevRow = canPayOnly && !isReversed && !isReversal;
                return (
                  <FinancialRow
                    key={String(pay.id ?? idx)}
                    leading={(
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: radius.md,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isReversed ? c.softDanger : c.softSuccess,
                          borderWidth: StyleSheet.hairlineWidth,
                          borderColor: isReversed ? c.softDangerBorder : c.softSuccessBorder,
                        }}
                      >
                        <AppIcon
                          name={isReversed ? 'undo' : 'south-west'}
                          size={18}
                          color={isReversed ? c.danger : c.success}
                        />
                      </View>
                    )}
                    primary={payslipUser ?? `قسيمة \u2066#${pay.payslip_id ?? '—'}\u2069`}
                    secondary={[
                      `\u2068${accountName}\u2069`,
                      pay.paid_at ? calendarDateText(String(pay.paid_at)) : pay.created_at ? dateText(String(pay.created_at)) : null,
                      pay.reference ? `مرجع: \u2066${pay.reference}\u2069` : null,
                    ].filter(Boolean).join('\u200F · \u200F')}
                    amount={Number(pay.amount ?? 0)}
                    currency={currencyLabel}
                    amountTone={isReversed ? 'default' : 'positive'}
                    showDivider={idx < allPayments.length - 1}
                    status={(
                      <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
                        <AppBadge label={isReversed ? 'معكوسة' : 'مصروفة'} tone={isReversed ? 'danger' : 'success'} />
                        {canRevRow ? (
                          <AppButton
                            title="عكس الدفعة"
                            size="sm"
                            variant="dangerGhost"
                            onPress={() => {
                              setReverseReason('');
                              setReverseTarget(pay);
                            }}
                          />
                        ) : null}
                      </View>
                    )}
                  />
                );
              })}
            </MadarSurface>
          </MadarSection>
        ) : null}

        <AppBottomSheet
          visible={Boolean(reverseTarget)}
          onClose={() => !reverseBusy && setReverseTarget(null)}
          title="عكس دفعة الراتب"
          size="form"
          footer={(
            <View style={{ ...flexRow, gap: spacing.sm }}>
              <AppButton
                title="إلغاء"
                variant="secondary"
                style={{ flex: 1 }}
                disabled={reverseBusy}
                onPress={() => setReverseTarget(null)}
              />
              <AppButton
                title="تأكيد عكس الدفعة"
                variant="danger"
                style={{ flex: 2 }}
                loading={reverseBusy}
                disabled={reverseReason.trim().length < 3 || reverseBusy}
                onPress={() => void submitReversePayment()}
              />
            </View>
          )}
        >
          <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
            <AppBanner
              tone="danger"
              message={`سيتم عكس دفعة بمبلغ ${money(reverseTarget?.amount ?? 0)} ${currencyLabel} وإنشاء قيد مالي معاكس.`}
            />
            <AppInput
              label="سبب عكس الدفعة *"
              value={reverseReason}
              onChangeText={setReverseReason}
              multiline
              placeholder="أدخل سبب العكس (٣ أحرف على الأقل)"
            />
          </View>
        </AppBottomSheet>
      </ScrollView>

      <ConfirmDialog
        visible={Boolean(confirmAction)}
        title={confirmTitle}
        message={confirmMessage}
        confirmLabel={confirmAction === 'cancel' ? 'إلغاء المسير' : 'تأكيد'}
        variant={confirmAction === 'cancel' ? 'danger' : 'primary'}
        loading={busy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void act(confirmAction!)}
      />
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  kpiGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  kpiCard: { flex: 1, minWidth: 180 },
  twoColWrap: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  fieldCol: { flex: 1, minWidth: 200 },
  empty: { textAlign: 'center', paddingVertical: spacing.md },
});

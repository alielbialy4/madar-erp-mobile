import React, { useCallback, useEffect, useMemo, useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { posRegistersAPI, type MobileRegisterSession } from '@/api/posRegisters';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBanner, useToast } from '@/components/feedback';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppAmountInput, AppButton, AppIcon, AppInput, AppText as Text } from '@/components/ui';
import {
  DenseRow,
  DocumentHeader,
  FinancialValue,
  MadarSection,
  MadarSurface,
  MetricBlock,
  QuickActionBar,
} from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { setActiveRegisterSessionId, getActiveRegisterSessionId } from '@/services/storage/registerSessionContext';
import { normalizeApiError } from '@/utils/errors';
import { dateText, money, numberText } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

function finiteNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

const statusLabel = (status: string) =>
  ({ open: 'مفتوحة', closed: 'مغلقة', force_closed: 'إغلاق قسري' })[status] ?? status;
const statusTone = (status: string): 'success' | 'info' | 'danger' | 'neutral' =>
  status === 'open' ? 'info' : status === 'force_closed' ? 'danger' : status === 'closed' ? 'success' : 'neutral';

type MetricEntry = [string, string | boolean | null];

function metricLabel(key: string): string {
  const labels: Record<string, string> = {
    opening_cash: 'نقدية الافتتاح',
    cash_sales: 'المبيعات نقداً',
    cash_refunds: 'المرتجعات نقداً',
    cash_in: 'حركات نقدية واردة',
    cash_out: 'حركات نقدية صادرة',
    cash_drops: 'توريد للخزنة',
    expenses: 'مصروفات من الدرج',
    debt_cash: 'تحصيل ديون العملاء نقداً',
    layaway_cash: 'تحصيل أقساط نقداً',
    wallet_deposits: 'إيداعات محفظة العملاء',
    wallet_withdrawals: 'مسحوبات محفظة العملاء',
    cod_cash: 'تحصيل توصيل (COD) نقداً',
    card_sales: 'مبيعات البطاقات',
    wallet_sales: 'مبيعات المحافظ',
    instapay_sales: 'مبيعات إنستا باي',
    credit_sales: 'مبيعات آجلة',
    electronic_sales: 'المبيعات الإلكترونية',
    bank_transfer_sales: 'التحويلات البنكية',
    payment_gateway_sales: 'مبيعات بوابة الدفع',
    card_tips: 'إكراميات البطاقات',
    refunds: 'المرتجعات',
    payouts: 'مدفوعات صادرة',
    cash_movements_in: 'حركات نقدية واردة',
    cash_movements_out: 'حركات نقدية صادرة',
    net_cash_movement: 'صافي حركة النقد',
    change_given: 'الباقي المصروف',
    expected_cash: 'النقد المتوقع',
    expected_cash_snapshot: 'لقطة النقد المتوقع',
    current_expected_cash: 'النقد المتوقع الحالي',
    original_close_expected: 'المتوقع عند الإغلاق الأول',
    reconciliation_expected_cash: 'النقد المتوقع للمطابقة',
    counted_cash: 'النقد المعدود',
    variance: 'الفرق',
    late_sync_cash_delta: 'فرق المزامنة المتأخرة',
    deposits: 'إيداعات',
    withdrawals: 'مسحوبات',
  };
  return labels[key] ?? key;
}

function timelineLabel(type: string): string {
  const labels: Record<string, string> = {
    session_opened: 'افتتاح الجلسة',
    session_closed: 'إغلاق الجلسة',
    session_force_closed: 'إغلاق قسري للجلسة',
    drawer_opening_cash: 'نقدية الافتتاح',
    drawer_closing_count: 'جرد النقد عند الإغلاق',
    drawer_force_close: 'إغلاق قسري للجلسة',
    drawer_cash_sale: 'تحصيل مبيعات نقدي',
    drawer_cash_refund: 'رد مرتجع نقدي',
    drawer_expense: 'صرف مصروف من الدرج',
    drawer_expense_from_drawer: 'صرف مصروف من الدرج',
    drawer_debt_collection: 'تحصيل مديونية عميل',
    drawer_layaway_payment: 'تحصيل دفعة تقسيط',
    drawer_wallet_deposit: 'شحن محفظة عميل نقداً',
    drawer_wallet_withdrawal: 'سحب محفظة عميل نقداً',
    drawer_cod_settlement: 'توريد تحصيل توصيل (COD)',
    drawer_delivery_collection: 'توريد تحصيل توصيل (COD)',
    drawer_cash_drop: 'توريد نقدي للخزنة',
    drawer_cash_in: 'حركة نقدية واردة',
    drawer_cash_out: 'حركة نقدية صادرة',
    drawer_cash_movement_in: 'حركة نقدية واردة',
    drawer_cash_movement_out: 'حركة نقدية صادرة',
    late_adjustment: 'تسوية مزامنة متأخرة',
  };
  return labels[type] ?? type;
}

const INFLOW_KEYS = new Set([
  'opening_cash',
  'cash_sales',
  'cash_in',
  'debt_cash',
  'layaway_cash',
  'wallet_deposits',
  'cod_cash',
  'cash_movements_in',
  'deposits',
]);
const OUTFLOW_KEYS = new Set([
  'refunds',
  'cash_refunds',
  'cash_out',
  'cash_drops',
  'expenses',
  'wallet_withdrawals',
  'payouts',
  'cash_movements_out',
  'withdrawals',
]);

export function RegisterSessionDetailScreen({
  route,
  navigation,
}: {
  route: { params: { id: string; branchId?: string } };
  navigation: any;
}) {
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((state) => state.user);
  const activeBranchId = useBranchStore((state) => state.activeBranch?.id);
  const effectiveBranchId = route.params.branchId ?? activeBranchId ?? undefined;
  const canView = hasPermission(user, [
    'view_register_sessions',
    'view_register_session_reconciliation',
    'access_admin_routes',
  ]);
  const canForceClose = hasPermission(user, [
    'force_close_register_session',
    'access_admin_routes',
  ]);
  const sessionId = route.params.id;

  const [session, setSession] = useState<MobileRegisterSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forceCloseOpen, setForceCloseOpen] = useState(false);
  const [forceCountedCash, setForceCountedCash] = useState('');
  const [forceReason, setForceReason] = useState('');
  const [forceBusy, setForceBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSession(await posRegistersAPI.getSession(sessionId, effectiveBranchId));
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId, sessionId]);

  const submitForceClose = async () => {
    const trimmedReason = forceReason.trim();
    if (trimmedReason.length < 3) {
      toast.error('أدخل سبب الإغلاق القسري (3 أحرف على الأقل)');
      return;
    }
    const rawCounted = forceCountedCash.trim().replace(',', '.');
    if (rawCounted === '') {
      toast.error('أدخل النقد المعدود الفعلي (أدخل 0 إذا كان الدرج فارغاً)');
      return;
    }
    const countedNum = Number(rawCounted);
    if (!Number.isFinite(countedNum) || countedNum < 0) {
      toast.error('أدخل النقد المعدود بشكل صحيح');
      return;
    }
    setForceBusy(true);
    try {
      const closed = await posRegistersAPI.forceCloseSession(
        sessionId,
        {
          closing_counted_cash: String(countedNum),
          reason: trimmedReason,
        },
        effectiveBranchId,
      );
      const activeLocal = await getActiveRegisterSessionId();
      if (activeLocal && String(activeLocal) === String(sessionId)) {
        await setActiveRegisterSessionId(null);
      }
      setSession(closed);
      setForceCloseOpen(false);
      setForceReason('');
      toast.success('تم إغلاق جلسة الكاشير قسرياً بنجاح');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setForceBusy(false);
    }
  };

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = useMemo<EntryGroups>(() => {
    const raw = session?.metrics ?? null;
    if (!raw) return { inflow: [], outflow: [], other: [] };
    const inflow: MetricEntry[] = [];
    const outflow: MetricEntry[] = [];
    const other: MetricEntry[] = [];
    for (const [key, value] of Object.entries(raw)) {
      const entry: MetricEntry = [key, value];
      if (INFLOW_KEYS.has(key)) inflow.push(entry);
      else if (OUTFLOW_KEYS.has(key)) outflow.push(entry);
      else other.push(entry);
    }
    return { inflow, outflow, other };
  }, [session]);

  if (!canView) {
    return (
      <ListScreenLayout title="تفاصيل جلسة الدرج" subtitle="جلسة صندوق النقد" onBack={navigation.goBack}>
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية متابعة جلسات الأدراج." />
      </ListScreenLayout>
    );
  }

  const varianceValue = session?.effective_variance ?? session?.raw_variance ?? session?.variance ?? null;
  const severity = session?.variance_severity ?? null;
  const numericVariance = Number(varianceValue ?? 0);
  const isOpen = session?.status === 'open';
  const rawDrawerId = session?.drawer?.financial_account_id ?? session?.cash_drawer_financial_account_id ?? '';
  const drawerLabel =
    session?.drawer?.name ||
    (rawDrawerId ? `حساب درج \u2066#${String(rawDrawerId).slice(0, 8).toUpperCase()}\u2069` : '—');
  const rawSessionUuid = String(session?.uuid ?? session?.id ?? sessionId ?? '');
  const shortSessionId = rawSessionUuid ? `#${rawSessionUuid.slice(0, 8).toUpperCase()}` : '—';
  const timeline = session?.timeline ?? [];
  const adjustments = session?.adjustments ?? [];

  const openingCashNum = finiteNumberOrNull(session?.opening_cash ?? session?.metrics?.opening_cash);
  const expectedCashNum = finiteNumberOrNull(session?.current_expected_cash ?? session?.expected_cash ?? session?.expected_cash_snapshot);
  const countedCashNum = !isOpen ? finiteNumberOrNull(session?.counted_cash ?? session?.closing_counted_cash) : null;
  const varianceNum = !isOpen ? finiteNumberOrNull(varianceValue) : null;

  const quickActions: ComponentProps<typeof QuickActionBar>['actions'] = [
    {
      id: 'refresh',
      label: 'تحديث البيانات',
      icon: 'refresh',
      onPress: () => void load(),
    },
    ...(isOpen && canForceClose ? [{
      id: 'force-close',
      label: 'إغلاق قسري للجلسة',
      icon: 'lock' as const,
      tone: 'danger' as const,
      onPress: () => {
        setForceCountedCash('');
        setForceReason('');
        setForceCloseOpen(true);
      },
    }] : []),
  ];

  return (
    <ListScreenLayout
      title="تفاصيل جلسة الدرج"
      subtitle={session?.register ? `\u2066${session.register.code ?? ''}\u2069\u200F · \u200F${session.register.name ?? ''}` : undefined}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {error ? <AppBanner tone="danger" message={error} /> : null}

        {isOpen ? (
          <AppBanner tone="warning" message="الجلسة مفتوحة — العد يكون أعمى عن النقد المتوقع حتى الإغلاق." />
        ) : null}

        {session ? (
          <>
            <MadarSurface style={{ gap: spacing.md }}>
              <DocumentHeader
                title={session.register ? `\u2066${session.register.code ?? ''}\u2069 — ${session.register.name ?? ''}` : 'جلسة درج نقطة بيع'}
                subtitle={[
                  session.cashier?.name ? `الكاشير: ${session.cashier.name}` : null,
                  `الجلسة \u2066${shortSessionId}\u2069`,
                  session.opened_at ? dateText(session.opened_at) : null,
                ].filter(Boolean).join('\u200F · \u200F')}
                statusLabel={statusLabel(session.status)}
                statusTone={statusTone(session.status)}
              />
              {(session.needs_reconciliation_review || session.forced_close) ? (
                <View style={styles.badgeRow}>
                  {session.needs_reconciliation_review ? (
                    <AppBadge label="تحتاج مراجعة" tone="warning" />
                  ) : null}
                  {session.forced_close ? (
                    <AppBadge label="إغلاق قسري" tone="danger" />
                  ) : null}
                </View>
              ) : null}
              <QuickActionBar actions={quickActions} />
            </MadarSurface>

            <View style={styles.kpiGrid}>
              <MetricBlock
                label="نقدية الافتتاح"
                value={openingCashNum ?? '—'}
                currency={openingCashNum != null ? 'ج.م' : undefined}
                level="B"
                style={styles.kpiCard}
              />
              <MetricBlock
                label="النقد المتوقع"
                value={expectedCashNum ?? '—'}
                currency={expectedCashNum != null ? 'ج.م' : undefined}
                level="B"
                tone="info"
                style={styles.kpiCard}
              />
              <MetricBlock
                label="النقد المعدود"
                value={isOpen ? 'بانتظار الجرد' : countedCashNum ?? '—'}
                currency={!isOpen && countedCashNum != null ? 'ج.م' : undefined}
                level="B"
                style={styles.kpiCard}
              />
              <MetricBlock
                label="الفرق"
                value={isOpen ? '—' : varianceNum ?? '—'}
                currency={!isOpen && varianceNum != null ? 'ج.م' : undefined}
                level="B"
                tone={
                  isOpen || varianceNum == null ? 'neutral'
                    : numericVariance === 0 ? 'positive'
                      : numericVariance < 0 ? 'negative'
                        : 'warning'
                }
                style={styles.kpiCard}
              />
            </View>

            <MadarSection title="بيانات الجلسة">
              <MadarSurface style={{ gap: spacing.xs }}>
                <InfoRow
                  label="الدرج"
                  value={session.register ? `\u2066${session.register.code ?? '—'}\u2069\u200F · \u200F${session.register.name ?? '—'}` : '—'}
                />
                <InfoRow label="الحساب النقدي للدرج" value={drawerLabel} />
                <InfoRow label="الكاشير" value={session.cashier?.name ?? '—'} />
                <InfoRow label="وقت الافتتاح" value={session.opened_at ? dateText(session.opened_at) : '—'} />
                <InfoRow label="وقت الإغلاق" value={session.closed_at ? dateText(session.closed_at) : '—'} />
                <InfoRow label="افتتح بواسطة" value={session.opened_by?.name ?? '—'} />
                <InfoRow label="أغلق بواسطة" value={session.closed_by?.name ?? '—'} />
                <InfoRow label="تعديلات متأخرة" value={numberText(session.late_adjustment_count ?? adjustments.length)} />
                <InfoRow label="معرف الجلسة" value={`\u2066${shortSessionId}\u2069`} mono />
              </MadarSurface>
            </MadarSection>

            <MadarSection title="التسوية">
              <MadarSurface style={{ gap: spacing.xs }}>
                <MoneyInfoRow label="المتوقع" raw={session.current_expected_cash ?? session.expected_cash ?? session.expected_cash_snapshot} />
                {isOpen ? (
                  <InfoRow label="المعدود" value="بانتظار الجرد" />
                ) : (
                  <MoneyInfoRow label="المعدود" raw={session.counted_cash ?? session.closing_counted_cash} />
                )}
                {isOpen ? (
                  <InfoRow label="الفرق" value="—" />
                ) : (
                  <MoneyInfoRow
                    label="الفرق"
                    raw={varianceValue}
                    tone={
                      numericVariance === 0 ? 'positive'
                        : numericVariance < 0 ? 'negative'
                          : 'warning'
                    }
                  />
                )}
                {!isOpen && session.raw_variance != null && String(session.raw_variance) !== String(varianceValue ?? '') ? (
                  <MoneyInfoRow label="الفرق الخام" raw={session.raw_variance} />
                ) : null}
                {!isOpen &&
                (session as { original_close_variance?: string | number | null }).original_close_variance != null ? (
                  <MoneyInfoRow
                    label="الفرق عند الإغلاق الأول"
                    raw={(session as { original_close_variance?: string | number | null }).original_close_variance}
                  />
                ) : null}
                {!isOpen && session.late_sync_cash_delta != null ? (
                  <MoneyInfoRow label="فرق المزامنة المتأخرة" raw={session.late_sync_cash_delta} />
                ) : null}
                {!isOpen && session.original_close_expected && session.current_expected_cash && session.original_close_expected !== session.current_expected_cash ? (
                  <MoneyInfoRow label="المتوقع عند الإغلاق الأول" raw={session.original_close_expected} />
                ) : null}
                {!isOpen && severity ? (
                  <InfoRow
                    label="الخطورة"
                    value={({ ok: 'مقبول', warning: 'تحذير', critical: 'حرج' } as Record<string, string>)[severity] ?? severity}
                  />
                ) : null}
              </MadarSurface>
            </MadarSection>

            {metrics.inflow.length > 0 || metrics.outflow.length > 0 || metrics.other.length > 0 ? (
              <MadarSection title="حركة النقد">
                <MadarSurface style={{ gap: spacing.xs }}>
                  {metrics.inflow.map(([key, value]) =>
                    typeof value === 'boolean' ? (
                      <InfoRow key={`in-${key}`} label={metricLabel(key)} value={value ? 'نعم' : 'لا'} />
                    ) : (
                      <MoneyInfoRow key={`in-${key}`} label={metricLabel(key)} raw={value} tone="positive" />
                    ),
                  )}
                  {metrics.outflow.map(([key, value]) =>
                    typeof value === 'boolean' ? (
                      <InfoRow key={`out-${key}`} label={metricLabel(key)} value={value ? 'نعم' : 'لا'} />
                    ) : (
                      <MoneyInfoRow key={`out-${key}`} label={metricLabel(key)} raw={value} tone="negative" />
                    ),
                  )}
                  {metrics.other.map(([key, value]) =>
                    typeof value === 'boolean' ? (
                      <InfoRow key={`o-${key}`} label={metricLabel(key)} value={value ? 'نعم' : 'لا'} />
                    ) : (
                      <MoneyInfoRow key={`o-${key}`} label={metricLabel(key)} raw={value} />
                    ),
                  )}
                </MadarSurface>
              </MadarSection>
            ) : null}

            <MadarSection title="الخط الزمني للجلسة">
              <MadarSurface padded={timeline.length === 0}>
                {timeline.length === 0 ? (
                  <Text style={{ ...textStart, color: c.textMuted }}>لا توجد أحداث مسجلة على الجلسة.</Text>
                ) : (
                  timeline.map((ev, idx) => {
                    const amountNum = finiteNumberOrNull(ev.meta?.amount);
                    const direction = String(ev.meta?.direction ?? '');
                    const signedAmount = amountNum != null && direction === 'out' ? -Math.abs(amountNum) : amountNum;
                    const isOut = direction === 'out';
                    const isIn = direction === 'in';
                    return (
                      <DenseRow
                        key={`${ev.type}-${idx}`}
                        leading={(
                          <View
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: radius.md,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: isOut ? c.softDanger : isIn ? c.softSuccess : c.surfaceMuted,
                              borderWidth: StyleSheet.hairlineWidth,
                              borderColor: isOut ? c.softDangerBorder : isIn ? c.softSuccessBorder : c.borderSubtle,
                            }}
                          >
                            <AppIcon
                              name={isOut ? 'north-east' : isIn ? 'south-west' : 'schedule'}
                              size={16}
                              color={isOut ? c.danger : isIn ? c.success : c.textMuted}
                            />
                          </View>
                        )}
                        primary={timelineLabel(ev.type)}
                        secondary={ev.at ? dateText(ev.at) : undefined}
                        trailing={
                          signedAmount != null ? (
                            <FinancialValue
                              amount={signedAmount}
                              currency="ج.م"
                              level="inline"
                              showSign={isIn || isOut}
                              tone={isOut ? 'negative' : isIn ? 'positive' : 'default'}
                            />
                          ) : undefined
                        }
                        showDivider={idx < timeline.length - 1}
                      />
                    );
                  })
                )}
              </MadarSurface>
            </MadarSection>

            <MadarSection title="التسويات المتأخرة">
              <MadarSurface padded={adjustments.length === 0}>
                {adjustments.length === 0 ? (
                  <Text style={{ ...textStart, color: c.textMuted }}>لا توجد تسويات متأخرة على هذه الجلسة.</Text>
                ) : (
                  adjustments.map((adj, index) => {
                    const isCredit = adj.direction === 'in' || adj.direction === 'credit';
                    const resolved = adj.review_status === 'resolved' || adj.review_status === 'reviewed';
                    return (
                      <DenseRow
                        key={adj.id}
                        primary={`${isCredit ? 'وارد (+)' : 'صادر (−)'} ${money(adj.amount)}`}
                        secondary={[
                          adj.reason ? `السبب: ${adj.reason}` : null,
                          adj.review_note ? `ملاحظة المراجعة: ${adj.review_note}` : null,
                          adj.reviewed_at ? `تاريخ المراجعة: ${dateText(adj.reviewed_at)}` : null,
                        ].filter(Boolean).join('\u200F · \u200F')}
                        status={
                          <AppBadge
                            label={resolved ? 'تمت المراجعة' : 'قيد المراجعة'}
                            tone={resolved ? 'success' : 'warning'}
                          />
                        }
                        showDivider={index < adjustments.length - 1}
                      />
                    );
                  })
                )}
              </MadarSurface>
            </MadarSection>
          </>
        ) : (
          !loading ? <AppBanner tone="danger" message="تعذر تحميل الجلسة." /> : null
        )}
      </ScrollView>

      <AppBottomSheet
        visible={forceCloseOpen}
        onClose={() => !forceBusy && setForceCloseOpen(false)}
        title="إغلاق قسري لجلسة الكاشير"
        size="form"
        footer={(
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              style={{ flex: 1 }}
              disabled={forceBusy}
              onPress={() => setForceCloseOpen(false)}
            />
            <AppButton
              title="تأكيد الإغلاق القسري"
              variant="danger"
              style={{ flex: 2 }}
              loading={forceBusy}
              onPress={() => void submitForceClose()}
            />
          </View>
        )}
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          <AppBanner
            tone="warning"
            message={`سيتم إغلاق جلسة «${session?.cashier?.name ?? 'الكاشير'}» قسرياً وتحرير الصندوق لفتح جلسة جديدة.`}
          />
          <AppAmountInput
            label="النقد المعدود الفعلي"
            value={forceCountedCash}
            onChangeText={setForceCountedCash}
            required
          />
          <AppInput
            label="سبب الإغلاق القسري"
            value={forceReason}
            onChangeText={setForceReason}
            multiline
            required
            placeholder="مثال: انتهاء دوام الكاشير وتسليم الصندوق للمشرف"
          />
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

type EntryGroups = {
  inflow: [string, string | boolean | null][];
  outflow: [string, string | boolean | null][];
  other: [string, string | boolean | null][];
};

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.infoRow, { borderBottomColor: c.borderSubtle }]}>
      <Text style={[styles.infoLabel, { color: c.textMuted }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: c.text }, mono ? styles.mono : undefined]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function MoneyInfoRow({
  label,
  raw,
  tone,
}: {
  label: string;
  raw: unknown;
  tone?: 'positive' | 'negative' | 'warning';
}) {
  const c = useColors();
  const num = finiteNumberOrNull(raw);
  if (num == null) {
    return <InfoRow label={label} value="—" />;
  }
  const fvTone = tone === 'warning' ? 'accent' : (tone ?? 'default');
  return (
    <View style={[styles.infoRow, { borderBottomColor: c.borderSubtle }]}>
      <Text style={[styles.infoLabel, { color: c.textMuted }]}>{label}</Text>
      <FinancialValue amount={num} currency="ج.م" level="inline" tone={fvTone} />
    </View>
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
  badgeRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
  kpiGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  kpiCard: { flex: 1, minWidth: 165 },
  infoRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  infoLabel: { ...textStart, flexShrink: 1, fontSize: typography.small },
  infoValue: { fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.small },
  mono: { fontVariant: ['tabular-nums'] },
});

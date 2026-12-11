import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { posRegistersAPI, type MobileRegisterSession } from '@/api/posRegisters';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBanner, useToast } from '@/components/feedback';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppButton, AppInput, AppText as Text } from '@/components/ui';
import { DenseRow, MadarSection } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { setActiveRegisterSessionId, getActiveRegisterSessionId } from '@/services/storage/registerSessionContext';
import { normalizeApiError } from '@/utils/errors';
import { dateText, money, numberText } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

const moneyOrDash = (value: unknown) =>
  value === null || value === undefined || value === '' ? '—' : money(value);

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
  const toast = useToast();
  const user = useAuthStore((state) => state.user);
  const activeBranchId = useBranchStore((state) => state.activeBranch?.id);
  const effectiveBranchId = route.params.branchId ?? activeBranchId ?? undefined;
  const canView = hasPermission(user, [
    'view_register_session_reconciliation',
    'access_admin_routes',
    'manage_shifts',
  ]);
  const canForceClose = hasPermission(user, [
    'force_close_register_session',
    'manage_shifts',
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
    const countedNum = Number((forceCountedCash || '0').replace(',', '.'));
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
  const drawerLabel =
    session?.drawer?.name ||
    session?.drawer?.financial_account_id ||
    session?.cash_drawer_financial_account_id ||
    '—';
  const timeline = session?.timeline ?? [];
  const adjustments = session?.adjustments ?? [];

  return (
    <ListScreenLayout
      title="تفاصيل جلسة الدرج"
      subtitle={session?.register ? `${session.register.code ?? ''} · ${session.register.name ?? ''}` : undefined}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      {error ? <AppBanner tone="danger" message={error} /> : null}

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        {isOpen ? (
          <View style={{ gap: spacing.sm }}>
            <AppBanner tone="warning" message="الجلسة مفتوحة — العد يكون أعمى عن النقد المتوقع حتى الإغلاق." />
            {canForceClose ? (
              <AppButton
                title="إغلاق قسري للجلسة (صلاحية المدير)"
                variant="danger"
                onPress={() => {
                  setForceCountedCash(
                    String(
                      session?.current_expected_cash ??
                        session?.expected_cash ??
                        session?.opening_cash ??
                        '0',
                    ),
                  );
                  setForceReason('');
                  setForceCloseOpen(true);
                }}
              />
            ) : null}
          </View>
        ) : null}

        {session ? (
          <>
            <View style={styles.badgeRow}>
              <AppBadge label={statusLabel(session.status)} tone={statusTone(session.status)} />
              {session.needs_reconciliation_review ? (
                <AppBadge label="تحتاج مراجعة" tone="warning" />
              ) : null}
              {session.forced_close ? (
                <AppBadge label="إغلاق قسري" tone="danger" />
              ) : null}
            </View>

            <MadarSection title="بيانات الجلسة">
              <View style={{ gap: spacing.xs }}>
                <InfoRow
                  label="الدرج"
                  value={session.register ? `${session.register.code ?? '—'} · ${session.register.name ?? '—'}` : '—'}
                />
                <InfoRow label="الحساب النقدي للدرج" value={drawerLabel} />
                <InfoRow label="الكاشير" value={session.cashier?.name ?? '—'} />
                <InfoRow label="وقت الافتتاح" value={session.opened_at ? dateText(session.opened_at) : '—'} />
                <InfoRow label="وقت الإغلاق" value={session.closed_at ? dateText(session.closed_at) : '—'} />
                <InfoRow label="افتتح بواسطة" value={session.opened_by?.name ?? '—'} />
                <InfoRow label="أغلق بواسطة" value={session.closed_by?.name ?? '—'} />
                <InfoRow label="تعديلات متأخرة" value={numberText(session.late_adjustment_count ?? adjustments.length)} />
                <InfoRow label="معرف الجلسة" value={session.uuid ?? session.id ?? '—'} mono />
              </View>
            </MadarSection>

            <MadarSection title="التسوية">
              <View style={{ gap: spacing.xs }}>
                <InfoRow label="المتوقع" value={moneyOrDash(session.current_expected_cash ?? session.expected_cash ?? session.expected_cash_snapshot)} />
                <InfoRow
                  label="المعدود"
                  value={isOpen ? 'بانتظار الجرد' : moneyOrDash(session.counted_cash ?? session.closing_counted_cash)}
                />
                <InfoRow
                  label="الفرق"
                  value={isOpen ? '—' : moneyOrDash(varianceValue)}
                  tone={
                    !isOpen && numericVariance === 0
                      ? 'positive'
                      : numericVariance < 0
                        ? 'negative'
                        : numericVariance > 0
                          ? 'warning'
                          : undefined
                  }
                />
                {!isOpen && session.raw_variance != null && String(session.raw_variance) !== String(varianceValue ?? '') ? (
                  <InfoRow label="الفرق الخام" value={moneyOrDash(session.raw_variance)} />
                ) : null}
                {!isOpen &&
                (session as { original_close_variance?: string | number | null }).original_close_variance != null ? (
                  <InfoRow
                    label="الفرق عند الإغلاق الأول"
                    value={moneyOrDash(
                      (session as { original_close_variance?: string | number | null }).original_close_variance,
                    )}
                  />
                ) : null}
                {!isOpen && session.late_sync_cash_delta != null ? (
                  <InfoRow label="فرق المزامنة المتأخرة" value={moneyOrDash(session.late_sync_cash_delta)} />
                ) : null}
                {!isOpen && session.original_close_expected && session.current_expected_cash && session.original_close_expected !== session.current_expected_cash ? (
                  <InfoRow label="المتوقع عند الإغلاق الأول" value={moneyOrDash(session.original_close_expected)} />
                ) : null}
                {!isOpen && severity ? (
                  <InfoRow
                    label="الخطورة"
                    value={({ ok: 'مقبول', warning: 'تحذير', critical: 'حرج' } as Record<string, string>)[severity] ?? severity}
                  />
                ) : null}
              </View>
            </MadarSection>

            {metrics.inflow.length > 0 || metrics.outflow.length > 0 || metrics.other.length > 0 ? (
              <MadarSection title="حركة النقد">
                <View style={{ gap: spacing.xs }}>
                  {metrics.inflow.map(([key, value]) => (
                    <InfoRow key={`in-${key}`} label={metricLabel(key)} value={typeof value === 'boolean' ? (value ? 'نعم' : 'لا') : moneyOrDash(value)} tone="positive" />
                  ))}
                  {metrics.outflow.map(([key, value]) => (
                    <InfoRow key={`out-${key}`} label={metricLabel(key)} value={typeof value === 'boolean' ? (value ? 'نعم' : 'لا') : moneyOrDash(value)} tone="negative" />
                  ))}
                  {metrics.other.map(([key, value]) => (
                    <InfoRow key={`o-${key}`} label={metricLabel(key)} value={typeof value === 'boolean' ? (value ? 'نعم' : 'لا') : moneyOrDash(value)} />
                  ))}
                </View>
              </MadarSection>
            ) : null}

            <MadarSection title="الخط الزمني للجلسة">
              {timeline.length === 0 ? (
                <Text>لا توجد أحداث مسجلة على الجلسة.</Text>
              ) : (
                <View style={{ gap: spacing.xs }}>
                  {timeline.map((ev, idx) => {
                    const amount = ev.meta?.amount;
                    const direction = String(ev.meta?.direction ?? '');
                    return (
                      <DenseRow
                        key={`${ev.type}-${idx}`}
                        primary={timelineLabel(ev.type)}
                        secondary={ev.at ? dateText(ev.at) : undefined}
                        trailing={
                          amount != null && String(amount) !== '' ? (
                            <Text>{`${direction === 'out' ? '−' : direction === 'in' ? '+' : ''}${money(amount)}`}</Text>
                          ) : undefined
                        }
                      />
                    );
                  })}
                </View>
              )}
            </MadarSection>

            <MadarSection title="التسويات المتأخرة">
              {adjustments.length === 0 ? (
                <Text>لا توجد تسويات متأخرة على هذه الجلسة.</Text>
              ) : (
                <View style={{ gap: spacing.xs }}>
                  {adjustments.map((adj) => {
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
                        ].filter(Boolean).join(' · ')}
                        status={
                          <AppBadge
                            label={resolved ? 'تمت المراجعة' : 'قيد المراجعة'}
                            tone={resolved ? 'success' : 'warning'}
                          />
                        }
                      />
                    );
                  })}
                </View>
              )}
            </MadarSection>

            <AppButton title="تحديث" variant="outline" onPress={() => void load()} loading={loading} />
          </>
        ) : (
          !loading ? <AppBanner tone="danger" message="تعذر تحميل الجلسة." /> : null
        )}
      </ScrollView>

      <AppBottomSheet
        visible={forceCloseOpen}
        onClose={() => !forceBusy && setForceCloseOpen(false)}
        title="إغلاق قسري لجلسة الكاشير"
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <AppBanner
            tone="warning"
            message={`سيتم إغلاق جلسة «${session?.cashier?.name ?? 'الكاشير'}» قسرياً وتحرير الصندوق لفتح جلسة جديدة.`}
          />
          <AppInput
            label="النقد المعدود الفعلي *"
            value={forceCountedCash}
            onChangeText={setForceCountedCash}
            keyboardType="decimal-pad"
          />
          <AppInput
            label="سبب الإغلاق القسري *"
            value={forceReason}
            onChangeText={setForceReason}
            multiline
            placeholder="مثال: انتهاء دوام الكاشير وتسليم الصندوق للمشرف"
          />
          <AppButton
            title="تأكيد الإغلاق القسري"
            variant="danger"
            loading={forceBusy}
            onPress={() => void submitForceClose()}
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

function InfoRow({ label, value, mono, tone }: { label: string; value: string; mono?: boolean; tone?: 'positive' | 'negative' | 'warning' }) {
  const c = useColors();
  const toneColor =
    tone === 'positive' ? c.metricPositive
      : tone === 'negative' ? c.metricNegative
        : tone === 'warning' ? c.warning
          : undefined;
  return (
    <View style={[styles.infoRow, { borderBottomColor: c.borderSubtle }]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[mono ? styles.mono : undefined, toneColor ? { color: toneColor } : undefined]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badgeRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
  infoRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  infoLabel: { flexShrink: 1 },
  mono: { fontVariant: ['tabular-nums'] },
});

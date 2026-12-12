import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { posRegistersAPI, type RegisterManagerDashboard } from '@/api/posRegisters';
import { shiftsAPI } from '@/api/shifts';
import type { ShiftListRow } from '@/types/shifts';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppButton, AppIcon, AppSelect } from '@/components/ui';
import { DenseRow, FinancialValue, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText, money } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

const moneyOrDash = (value: unknown) =>
  value === null || value === undefined || value === '' ? '—' : money(value);

function finiteNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

const RECONCILIATION_STATUS_LABELS_AR: Record<string, string> = {
  open: 'مفتوحة',
  closed: 'مغلقة',
  ok: 'مطابق',
  matched: 'مطابق',
  review_required: 'تتطلب مراجعة',
  pending_offline: 'معلق أوفلاين',
  shortage: 'عجز',
  overage: 'زيادة',
  idle: 'خامل',
};

const SEVERITY_LABELS_AR: Record<string, string> = {
  ok: 'مقبول',
  warning: 'تحذير',
  critical: 'حرج',
};

function reconciliationStatusLabel(status?: string | null): string | undefined {
  if (!status) return undefined;
  return RECONCILIATION_STATUS_LABELS_AR[status] ?? status;
}

export function RegisterManagerDashboardScreen({
  navigation,
  route,
}: {
  navigation: any;
  route?: { params?: { shiftId?: string; branchId?: string } };
}) {
  const c = useColors();
  const routeShiftId = route?.params?.shiftId ?? '';
  const routeBranchId = route?.params?.branchId ?? '';
  const user = useAuthStore((state) => state.user);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const viewMode = useBranchStore((state) => state.viewMode);
  const canView = hasPermission(user, [
    'view_register_session_reconciliation',
    'access_admin_routes',
  ]);

  const [availableShifts, setAvailableShifts] = useState<ShiftListRow[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState<string>(routeShiftId);
  const [data, setData] = useState<RegisterManagerDashboard | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadShiftsAndPick = useCallback(async () => {
    if (!canView) return;
    setError(null);
    try {
      const branchId = viewMode === 'branch' ? activeBranch?.id ?? undefined : undefined;
      const [listRes, currentRes] = await Promise.all([
        shiftsAPI.list({
          page: 1,
          per_page: 100,
          mode: 'multi_register',
          ...(branchId ? { branch_id: branchId } : {}),
        }),
        branchId ? shiftsAPI.current(branchId).catch(() => null) : Promise.resolve(null),
      ]);
      const rows = extractArray<ShiftListRow>(listRes);
      setAvailableShifts(rows);
      const preferred = routeShiftId || currentRes?.data?.id || '';
      setSelectedShiftId((current) => {
        if (preferred && rows.some((s) => s.id === preferred)) return preferred;
        if (current && rows.some((s) => s.id === current)) return current;
        return rows[0]?.id || preferred || '';
      });
    } catch (err) {
      setError(normalizeApiError(err).message);
    }
  }, [activeBranch?.id, canView, routeShiftId, viewMode]);

  const selectedShiftRow = useMemo(
    () => availableShifts.find((s) => s.id === selectedShiftId) ?? null,
    [availableShifts, selectedShiftId],
  );
  const selectedShiftBranchId =
    selectedShiftRow?.branch_id ??
    (selectedShiftRow?.branch as { id?: string } | undefined)?.id ??
    (routeBranchId || activeBranch?.id || undefined);

  const loadDashboard = useCallback(async () => {
    if (!canView || !selectedShiftId) {
      setData(null);
      return;
    }
    if (!selectedShiftBranchId) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setData(await posRegistersAPI.getManagerDashboard(selectedShiftId, selectedShiftBranchId));
    } catch (err) {
      setError(normalizeApiError(err).message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [canView, selectedShiftBranchId, selectedShiftId]);

  useEffect(() => {
    void loadShiftsAndPick();
  }, [loadShiftsAndPick]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const shiftOptions = useMemo(
    () =>
      availableShifts.map((s) => ({
        value: s.id,
        label: [
          s.branch?.name ?? '—',
          `وردية \u2066#${s.shift_no ?? '—'}\u2069`,
          s.user?.name ?? '—',
          dateText(s.opened_at),
        ].join('\u200F · \u200F'),
      })),
    [availableShifts],
  );

  if (!canView) {
    return (
      <ListScreenLayout title="لوحة إدارة الأدراج" subtitle="متابعة جلسات صناديق النقد" onBack={navigation.goBack}>
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية متابعة جلسات الأدراج." />
      </ListScreenLayout>
    );
  }

  const rollup = data?.rollup ?? null;
  const countComplete = Boolean(rollup?.is_count_complete);
  const expectedNum = finiteNumberOrNull(rollup?.expected_cash);
  const countedNum = countComplete ? finiteNumberOrNull(rollup?.counted_cash) : null;
  const netVarianceNum = countComplete ? finiteNumberOrNull(rollup?.raw_variance ?? rollup?.variance) : null;
  const shortageNum = countComplete ? finiteNumberOrNull(rollup?.total_shortage) : null;
  const overageNum = countComplete ? finiteNumberOrNull(rollup?.total_overage) : null;

  return (
    <ListScreenLayout
      title="لوحة إدارة الأدراج"
      subtitle="النقد المتوقع لكل درج على حدة — دون دمج افتراضي للأدراج"
      onBack={navigation.goBack}
      onRefresh={() => {
        void loadShiftsAndPick();
        void loadDashboard();
      }}
      refreshing={loading}
      hero={{
        eyebrow: 'الورديات',
        title: 'الأدراج المتعددة',
        subtitle: selectedShiftRow
          ? `${selectedShiftRow.branch?.name ?? ''}\u200F · \u200Fالوردية \u2066#${selectedShiftRow.shift_no ?? selectedShiftRow.id.slice(0, 8)}\u2069`
          : selectedShiftId
            ? `الوردية \u2066#${selectedShiftId.slice(0, 8)}\u2069`
            : 'لا توجد ورديات أدراج متعددة',
        stats: data ? [
          { label: 'جلسات مفتوحة', value: data.open_session_count ?? 0, tone: (data.open_session_count ?? 0) > 0 ? 'success' : 'default' },
          { label: 'تتطلب مراجعة', value: data.review_required_count ?? 0, tone: (data.review_required_count ?? 0) > 0 ? 'warning' : 'default' },
          { label: 'الأدراج', value: (data.registers ?? []).length },
        ] : undefined,
        actions: (
          <AppButton
            title="مراجعة التسويات"
            variant="secondary"
            size="sm"
            leftIcon="fact-check"
            onPress={() => navigation.navigate('RegisterReconciliation')}
          />
        ),
        compact: true,
      }}
      filters={
        shiftOptions.length > 0 ? (
          <View style={styles.maxContainer}>
            <AppSelect
              label="اختر الوردية"
              value={selectedShiftId}
              options={shiftOptions}
              onChange={(val) => setSelectedShiftId(val || '')}
            />
          </View>
        ) : undefined
      }
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {error ? <AppBanner tone="danger" message={error} /> : null}

        {!selectedShiftId && !loading ? (
          <AppBanner tone="info" message="افتح أو اختر وردية بنمط الأدراج المتعددة لعرض ملخص الأدراج." />
        ) : null}

        {selectedShiftId && data ? (
          <>
            <View style={styles.badgeRow}>
              <AppBadge label={`جلسات مفتوحة: ${data.open_session_count ?? 0}`} tone="default" />
              <AppBadge label={`تتطلب مراجعة: ${data.review_required_count ?? 0}`} tone="warning" />
              <AppBadge label={`معلق أوفلاين: ${data.server_pending_offline_count ?? 0}`} tone="neutral" />
              {rollup?.variance_severity ? (
                <AppBadge
                  label={`الخطورة: ${SEVERITY_LABELS_AR[rollup.variance_severity] ?? rollup.variance_severity}`}
                  tone={rollup.variance_severity === 'critical' ? 'danger' : rollup.variance_severity === 'warning' ? 'warning' : 'success'}
                />
              ) : null}
            </View>

            {rollup ? (
              <MadarSection title="إجمالي الوردية">
                <View style={styles.kpiGrid}>
                  <MetricBlock
                    label="المتوقع"
                    value={expectedNum ?? '—'}
                    currency={expectedNum != null ? 'ج.م' : undefined}
                    level="B"
                    style={styles.kpiCard}
                  />
                  <MetricBlock
                    label="المعدود"
                    value={countedNum ?? '—'}
                    currency={countedNum != null ? 'ج.م' : undefined}
                    level="B"
                    style={styles.kpiCard}
                  />
                  <MetricBlock
                    label="الصافي"
                    value={netVarianceNum ?? '—'}
                    currency={netVarianceNum != null ? 'ج.م' : undefined}
                    level="B"
                    tone={
                      netVarianceNum == null ? 'neutral'
                        : netVarianceNum < 0 ? 'negative'
                          : netVarianceNum > 0 ? 'warning'
                            : 'positive'
                    }
                    style={styles.kpiCard}
                  />
                  <MetricBlock
                    label="العجز"
                    value={shortageNum ?? '—'}
                    currency={shortageNum != null ? 'ج.م' : undefined}
                    level="B"
                    tone={shortageNum != null && shortageNum > 0 ? 'negative' : 'neutral'}
                    style={styles.kpiCard}
                  />
                  <MetricBlock
                    label="الزيادة"
                    value={overageNum ?? '—'}
                    currency={overageNum != null ? 'ج.م' : undefined}
                    level="B"
                    tone={overageNum != null && overageNum > 0 ? 'warning' : 'neutral'}
                    style={styles.kpiCard}
                  />
                </View>
                {countComplete
                && Number(rollup.raw_variance ?? rollup.variance ?? 0) === 0
                && Boolean(rollup.has_individual_variances) ? (
                  <AppBanner
                    tone="warning"
                    message={`صافي الوردية متوازن لكن توجد فروقات فردية بين الأدراج — عجز ${moneyOrDash(rollup.total_shortage)} وزيادة ${moneyOrDash(rollup.total_overage)}.`}
                  />
                ) : null}
              </MadarSection>
            ) : null}

            {(data.registers ?? []).length > 0 ? (
              <MadarSection title="الأدراج">
                <MadarSurface padded={false}>
                  {(data.registers ?? []).map((r, index) => {
                    const isOpenReg = Boolean(r.current_session) || r.reconciliation_status === 'open';
                    const expVal = finiteNumberOrNull(r.current_session?.expected_cash);
                    return (
                      <DenseRow
                        key={r.uuid}
                        leading={(
                          <View
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: radius.md,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: isOpenReg ? c.softInfo : c.surfaceMuted,
                              borderWidth: StyleSheet.hairlineWidth,
                              borderColor: isOpenReg ? c.softInfoBorder : c.borderSubtle,
                            }}
                          >
                            <AppIcon
                              name="point-of-sale"
                              size={18}
                              color={isOpenReg ? c.info : c.textMuted}
                            />
                          </View>
                        )}
                        primary={`\u2066${r.code}\u2069 — ${r.name ?? ''}`}
                        secondary={
                          r.current_session
                            ? `الكاشير: ${r.current_session.cashier?.name ?? '—'}`
                            : 'خامل — لا توجد جلسة مفتوحة حالياً'
                        }
                        meta={reconciliationStatusLabel(r.reconciliation_status)}
                        trailing={expVal != null ? <FinancialValue amount={expVal} currency="ج.م" level="inline" /> : undefined}
                        status={
                          r.reconciliation_status && r.reconciliation_status !== 'ok'
                            ? (
                              <AppBadge
                                label={reconciliationStatusLabel(r.reconciliation_status) ?? r.reconciliation_status}
                                tone={r.reconciliation_status === 'open' ? 'info' : 'warning'}
                              />
                            )
                            : undefined
                        }
                        showDivider={index < (data.registers?.length ?? 0) - 1}
                        onPress={
                          r.current_session
                            ? () =>
                                navigation.navigate('RegisterSessionDetail', {
                                  id: r.current_session!.uuid,
                                  branchId: selectedShiftBranchId,
                                })
                            : undefined
                        }
                      />
                    );
                  })}
                </MadarSurface>
              </MadarSection>
            ) : null}

            {(rollup?.sessions ?? []).length > 0 ? (
              <MadarSection title="جلسات الوردية">
                <MadarSurface padded={false}>
                  {(rollup?.sessions ?? []).map((s, index) => {
                    const isOpen = s.status === 'open';
                    const isForceClosed =
                      s.status === 'force_closed' || Boolean((s as { forced_close?: boolean }).forced_close);
                    const rawSessionVariance = s.effective_variance ?? s.variance;
                    const hasVarianceNumber =
                      rawSessionVariance !== null &&
                      rawSessionVariance !== undefined &&
                      rawSessionVariance !== '' &&
                      Number.isFinite(Number(rawSessionVariance));
                    const shortage = hasVarianceNumber && Number(rawSessionVariance) < 0
                      ? Math.abs(Number(rawSessionVariance))
                      : 0;
                    const overage = hasVarianceNumber && Number(rawSessionVariance) > 0
                      ? Number(rawSessionVariance)
                      : 0;
                    const needsReview = Boolean(s.metrics?.needs_reconciliation_review);
                    const sessExp = finiteNumberOrNull(s.expected_cash ?? s.current_expected_cash);
                    return (
                      <DenseRow
                        key={s.uuid}
                        leading={(
                          <View
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: radius.md,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: isForceClosed || shortage > 0 ? c.softDanger : isOpen ? c.softInfo : c.softSuccess,
                              borderWidth: StyleSheet.hairlineWidth,
                              borderColor: isForceClosed || shortage > 0 ? c.softDangerBorder : isOpen ? c.softInfoBorder : c.softSuccessBorder,
                            }}
                          >
                            <AppIcon
                              name="person-outline"
                              size={18}
                              color={isForceClosed || shortage > 0 ? c.danger : isOpen ? c.info : c.success}
                            />
                          </View>
                        )}
                        primary={`\u2066${s.register?.code ?? 'درج'}\u2069\u200F · \u200F${s.cashier?.name ?? '—'}`}
                        secondary={[
                          `مفتوح ${moneyOrDash(s.opening_cash)}`,
                          `متوقع ${moneyOrDash(s.expected_cash ?? s.current_expected_cash)}`,
                          `معدود ${isOpen ? '—' : moneyOrDash(s.counted_cash)}`,
                        ].join('\u200F · \u200F')}
                        meta={[
                          `تعديلات متأخرة ${s.late_adjustment_count ?? 0}`,
                          `أوفلاين ${s.server_pending_offline_count ?? 0}`,
                          s.last_activity_at ? `آخر نشاط ${dateText(s.last_activity_at)}` : null,
                        ].filter(Boolean).join('\u200F · \u200F')}
                        trailing={sessExp != null ? <FinancialValue amount={sessExp} currency="ج.م" level="inline" /> : undefined}
                        status={
                          <View style={styles.badgeRow}>
                            {isForceClosed ? <AppBadge label="إغلاق قسري" tone="danger" /> : null}
                            {needsReview ? <AppBadge label="مراجعة" tone="warning" /> : null}
                            {isOpen ? (
                              <AppBadge label="مفتوحة" tone="info" />
                            ) : !hasVarianceNumber ? (
                              <AppBadge label="غير متاح" tone="neutral" />
                            ) : shortage > 0 ? (
                              <AppBadge label={`عجز ${moneyOrDash(shortage)}`} tone="danger" />
                            ) : overage > 0 ? (
                              <AppBadge label={`زيادة ${moneyOrDash(overage)}`} tone="warning" />
                            ) : (
                              <AppBadge label="مطابق" tone="success" />
                            )}
                          </View>
                        }
                        showDivider={index < (rollup?.sessions?.length ?? 0) - 1}
                        onPress={() =>
                          navigation.navigate('RegisterSessionDetail', {
                            id: s.uuid,
                            branchId: selectedShiftBranchId,
                          })
                        }
                      />
                    );
                  })}
                </MadarSurface>
              </MadarSection>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  maxContainer: { maxWidth: 1160, width: '100%', alignSelf: 'center' },
  scrollContent: {
    maxWidth: 1160,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  badgeRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
  kpiGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  kpiCard: { flex: 1, minWidth: 165 },
});

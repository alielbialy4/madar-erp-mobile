import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { posRegistersAPI, type RegisterManagerDashboard } from '@/api/posRegisters';
import { shiftsAPI } from '@/api/shifts';
import type { ShiftListRow } from '@/types/shifts';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppButton, AppSelect, AppText as Text } from '@/components/ui';
import { DenseRow, MadarSection } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText, money } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

const moneyOrDash = (value: unknown) =>
  value === null || value === undefined || value === '' ? '—' : money(value);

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
  const routeShiftId = route?.params?.shiftId ?? '';
  const routeBranchId = route?.params?.branchId ?? '';
  const user = useAuthStore((state) => state.user);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const viewMode = useBranchStore((state) => state.viewMode);
  const canView = hasPermission(user, [
    'view_register_session_reconciliation',
    'access_admin_routes',
    'manage_shifts',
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
        label: `${s.branch?.name ?? '—'} · #${s.shift_no ?? '—'} · ${s.user?.name ?? '—'} · ${dateText(s.opened_at)}`,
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
          ? `${selectedShiftRow.branch?.name ?? ''} · الوردية #${selectedShiftRow.shift_no ?? selectedShiftRow.id}`
          : selectedShiftId
            ? `الوردية #${selectedShiftId}`
            : 'لا توجد ورديات أدراج متعددة',
        compact: true,
      }}
      headerRight={
        <AppButton title="مراجعة التسويات" variant="outline" onPress={() => navigation.navigate('RegisterReconciliation')} />
      }
      filters={
        shiftOptions.length > 0 ? (
          <AppSelect
            label="اختر الوردية"
            value={selectedShiftId}
            options={shiftOptions}
            onChange={(val) => setSelectedShiftId(val || '')}
          />
        ) : undefined
      }
    >
      {error ? <AppBanner tone="danger" message={error} /> : null}

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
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
                <View style={{ gap: spacing.xs }}>
                  <DenseRow primary="المتوقع" trailing={<Text>{moneyOrDash(rollup.expected_cash)}</Text>} />
                  <DenseRow
                    primary="المعدود"
                    trailing={<Text>{countComplete ? moneyOrDash(rollup.counted_cash) : '—'}</Text>}
                  />
                  <DenseRow
                    primary="الصافي"
                    trailing={
                      <Text>
                        {countComplete ? moneyOrDash(rollup.raw_variance ?? rollup.variance) : '—'}
                      </Text>
                    }
                  />
                  <DenseRow
                    primary="العجز"
                    trailing={<Text>{countComplete ? moneyOrDash(rollup.total_shortage) : '—'}</Text>}
                  />
                  <DenseRow
                    primary="الزيادة"
                    trailing={<Text>{countComplete ? moneyOrDash(rollup.total_overage) : '—'}</Text>}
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
                <View style={{ gap: spacing.xs }}>
                  {(data.registers ?? []).map((r) => (
                    <DenseRow
                      key={r.uuid}
                      primary={`${r.code} — ${r.name ?? ''}`}
                      secondary={
                        r.current_session
                          ? `الكاشير: ${r.current_session.cashier?.name ?? '—'} · المتوقع ${moneyOrDash(r.current_session.expected_cash)}`
                          : 'خامل'
                      }
                      meta={reconciliationStatusLabel(r.reconciliation_status)}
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
                  ))}
                </View>
              </MadarSection>
            ) : null}

            {(rollup?.sessions ?? []).length > 0 ? (
              <MadarSection title="جلسات الوردية">
                <View style={{ gap: spacing.xs }}>
                  {(rollup?.sessions ?? []).map((s) => {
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
                    return (
                      <DenseRow
                        key={s.uuid}
                        primary={`${s.register?.code ?? 'درج'} · ${s.cashier?.name ?? '—'}`}
                        secondary={`مفتوح ${moneyOrDash(s.opening_cash)} · متوقع ${moneyOrDash(s.expected_cash ?? s.current_expected_cash)} · معدود ${isOpen ? '—' : moneyOrDash(s.counted_cash)}`}
                        meta={[
                          `تعديلات متأخرة ${s.late_adjustment_count ?? 0}`,
                          `أوفلاين ${s.server_pending_offline_count ?? 0}`,
                          s.last_activity_at ? `آخر نشاط ${dateText(s.last_activity_at)}` : null,
                        ].filter(Boolean).join(' · ')}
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
                        onPress={() =>
                          navigation.navigate('RegisterSessionDetail', {
                            id: s.uuid,
                            branchId: selectedShiftBranchId,
                          })
                        }
                      />
                    );
                  })}
                </View>
              </MadarSection>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  badgeRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
});

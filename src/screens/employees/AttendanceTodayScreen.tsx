import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { hrAPI, type AttendanceStatus, type HrEmployee } from '@/api/hr';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner, AppEmptyState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppButton, AppChip, AppDatePicker, AppIcon, AppInput, AppSelect, AppText as Text } from '@/components/ui';
import type { SelectOption } from '@/components/ui/AppSelect';
import { MadarSurface, MetricBlock } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { todayLocalDateString } from '@/utils/dateLocal';
import { calendarDateText, numberText } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

const STATUSES: AttendanceStatus[] = ['present', 'late', 'absent', 'half_day', 'leave', 'holiday'];

type RowState = {
  user_id: number;
  name: string;
  status: AttendanceStatus;
  check_in: string;
};

const needsCheckIn = (status: AttendanceStatus) => status === 'present' || status === 'late' || status === 'half_day';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'حاضر',
  absent: 'غائب',
  late: 'متأخر',
  half_day: 'نصف يوم',
  leave: 'إجازة',
  holiday: 'عطلة',
};

const STATUS_TONES: Record<AttendanceStatus, 'success' | 'danger' | 'warning' | 'info' | 'neutral'> = {
  present: 'success',
  absent: 'danger',
  late: 'warning',
  half_day: 'info',
  leave: 'neutral',
  holiday: 'neutral',
};

const statusOptions: SelectOption[] = STATUSES.map((s) => ({ label: STATUS_LABELS[s], value: s }));

type ExistingRecord = {
  user_id: number;
  status: AttendanceStatus;
  check_in?: string | null;
};

const HH_MM_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function AttendanceTodayScreen({ navigation }: { navigation?: any }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const wideRow = width >= 640;
  const toast = useToast();
  const user = useAuthStore((state) => state.user);
  const branches = useBranchStore((state) => state.branches);
  const viewMode = useBranchStore((state) => state.viewMode);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const canManage = hasPermission(user, 'manage_attendance');
  const isBranchView = viewMode === 'branch';

  const [branchId, setBranchId] = useState('');
  const [date, setDate] = useState(todayLocalDateString());
  const [rows, setRows] = useState<RowState[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);

  const branchOptions = useMemo<SelectOption[]>(
    () => branches.map((b) => ({ label: b.name, value: String(b.id) })),
    [branches],
  );

  useEffect(() => {
    if (isBranchView && activeBranch?.id) setBranchId(String(activeBranch.id));
    else if (!isBranchView && !branchId && branches.length > 0) setBranchId(String(branches[0].id));
  }, [isBranchView, activeBranch, branches, branchId]);

  const load = useCallback(async () => {
    if (!canManage || !branchId || !date) return;
    setLoading(true);
    setError(null);
    try {
      const [eligibleRes, listRes] = await Promise.all([
        hrAPI.attendance.eligible(branchId),
        hrAPI.attendance.list(branchId, date),
      ]);
      const existing = new Map<number, { status: AttendanceStatus; check_in: string }>();
      for (const r of extractArray<ExistingRecord>(listRes)) {
        existing.set(r.user_id, {
          status: r.status,
          check_in: r.check_in ? String(r.check_in).slice(0, 5) : '',
        });
      }
      const eligible = extractArray<HrEmployee>(eligibleRes);
      setRows(
        eligible.map((u) => ({
          user_id: u.id,
          name: u.name,
          status: existing.get(u.id)?.status ?? 'present',
          check_in: existing.get(u.id)?.check_in ?? '',
        })),
      );
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [branchId, canManage, date]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const map: Record<AttendanceStatus, number> = { present: 0, absent: 0, late: 0, half_day: 0, leave: 0, holiday: 0 };
    for (const row of rows) map[row.status] += 1;
    return map;
  }, [rows]);

  const updateRow = (userId: number, patch: Partial<RowState>) => {
    setRows((prev) => prev.map((row) => (row.user_id === userId ? { ...row, ...patch } : row)));
  };

  const markAllPresent = () => {
    setRows((prev) => prev.map((row) => ({ ...row, status: 'present' as AttendanceStatus })));
  };

  const save = async () => {
    if (!branchId) return;
    const badRow = rows.find((r) => needsCheckIn(r.status) && r.check_in.trim() && !HH_MM_RE.test(r.check_in.trim()));
    if (badRow) {
      const msg = `وقت الحضور للموظف «${badRow.name}» غير صالح. استخدم صيغة HH:mm (مثال: 08:30).`;
      setError(msg);
      toast.error(msg);
      setConfirmSave(false);
      return;
    }
    setConfirmSave(false);
    setSaving(true);
    setError(null);
    try {
      await hrAPI.attendance.bulk({
        branch_id: branchId,
        date,
        rows: rows.map((r) => ({
          user_id: r.user_id,
          status: r.status,
          check_in: needsCheckIn(r.status) && r.check_in.trim() ? r.check_in.trim() : undefined,
        })),
      });
      toast.success('تم حفظ الحضور بنجاح');
      await load();
    } catch (err) {
      const message = normalizeApiError(err).message;
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (!canManage) {
    return (
      <ListScreenLayout title="الحضور" subtitle="تسجيل حضور اليوم">
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية إدارة الحضور." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="الحضور"
      subtitle="تسجيل حضور العاملين ليوم محدد وحفظه دفعة واحدة"
      onBack={navigation?.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'الموارد البشرية',
        title: 'حضور اليوم',
        subtitle: `تسجيل ومراجعة حضور ${calendarDateText(date)}`,
        stats: [
          { label: 'العاملون', value: numberText(rows.length) },
          { label: 'حاضر', value: numberText(counts.present), tone: 'success' },
          { label: 'غائب / متأخر', value: numberText(counts.absent + counts.late), tone: counts.absent + counts.late > 0 ? 'warning' : 'default' },
        ],
        actions: rows.length > 0 ? (
          <View style={styles.actionsRow}>
            <AppButton
              title="الكل حاضر"
              variant="secondary"
              size="sm"
              leftIcon="done-all"
              onPress={markAllPresent}
              disabled={saving || loading}
            />
            <AppButton
              title="حفظ الحضور"
              size="sm"
              leftIcon="save"
              onPress={() => setConfirmSave(true)}
              disabled={saving || loading || rows.length === 0}
              loading={saving}
            />
          </View>
        ) : undefined,
        compact: true,
      }}
      filters={
        <View style={styles.filterToolbar}>
          {!isBranchView ? (
            <View style={{ flex: 1, minWidth: 200 }}>
              <AppSelect label="الفرع" value={branchId} options={branchOptions} onChange={setBranchId} required />
            </View>
          ) : null}
          <View style={{ flex: 1, minWidth: 220 }}>
            <AppDatePicker label="التاريخ" value={date} onChange={(v) => setDate(v || todayLocalDateString())} clearable={false} required />
          </View>
          <AppButton
            title="اليوم"
            size="sm"
            variant="secondary"
            leftIcon="today"
            onPress={() => setDate(todayLocalDateString())}
          />
          {navigation?.navigate ? (
            <AppButton
              title="سجل الحضور"
              size="sm"
              variant="secondary"
              leftIcon="event-note"
              onPress={() => navigation.navigate('AttendanceRecords')}
            />
          ) : null}
        </View>
      }
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {error ? <AppBanner tone="danger" message={error} onDismiss={() => setError(null)} /> : null}

        {rows.length > 0 ? (
          <View style={styles.kpiGrid}>
            <MetricBlock label="إجمالي العاملين" value={numberText(rows.length)} level="B" style={styles.kpiTile} />
            <MetricBlock label="حاضر" value={numberText(counts.present)} level="B" tone="positive" style={styles.kpiTile} />
            <MetricBlock
              label="متأخر"
              value={numberText(counts.late)}
              level="B"
              tone={counts.late > 0 ? 'warning' : 'neutral'}
              style={styles.kpiTile}
            />
            <MetricBlock
              label="غائب"
              value={numberText(counts.absent)}
              level="B"
              tone={counts.absent > 0 ? 'negative' : 'neutral'}
              style={styles.kpiTile}
            />
          </View>
        ) : null}

        {rows.map((row) => {
          const isPresent = row.status === 'present';
          const isAbsent = row.status === 'absent';
          const isLate = row.status === 'late';
          return (
            <MadarSurface key={row.user_id} style={{ gap: spacing.md }}>
              <View style={styles.employeeHeader}>
                <View style={styles.employeeIdentity}>
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isAbsent ? c.softDanger : isLate ? c.softWarning : isPresent ? c.softSuccess : c.softInfo,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: isAbsent ? c.softDangerBorder : isLate ? c.softWarningBorder : isPresent ? c.softSuccessBorder : c.softInfoBorder,
                    }}
                  >
                    <AppIcon
                      name={isAbsent ? 'person-off' : isLate ? 'schedule' : 'person-outline'}
                      size={20}
                      color={isAbsent ? c.danger : isLate ? c.warning : isPresent ? c.success : c.info}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.employeeName, { color: c.text }]}>{row.name}</Text>
                    <Text style={[styles.employeeHint, { color: c.textMuted }]}>
                      {needsCheckIn(row.status)
                        ? row.check_in.trim()
                          ? `وقت الحضور المسجل: \u2066${row.check_in.trim()}\u2069`
                          : 'اختياري: أدخل وقت الحضور لحساب التأخير تلقائياً'
                        : 'لا يتطلب إدخال وقت حضور لهذه الحالة'}
                    </Text>
                  </View>
                </View>
                <AppBadge label={STATUS_LABELS[row.status]} tone={STATUS_TONES[row.status]} />
              </View>

              <View style={styles.badgeRow}>
                {STATUSES.map((st) => (
                  <AppChip
                    key={st}
                    label={STATUS_LABELS[st]}
                    active={row.status === st}
                    onPress={() =>
                      updateRow(row.user_id, {
                        status: st,
                        check_in: needsCheckIn(st) ? row.check_in : '',
                      })
                    }
                  />
                ))}
              </View>

              <View style={wideRow ? styles.twoColRow : styles.oneColRow}>
                <View style={wideRow ? styles.col : undefined}>
                  <AppSelect
                    label="الحالة"
                    value={row.status}
                    options={statusOptions}
                    onChange={(value) =>
                      updateRow(row.user_id, {
                        status: (value || 'present') as AttendanceStatus,
                        check_in: needsCheckIn((value as AttendanceStatus) || 'present') ? row.check_in : '',
                      })
                    }
                  />
                </View>
                <View style={wideRow ? styles.col : undefined}>
                  <AppInput
                    label="وقت الحضور (HH:mm)"
                    value={row.check_in}
                    onChangeText={(v) => updateRow(row.user_id, { check_in: v })}
                    autoCapitalize="none"
                    keyboardType="numbers-and-punctuation"
                    placeholder="08:30"
                    editable={needsCheckIn(row.status)}
                  />
                </View>
              </View>
            </MadarSurface>
          );
        })}

        {!loading && rows.length === 0 ? (
          <MadarSurface>
            <AppEmptyState title="لا يوجد عاملون مؤهلون لتسجيل الحضور في هذا الفرع" />
          </MadarSurface>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={confirmSave}
        title="حفظ الحضور"
        message={`سيتم حفظ حالة حضور ${rows.length} عامل ليوم ${calendarDateText(date)}.`}
        confirmLabel="حفظ"
        loading={saving}
        onCancel={() => setConfirmSave(false)}
        onConfirm={() => void save()}
      />
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  filterToolbar: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: spacing.sm,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  scrollContent: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  kpiGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  kpiTile: { flex: 1, minWidth: 150 },
  employeeHeader: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  employeeIdentity: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  employeeName: {
    ...textStart,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontSize: typography.entityTitle,
  },
  employeeHint: {
    ...textStart,
    fontFamily: fonts.regular,
    fontSize: typography.tiny,
  },
  twoColRow: { ...flexRow, gap: spacing.md },
  oneColRow: { gap: spacing.sm },
  col: { flex: 1 },
  badgeRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
  actionsRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
});

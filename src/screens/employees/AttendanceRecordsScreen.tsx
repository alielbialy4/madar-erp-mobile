import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { hrAPI, type AttendanceDaySummary, type AttendanceRecord, type AttendanceStatus } from '@/api/hr';
import { radius, spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppButton, AppDateRangePicker, AppIcon, AppSelect } from '@/components/ui';
import type { SelectOption } from '@/components/ui/AppSelect';
import { DenseRow, MetricBlock } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { todayLocalDateString } from '@/utils/dateLocal';
import { calendarDateText, numberText } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';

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

export function AttendanceRecordsScreen({ navigation }: { navigation?: any }) {
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((state) => state.user);
  const branches = useBranchStore((state) => state.branches);
  const viewMode = useBranchStore((state) => state.viewMode);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const canView = hasPermission(user, 'manage_attendance');
  const isBranchView = viewMode === 'branch';

  const [branchId, setBranchId] = useState('');
  const [dateFrom, setDateFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [dateTo, setDateTo] = useState(todayLocalDateString());
  const [days, setDays] = useState<AttendanceDaySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dayRows, setDayRows] = useState<AttendanceRecord[]>([]);
  const [dayLoading, setDayLoading] = useState(false);

  const branchOptions = useMemo<SelectOption[]>(
    () => branches.map((b) => ({ label: b.name, value: String(b.id) })),
    [branches],
  );

  useEffect(() => {
    if (isBranchView && activeBranch?.id) setBranchId(String(activeBranch.id));
    else if (!isBranchView && !branchId && branches.length > 0) setBranchId(String(branches[0].id));
  }, [isBranchView, activeBranch, branches, branchId]);

  const loadDays = useCallback(async () => {
    if (!canView || !branchId || !dateFrom || !dateTo) return;
    setLoading(true);
    setError(null);
    try {
      const res = await hrAPI.attendance.days({ branch_id: branchId, date_from: dateFrom, date_to: dateTo });
      setDays(extractArray<AttendanceDaySummary>(res));
    } catch (err) {
      const message = normalizeApiError(err).message;
      setError(message);
      toast.error(message);
      setDays([]);
    } finally {
      setLoading(false);
    }
  }, [branchId, canView, dateFrom, dateTo, toast]);

  useEffect(() => {
    setSelectedDate(null);
    void loadDays();
  }, [loadDays]);

  const openDay = async (date: string) => {
    if (!branchId) return;
    setSelectedDate(date);
    setDayLoading(true);
    try {
      const res = await hrAPI.attendance.list(branchId, date);
      setDayRows(extractArray<AttendanceRecord>(res));
    } catch (err) {
      const message = normalizeApiError(err).message;
      toast.error(message);
      setDayRows([]);
    } finally {
      setDayLoading(false);
    }
  };

  const totals = useMemo(() => {
    return days.reduce(
      (acc, d) => ({
        present: acc.present + Number(d.present ?? 0),
        late: acc.late + Number(d.late ?? 0),
        absent: acc.absent + Number(d.absent ?? 0),
      }),
      { present: 0, late: 0, absent: 0 },
    );
  }, [days]);

  if (!canView) {
    return (
      <ListScreenLayout title="سجل الحضور" subtitle="سجل الحضور التاريخي">
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية إدارة الحضور." />
      </ListScreenLayout>
    );
  }

  if (selectedDate) {
    return (
      <ListScreenLayout
        title={`حضور ${calendarDateText(selectedDate)}`}
        subtitle="سجلات الحضور لليوم المحدد"
        onBack={() => setSelectedDate(null)}
        onRefresh={() => void openDay(selectedDate)}
        refreshing={dayLoading}
        hero={{
          eyebrow: 'تفاصيل يوم الحضور',
          title: calendarDateText(selectedDate),
          subtitle: 'مراجعة حالة كل موظف وساعة الحضور المسجلة',
          stats: [
            { label: 'الإجمالي', value: numberText(dayRows.length) },
            { label: 'حاضر', value: numberText(dayRows.filter((r) => r.status === 'present').length), tone: 'success' },
          ],
          actions: (
            <AppButton title="عودة للأيام" variant="secondary" size="sm" leftIcon="arrow-forward" onPress={() => setSelectedDate(null)} />
          ),
          compact: true,
        }}
      >
        <ResourceList
          data={dayRows}
          loading={dayLoading}
          refreshing={dayLoading}
          onRefresh={() => void openDay(selectedDate)}
          emptyTitle="لا توجد سجلات حضور لهذا اليوم"
          keyExtractor={(item, index) => String(item.id ?? `${item.user_id}-${index}`)}
          renderItem={({ item }) => {
            const isAbsent = item.status === 'absent';
            const isLate = item.status === 'late';
            return (
              <DenseRow
                leading={(
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isAbsent ? c.softDanger : isLate ? c.softWarning : c.softSuccess,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: isAbsent ? c.softDangerBorder : isLate ? c.softWarningBorder : c.softSuccessBorder,
                    }}
                  >
                    <AppIcon
                      name={isAbsent ? 'person-off' : isLate ? 'schedule' : 'person-outline'}
                      size={18}
                      color={isAbsent ? c.danger : isLate ? c.warning : c.success}
                    />
                  </View>
                )}
                primary={item.user?.name ?? `\u2066#${item.user_id}\u2069`}
                secondary={[
                  STATUS_LABELS[item.status] ?? item.status,
                  item.late_minutes ? `تأخير ${numberText(item.late_minutes)} د` : null,
                ].filter(Boolean).join('\u200F · \u200F')}
                meta={item.check_in ? `وقت الحضور \u2066${String(item.check_in).slice(0, 5)}\u2069` : undefined}
                status={<AppBadge label={STATUS_LABELS[item.status] ?? item.status} tone={STATUS_TONES[item.status] ?? 'neutral'} />}
              />
            );
          }}
        />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="سجل الحضور"
      subtitle="ملخص أيام الحضور حسب الفرع والفترة"
      onBack={navigation?.goBack}
      onRefresh={() => void loadDays()}
      refreshing={loading}
      hero={{
        eyebrow: 'الموارد البشرية',
        title: 'أيام الحضور',
        subtitle: `${numberText(days.length)} يوم مسجل في الفترة المحددة`,
        stats: [
          { label: 'أيام مسجلة', value: numberText(days.length) },
          { label: 'حضور', value: numberText(totals.present), tone: 'success' },
          { label: 'غياب', value: numberText(totals.absent), tone: totals.absent > 0 ? 'danger' : 'default' },
        ],
        actions: navigation?.navigate ? (
          <AppButton
            title="حضور اليوم"
            size="sm"
            leftIcon="today"
            onPress={() => navigation.navigate('AttendanceToday')}
          />
        ) : undefined,
        compact: true,
      }}
      filters={
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: spacing.sm }}>
          {!isBranchView ? (
            <View style={{ minWidth: 180 }}>
              <AppSelect label="الفرع" value={branchId} options={branchOptions} onChange={setBranchId} />
            </View>
          ) : null}
          <View style={{ minWidth: 250, flex: 1 }}>
            <AppDateRangePicker
              title="فترة الحضور"
              fromDate={dateFrom}
              toDate={dateTo}
              onChangeFrom={(v) => setDateFrom(v || `${new Date().getFullYear()}-01-01`)}
              onChangeTo={(v) => setDateTo(v || todayLocalDateString())}
              onApplyRange={(from, to) => {
                setDateFrom(from || `${new Date().getFullYear()}-01-01`);
                setDateTo(to || todayLocalDateString());
              }}
              clearable={false}
            />
          </View>
          <AppButton
            title="إعادة ضبط"
            size="sm"
            variant="secondary"
            leftIcon="refresh"
            onPress={() => {
              setDateFrom(`${new Date().getFullYear()}-01-01`);
              setDateTo(todayLocalDateString());
              if (!isBranchView && branches[0]?.id) setBranchId(String(branches[0].id));
            }}
          />
          <AppButton title="تحديث" size="sm" variant="secondary" onPress={() => void loadDays()} loading={loading} />
        </View>
      }
    >
      {error ? <AppBanner tone="danger" message={error} /> : null}

      <ResourceList
        data={days}
        loading={loading}
        refreshing={loading}
        onRefresh={() => void loadDays()}
        emptyTitle="لا توجد أيام حضور في هذه الفترة"
        keyExtractor={(item) => item.date}
        header={
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm }}>
            <MetricBlock label="أيام مسجلة" value={numberText(days.length)} level="B" style={{ flex: 1, minWidth: 140 }} />
            <MetricBlock label="إجمالي الحضور" value={numberText(totals.present)} level="B" tone="positive" style={{ flex: 1, minWidth: 140 }} />
            <MetricBlock
              label="حالات التأخير"
              value={numberText(totals.late)}
              level="B"
              tone={totals.late > 0 ? 'warning' : 'neutral'}
              style={{ flex: 1, minWidth: 140 }}
            />
            <MetricBlock
              label="حالات الغياب"
              value={numberText(totals.absent)}
              level="B"
              tone={totals.absent > 0 ? 'negative' : 'neutral'}
              style={{ flex: 1, minWidth: 140 }}
            />
          </View>
        }
        renderItem={({ item }) => (
          <DenseRow
            leading={(
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: radius.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: item.absent > 0 ? c.softWarning : c.softSuccess,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: item.absent > 0 ? c.softWarningBorder : c.softSuccessBorder,
                }}
              >
                <AppIcon
                  name="event-available"
                  size={18}
                  color={item.absent > 0 ? c.warning : c.success}
                />
              </View>
            )}
            primary={calendarDateText(item.date)}
            secondary={[
              `${STATUS_LABELS.present}: ${numberText(item.present)}`,
              `${STATUS_LABELS.absent}: ${numberText(item.absent)}`,
              `${STATUS_LABELS.late}: ${numberText(item.late)}`,
              item.half_day ? `نصف يوم: ${numberText(item.half_day)}` : null,
              item.leave ? `إجازة: ${numberText(item.leave)}` : null,
              item.holiday ? `عطلة: ${numberText(item.holiday)}` : null,
            ].filter(Boolean).join('\u200F · \u200F')}
            meta={`إجمالي المسجلين: ${numberText(item.total)}`}
            status={(
              <View style={{ ...flexRow, gap: spacing.xs }}>
                <AppBadge label={`حاضر ${numberText(item.present)}`} tone="success" />
                {item.absent > 0 ? <AppBadge label={`غائب ${numberText(item.absent)}`} tone="danger" /> : null}
              </View>
            )}
            onPress={() => void openDay(item.date)}
          />
        )}
      />
    </ListScreenLayout>
  );
}

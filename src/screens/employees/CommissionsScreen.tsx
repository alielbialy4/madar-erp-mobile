import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  commissionsAPI,
  type MyCommissionHistoryRow,
  type MyCommissionPayload,
  type MyCurrentDayCommissionPayload,
  type TeamCurrentDayCommissionsPayload,
  type TeamMonthlyCommissionsPayload,
} from '@/api/commissions';
import { ListScreenLayout } from '@/components/layout';
import { AppButton, AppIcon, AppSegmentedControl } from '@/components/ui';
import { DashboardBarChart } from '@/components/dashboard/DashboardBarChart';
import { DashboardDonutChart } from '@/components/dashboard/DashboardDonutChart';
import { FinancialRow, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { useTu } from '@/i18n/useTu';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { calendarDateText, money, numberText } from '@/utils/format';
import { radius, spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';

const MONTH_NAMES_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

function formatMonthAr(ym: string): string {
  const [y, m] = ym.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || m < 1 || m > 12) return ym;
  return `${MONTH_NAMES_AR[m - 1]} ${y}`;
}

function currentMonthString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map((n) => Number.parseInt(n, 10));
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function CommissionsScreen({ route, navigation }: { route?: { params?: { initialTab?: 'my' | 'team' } }; navigation: any }) {
  const tx = useTu();
  const c = useColors();
  const { can, hasFeature } = usePermissions();
  const canViewTeam = can('view_reports') && hasFeature('reports');

  const initialTab = route?.params?.initialTab === 'team' && canViewTeam ? 'team' : 'my';
  const [tab, setTab] = useState<'my' | 'team'>(initialTab);
  const [month, setMonth] = useState(currentMonthString);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [myMonthly, setMyMonthly] = useState<MyCommissionPayload | null>(null);
  const [myToday, setMyToday] = useState<MyCurrentDayCommissionPayload | null>(null);
  const [myHistory, setMyHistory] = useState<MyCommissionHistoryRow[]>([]);

  const [teamMonthly, setTeamMonthly] = useState<TeamMonthlyCommissionsPayload | null>(null);
  const [teamToday, setTeamToday] = useState<TeamCurrentDayCommissionsPayload | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'team' && canViewTeam) {
        const [mRes, tRes] = await Promise.all([
          commissionsAPI.getMonthly(month),
          commissionsAPI.getCurrentDay(),
        ]);
        setTeamMonthly(extractData<TeamMonthlyCommissionsPayload>(mRes) ?? (mRes as unknown as TeamMonthlyCommissionsPayload));
        setTeamToday(extractData<TeamCurrentDayCommissionsPayload>(tRes) ?? (tRes as unknown as TeamCurrentDayCommissionsPayload));
      } else {
        const [mc, td, hh] = await Promise.all([
          commissionsAPI.getMyCommission(),
          commissionsAPI.getMyCurrentDay(),
          commissionsAPI.getMyHistory(),
        ]);
        setMyMonthly(extractData<MyCommissionPayload>(mc) ?? (mc as unknown as MyCommissionPayload));
        setMyToday(extractData<MyCurrentDayCommissionPayload>(td) ?? (td as unknown as MyCurrentDayCommissionPayload));
        const hPayload = extractData<{ daily_history?: MyCommissionHistoryRow[] }>(hh) ?? (hh as unknown as { daily_history?: MyCommissionHistoryRow[] });
        const historyRows = Array.isArray(hPayload?.daily_history) ? [...hPayload.daily_history] : [];
        historyRows.sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')));
        setMyHistory(historyRows);
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [tab, canViewTeam, month]);

  useEffect(() => {
    void load();
  }, [load]);

  const teamMonthlyRows = Array.isArray(teamMonthly?.data) ? teamMonthly.data : [];
  const teamTodayRows = Array.isArray(teamToday?.employee_commissions) ? teamToday.employee_commissions : [];

  return (
    <ListScreenLayout
      title={tx('العمولات')}
      subtitle={tab === 'team' ? `${tx('ملخص عمولات الفريق')}\u200F · \u200F${formatMonthAr(month)}` : tx('عمولاتي اليومية والشهرية')}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'الموارد البشرية والحوافز',
        title: tx('العمولات'),
        subtitle: tab === 'team' ? `متابعة عمولات الفريق لشهر ${formatMonthAr(month)}` : tx('عمولاتي اليومية والشهرية وسجل الخدمات'),
        stats: tab === 'team'
          ? [{ label: 'الموظفون', value: numberText(teamMonthlyRows.length || teamTodayRows.length) }]
          : [{ label: 'الأيام المسجلة', value: numberText(myHistory.length) }],
        compact: true,
      }}
      filters={canViewTeam ? (
        <View style={styles.filterWrap}>
          <AppSegmentedControl
            value={tab}
            onChange={(v) => setTab(v as 'my' | 'team')}
            options={[
              { value: 'my', label: tx('عمولاتي') },
              { value: 'team', label: tx('عمولات الفريق') },
            ]}
          />
          {tab === 'team' ? (
            <View style={{ ...flexRow, gap: spacing.xs, alignItems: 'center' }}>
              <AppButton title="الشهر السابق" size="sm" variant="secondary" onPress={() => setMonth((m) => shiftMonth(m, -1))} />
              <AppButton title={formatMonthAr(month)} size="sm" variant="secondary" style={{ flex: 1 }} onPress={() => setMonth(currentMonthString())} />
              <AppButton title="الشهر التالي" size="sm" variant="secondary" onPress={() => setMonth((m) => shiftMonth(m, 1))} />
            </View>
          ) : null}
        </View>
      ) : undefined}
    >
      {loading ? <AppLoadingState /> : null}
      {error && !loading ? <AppErrorState message={error} onRetry={() => void load()} /> : null}

      {!loading && !error && tab === 'my' ? (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.kpiGrid}>
            <MetricBlock
              label={tx('عمولة اليوم')}
              value={Number(myToday?.today_commission ?? 0)}
              currency="ج.م"
              tone="positive"
              level="B"
              style={styles.kpiCard}
            />
            <MetricBlock
              label={tx('عمولة الشهر')}
              value={Number(myMonthly?.commission_amount ?? 0)}
              currency="ج.م"
              level="B"
              style={styles.kpiCard}
            />
            <MetricBlock
              label={tx('خدمات الشهر')}
              value={Number(myMonthly?.total_services ?? 0)}
              currency="ج.م"
              level="B"
              tone="info"
              style={styles.kpiCard}
            />
            <MetricBlock
              label={tx('النسبة')}
              value={`${numberText(myMonthly?.commission_rate ?? 0)}%`}
              level="B"
              style={styles.kpiCard}
            />
          </View>

          {myHistory.length > 0 ? (
            <DashboardBarChart
              title={tx('اتجاه العمولة اليومي (آخر 30 يوم)')}
              hint={tx('توزيع العمولات اليومية المكتسبة')}
              data={[...myHistory]
                .slice(0, 14)
                .reverse()
                .map((row) => ({
                  label: calendarDateText(String(row.date ?? '')) || String(row.date ?? '—'),
                  value: Number(row.daily_commission ?? 0),
                }))}
            />
          ) : null}

          <MadarSection title={tx('السجل اليومي')}>
            {myHistory.length === 0 ? (
              <MadarSurface>
                <AppEmptyState title={tx('لا يوجد سجل عمولات يومي')} />
              </MadarSurface>
            ) : (
              <MadarSurface padded={false}>
                {myHistory.map((row, idx) => (
                  <FinancialRow
                    key={row.date}
                    leading={(
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: radius.md,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: Number(row.daily_commission ?? 0) > 0 ? c.softSuccess : c.softInfo,
                          borderWidth: StyleSheet.hairlineWidth,
                          borderColor: Number(row.daily_commission ?? 0) > 0 ? c.softSuccessBorder : c.softInfoBorder,
                        }}
                      >
                        <AppIcon
                          name="percent"
                          size={18}
                          color={Number(row.daily_commission ?? 0) > 0 ? c.success : c.info}
                        />
                      </View>
                    )}
                    primary={calendarDateText(row.date)}
                    secondary={`${tx('إجمالي الخدمات')}: ${money(row.daily_services ?? 0)}\u200F · \u200F${numberText(row.service_count ?? 0)} طلب`}
                    amount={Number(row.daily_commission ?? 0)}
                    currency="ج.م"
                    amountTone={Number(row.daily_commission ?? 0) > 0 ? 'positive' : 'default'}
                    showDivider={idx < myHistory.length - 1}
                  />
                ))}
              </MadarSurface>
            )}
          </MadarSection>
        </ScrollView>
      ) : null}

      {!loading && !error && tab === 'team' ? (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.kpiGrid}>
            <MetricBlock
              label={tx('عمولات اليوم')}
              value={Number(teamToday?.current_day_total ?? teamToday?.total_commissions ?? 0)}
              currency="ج.م"
              tone="positive"
              level="B"
              style={styles.kpiCard}
            />
            <MetricBlock
              label={tx('عمولات الشهر')}
              value={Number(teamMonthly?.summary?.total_commissions ?? teamMonthly?.total_commissions ?? 0)}
              currency="ج.م"
              level="B"
              style={styles.kpiCard}
            />
            {(teamMonthly?.summary?.total_services != null || teamMonthly?.total_services != null) ? (
              <MetricBlock
                label={tx('إجمالي خدمات الشهر')}
                value={Number(teamMonthly?.summary?.total_services ?? teamMonthly?.total_services ?? 0)}
                currency="ج.م"
                level="B"
                tone="info"
                style={styles.kpiCard}
              />
            ) : null}
          </View>

          {teamTodayRows.length > 0 ? (
            <DashboardDonutChart
              title={tx('توزيع حصص عمولات اليوم')}
              hint={tx('نسبة مساهمة كل موظف في عمولات اليوم')}
              data={teamTodayRows.map((row, index) => ({
                label: row.employee_name ?? `#${index + 1}`,
                value: Number(row.today_commission ?? row.commission_amount ?? 0),
                color: [c.chartPrimary, c.success, c.warning, c.info, c.refund][index % 5],
              }))}
            />
          ) : null}

          <MadarSection title={tx('عمولات اليوم للموظفين')}>
            {teamTodayRows.length === 0 ? (
              <MadarSurface>
                <AppEmptyState title={tx('لم تُسجل عمولات لليوم')} />
              </MadarSurface>
            ) : (
              <MadarSurface padded={false}>
                {teamTodayRows.map((row, idx) => (
                  <FinancialRow
                    key={`${row.employee_id ?? row.employee_name ?? idx}`}
                    leading={(
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: radius.md,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: c.softSuccess,
                          borderWidth: StyleSheet.hairlineWidth,
                          borderColor: c.softSuccessBorder,
                        }}
                      >
                        <AppIcon name="person-outline" size={18} color={c.success} />
                      </View>
                    )}
                    primary={row.employee_name ?? '—'}
                    secondary={`${tx('الخدمات')}: ${numberText(row.service_count ?? 0)}\u200F · \u200F${money(row.total_services ?? row.today_services ?? 0)}`}
                    amount={Number(row.today_commission ?? row.commission_amount ?? 0)}
                    currency="ج.م"
                    amountTone="positive"
                    showDivider={idx < teamTodayRows.length - 1}
                  />
                ))}
              </MadarSurface>
            )}
          </MadarSection>

          {teamMonthlyRows.length > 0 ? (
            <DashboardBarChart
              title={`${tx('مقارنة عمولات الموظفين')} (${formatMonthAr(month)})`}
              hint={tx('إجمالي عمولات الشهر حسب الموظف')}
              data={teamMonthlyRows.map((row, index) => ({
                label: row.employee_name ?? `#${index + 1}`,
                value: Number(row.commission_amount ?? 0),
              }))}
            />
          ) : null}

          <MadarSection title={`${tx('عمولات الشهر')} (${formatMonthAr(month)})`}>
            {teamMonthlyRows.length === 0 ? (
              <MadarSurface>
                <AppEmptyState title={tx('لا توجد عمولات موظفين لهذا الشهر')} />
              </MadarSurface>
            ) : (
              <MadarSurface padded={false}>
                {teamMonthlyRows.map((row, idx) => (
                  <FinancialRow
                    key={`${row.employee_name ?? idx}`}
                    leading={(
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: radius.md,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: c.softInfo,
                          borderWidth: StyleSheet.hairlineWidth,
                          borderColor: c.softInfoBorder,
                        }}
                      >
                        <AppIcon name="person-outline" size={18} color={c.info} />
                      </View>
                    )}
                    primary={row.employee_name ?? '—'}
                    secondary={`${tx('الخدمات')}: ${money(row.total_services ?? 0)}\u200F · \u200Fالنسبة ${numberText(row.commission_rate ?? 0)}%`}
                    amount={Number(row.commission_amount ?? 0)}
                    currency="ج.م"
                    showDivider={idx < teamMonthlyRows.length - 1}
                  />
                ))}
              </MadarSurface>
            )}
          </MadarSection>
        </ScrollView>
      ) : null}
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  filterWrap: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.xs,
  },
  scrollContent: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  kpiGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  kpiCard: { flex: 1, minWidth: 180 },
});

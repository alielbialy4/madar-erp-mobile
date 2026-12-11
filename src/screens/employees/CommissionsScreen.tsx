import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import {
  commissionsAPI,
  type MyCommissionHistoryRow,
  type MyCommissionPayload,
  type MyCurrentDayCommissionPayload,
  type TeamCurrentDayCommissionsPayload,
  type TeamMonthlyCommissionsPayload,
} from '@/api/commissions';
import { ListScreenLayout } from '@/components/layout';
import { AppButton, AppSegmentedControl } from '@/components/ui';
import { DashboardBarChart } from '@/components/dashboard/DashboardBarChart';
import { DashboardDonutChart } from '@/components/dashboard/DashboardDonutChart';
import { EntityRow, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { useTu } from '@/i18n/useTu';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money, numberText } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';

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
      subtitle={tab === 'team' ? `${tx('ملخص عمولات الفريق')} · ${month}` : tx('عمولاتي اليومية والشهرية')}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      filters={canViewTeam ? (
        <View style={{ gap: spacing.xs }}>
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
              <AppButton title="←" variant="outline" onPress={() => setMonth((m) => shiftMonth(m, -1))} />
              <AppButton title={month} variant="secondary" style={{ flex: 1 }} onPress={() => setMonth(currentMonthString())} />
              <AppButton title="→" variant="outline" onPress={() => setMonth((m) => shiftMonth(m, 1))} />
            </View>
          ) : null}
        </View>
      ) : undefined}
    >
      {loading ? <AppLoadingState /> : null}
      {error && !loading ? <AppErrorState message={error} onRetry={() => void load()} /> : null}

      {!loading && !error && tab === 'my' ? (
        <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
            <MetricBlock label={tx('عمولة اليوم')} value={money(myToday?.today_commission ?? 0)} tone="positive" level="B" style={{ flex: 1 }} />
            <MetricBlock label={tx('عمولة الشهر')} value={money(myMonthly?.commission_amount ?? 0)} level="B" style={{ flex: 1 }} />
          </View>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
            <MetricBlock label={tx('خدمات الشهر')} value={money(myMonthly?.total_services ?? 0)} level="C" style={{ flex: 1 }} />
            <MetricBlock label={tx('النسبة')} value={`${numberText(myMonthly?.commission_rate ?? 0)}%`} level="C" style={{ flex: 1 }} />
          </View>

          {myHistory.length > 0 ? (
            <DashboardBarChart
              title={tx('اتجاه العمولة اليومي (آخر 30 يوم)')}
              hint={tx('توزيع العمولات اليومية المكتسبة')}
              data={[...myHistory]
                .slice(0, 14)
                .reverse()
                .map((row) => ({
                  label: String(row.date ?? '').slice(5) || String(row.date ?? '—'),
                  value: Number(row.daily_commission ?? 0),
                }))}
            />
          ) : null}

          <MadarSection title={tx('السجل اليومي')}>
            {myHistory.length === 0 ? (
              <AppEmptyState title={tx('لا يوجد سجل عمولات يومي')} />
            ) : (
              <MadarSurface padded={false}>
                {myHistory.map((row, idx) => (
                  <EntityRow
                    key={row.date}
                    primary={row.date}
                    secondary={`${tx('الخدمات')}: ${money(row.daily_services ?? 0)} (${numberText(row.service_count ?? 0)})`}
                    meta={money(row.daily_commission ?? 0)}
                    showDivider={idx < myHistory.length - 1}
                  />
                ))}
              </MadarSurface>
            )}
          </MadarSection>
        </ScrollView>
      ) : null}

      {!loading && !error && tab === 'team' ? (
        <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
            <MetricBlock
              label={tx('عمولات اليوم')}
              value={money(teamToday?.current_day_total ?? teamToday?.total_commissions ?? 0)}
              tone="positive"
              level="B"
              style={{ flex: 1 }}
            />
            <MetricBlock
              label={tx('عمولات الشهر')}
              value={money(teamMonthly?.summary?.total_commissions ?? teamMonthly?.total_commissions ?? 0)}
              level="B"
              style={{ flex: 1 }}
            />
          </View>
          {teamMonthly?.summary?.total_services != null || teamMonthly?.total_services != null ? (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
              <MetricBlock
                label={tx('إجمالي خدمات الشهر')}
                value={money(teamMonthly?.summary?.total_services ?? teamMonthly?.total_services ?? 0)}
                level="C"
                style={{ flex: 1 }}
              />
            </View>
          ) : null}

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
              <AppEmptyState title={tx('لم تُسجل عمولات لليوم')} />
            ) : (
              <MadarSurface padded={false}>
                {teamTodayRows.map((row, idx) => (
                  <EntityRow
                    key={`${row.employee_id ?? row.employee_name ?? idx}`}
                    primary={row.employee_name ?? '—'}
                    secondary={`${tx('الخدمات')}: ${numberText(row.service_count ?? 0)} · ${money(row.total_services ?? row.today_services ?? 0)}`}
                    meta={money(row.today_commission ?? row.commission_amount ?? 0)}
                    showDivider={idx < teamTodayRows.length - 1}
                  />
                ))}
              </MadarSurface>
            )}
          </MadarSection>

          {teamMonthlyRows.length > 0 ? (
            <DashboardBarChart
              title={`${tx('مقارنة عمولات الموظفين')} (${month})`}
              hint={tx('إجمالي عمولات الشهر حسب الموظف')}
              data={teamMonthlyRows.map((row, index) => ({
                label: row.employee_name ?? `#${index + 1}`,
                value: Number(row.commission_amount ?? 0),
              }))}
            />
          ) : null}

          <MadarSection title={`${tx('عمولات الشهر')} (${month})`}>
            {teamMonthlyRows.length === 0 ? (
              <AppEmptyState title={tx('لا توجد عمولات موظفين لهذا الشهر')} />
            ) : (
              <MadarSurface padded={false}>
                {teamMonthlyRows.map((row, idx) => (
                  <EntityRow
                    key={`${row.employee_name ?? idx}`}
                    primary={row.employee_name ?? '—'}
                    secondary={`${tx('الخدمات')}: ${money(row.total_services ?? 0)} (${numberText(row.commission_rate ?? 0)}%)`}
                    meta={money(row.commission_amount ?? 0)}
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

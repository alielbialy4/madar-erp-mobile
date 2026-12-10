import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppButton } from '@/components/ui';
import { AppDateRangePicker } from '@/components/ui/AppDateRangePicker';
import { AppInlineAlert } from '@/components/feedback';
import { MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { flexRow } from '@/constants/layout';
import { designColors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { DashboardBarChart } from './DashboardBarChart';
import { DashboardDonutChart } from './DashboardDonutChart';
import { RevenueTrendChart } from './RevenueTrendChart';
import type { DashboardHomeData } from '@/api/dashboard';
import { money, numberText } from '@/utils/format';
import { paymentTypeLabel } from '@/utils/paymentLabels';

type Props = {
  data: DashboardHomeData | null;
  dateRange: { from: string; to: string };
  allTime: boolean;
  onChangeFrom: (value: string) => void;
  onChangeTo: (value: string) => void;
  onToggleAllTime: () => void;
  globalView?: boolean;
};

function apiNumber(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function paymentLabel(value: string, t: (key: string, options?: Record<string, unknown>) => string): string {
  const key = value.trim().toLowerCase().replace(/-/g, '_');
  const translatedKey = key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
  return t(`sales.paymentType.${translatedKey}`, { defaultValue: paymentTypeLabel(value) || value });
}

export function DashboardHomeParityPanel({
  data,
  dateRange,
  allTime,
  onChangeFrom,
  onChangeTo,
  onToggleAllTime,
  globalView = false,
}: Props) {
  const { t } = useTranslation();
  const sales = data?.sales;
  const kpis = sales?.kpis;
  const financial = data?.financial;

  const revenueDelta = useMemo(() => {
    const previousValue = sales?.comparison?.previous?.net_revenue;
    if (previousValue == null) return null;
    const previous = Number(previousValue);
    const current = apiNumber(kpis?.net_revenue);
    if (!Number.isFinite(previous) || previous === 0) return null;
    return ((current - previous) / Math.abs(previous)) * 100;
  }, [kpis?.net_revenue, sales?.comparison?.previous?.net_revenue]);

  const paymentData = useMemo(
    () => (financial?.payment_methods ?? []).map((row, index) => ({
      label: paymentLabel(row.payment_method, t),
      value: apiNumber(row.collected),
      color: [designColors.blueLight, designColors.greenLight, designColors.yellowLight, designColors.slate400, designColors.slate300][index % 5],
    })),
    [financial?.payment_methods, t],
  );

  const daily = sales?.daily ?? [];
  const hourly = sales?.hourly ?? [];
  const topProducts = (sales?.top_products ?? []).slice(0, 6);
  const topCategories = (sales?.top_categories ?? []).slice(0, 6);
  const branchPerformance = data?.operational?.branch_performance ?? [];

  const metrics = [
    { label: t('dashboard.home.grossSales'), value: money(apiNumber(kpis?.gross_revenue)), hint: t('dashboard.home.grossSalesHint'), tone: 'neutral' as const },
    { label: t('dashboard.home.refunds'), value: money(apiNumber(kpis?.total_refunds)), hint: t('dashboard.home.refundsHint'), tone: 'warning' as const },
    { label: t('dashboard.home.orders'), value: numberText(apiNumber(kpis?.orders_count)), hint: t('dashboard.home.ordersHint'), tone: 'info' as const },
    { label: t('dashboard.home.averageOrder'), value: money(apiNumber(kpis?.avg_order_value)), hint: t('dashboard.home.averageOrderHint'), tone: 'neutral' as const },
    ...(kpis?.sale_cohort_net_sales != null ? [{ label: t('dashboard.home.saleCohortNetSales'), value: money(apiNumber(kpis.sale_cohort_net_sales)), hint: t('dashboard.home.saleCohortNetSalesHint'), tone: 'info' as const }] : []),
    ...(kpis?.gross_profit != null && kpis.cogs_status === 'available'
      ? [{ label: t('dashboard.home.grossProfit'), value: money(apiNumber(kpis.gross_profit)), hint: kpis.gross_margin_pct == null ? undefined : `${t('dashboard.home.grossMargin')}: ${numberText(apiNumber(kpis.gross_margin_pct))}%`, tone: 'positive' as const }]
      : []),
    ...(financial?.available && financial.expenses_paid != null
      ? [{ label: t('dashboard.home.expenses'), value: money(apiNumber(financial.expenses_paid)), hint: t('dashboard.home.expensesHint'), tone: 'warning' as const }]
      : []),
    ...(financial?.available
      ? [
          { label: t('dashboard.home.paidSales'), value: money(apiNumber(kpis?.total_paid)), hint: t('dashboard.home.paidSalesHint'), tone: 'positive' as const },
          { label: t('dashboard.home.unpaidBalance'), value: money(apiNumber(kpis?.unpaid_balance)), hint: t('dashboard.home.unpaidBalanceHint'), tone: 'warning' as const },
        ]
      : []),
    { label: t('dashboard.home.averageDailyRevenue'), value: money(apiNumber(kpis?.avg_daily_revenue)), hint: `${numberText(apiNumber(kpis?.active_selling_days))} ${t('dashboard.home.sellingDays')}`, tone: 'neutral' as const },
    { label: t('dashboard.home.unitsSold'), value: numberText(apiNumber(kpis?.total_quantity_sold)), tone: 'info' as const },
  ];

  return (
    <>
      <MadarSection title={t('dashboard.home.filters')}>
        <MadarSurface style={{ gap: spacing.md }}>
          {!allTime ? (
            <AppDateRangePicker
              title={t('dashboard.home.periodLabel')}
              fromLabel={t('dashboard.home.from')}
              toLabel={t('dashboard.home.to')}
              fromDate={dateRange.from}
              toDate={dateRange.to}
              onChangeFrom={onChangeFrom}
              onChangeTo={onChangeTo}
            />
          ) : null}
          <AppButton
            title={t(allTime ? 'dashboard.home.last30Days' : 'ui.dateRange.presets.all')}
            variant="outline"
            size="sm"
            onPress={onToggleAllTime}
          />
        </MadarSurface>
      </MadarSection>

      {kpis ? (
        <>
          <MadarSection title={t('dashboard.home.primaryKpis')}>
            <View style={{ gap: spacing.sm }}>
              <MetricBlock
                label={t('dashboard.home.netSales')}
                value={money(apiNumber(kpis.net_revenue))}
                hint={t('dashboard.home.netSalesHint')}
                delta={revenueDelta == null ? undefined : `${revenueDelta > 0 ? '+' : ''}${numberText(revenueDelta)}%`}
                deltaUp={revenueDelta == null ? undefined : revenueDelta >= 0}
                level="A"
                tone="positive"
              />
              <View style={[styles.metricGrid, flexRow]}>
                {metrics.map((metric, index) => (
                  <MetricBlock
                    key={`${metric.label}-${index}`}
                    label={metric.label}
                    value={metric.value}
                    hint={metric.hint}
                    level="C"
                    tone={metric.tone}
                    style={styles.metric}
                  />
                ))}
              </View>
              {financial?.available === false ? <AppInlineAlert message={t('dashboard.home.financialRestricted')} /> : null}
            </View>
          </MadarSection>

          <RevenueTrendChart
            days={daily.map((row) => row.date)}
            revenue={daily.map((row) => apiNumber(row.net_revenue))}
            title={t('dashboard.home.salesPerformance')}
            hint={t('dashboard.home.salesPerformanceHint')}
            badge={allTime ? t('ui.dateRange.presets.all') : t('dashboard.home.period', { from: dateRange.from, to: dateRange.to })}
            variant="line"
          />

          <View style={styles.chartStack}>
            {financial?.available ? (
              <DashboardDonutChart
                title={t('dashboard.home.paymentMethods')}
                hint={t('dashboard.home.paymentMethodsHint')}
                data={paymentData}
              />
            ) : null}
            {hourly.length ? (
              <DashboardBarChart
                title={t('dashboard.home.hourlySales')}
                hint={t('dashboard.home.hourlySalesHint')}
                data={hourly.map((row) => ({
                  label: row.label?.trim() || `${String(row.hour).padStart(2, '0')}:00`,
                  value: apiNumber(row.net_revenue ?? row.revenue),
                }))}
              />
            ) : null}
            {topProducts.length ? (
              <DashboardBarChart
                title={t('dashboard.home.topProducts')}
                hint={t('dashboard.home.productsHint')}
                icon="package-variant"
                data={topProducts.map((row) => ({ label: row.product_name || '—', value: apiNumber(row.revenue) }))}
              />
            ) : null}
            {topCategories.length ? (
              <DashboardBarChart
                title={t('dashboard.home.topCategories')}
                hint={t('dashboard.home.productsHint')}
                icon="tag-multiple"
                data={topCategories.map((row) => ({ label: row.category_name || '—', value: apiNumber(row.revenue) }))}
              />
            ) : null}
            {globalView && branchPerformance.length ? (
              <DashboardBarChart
                title={t('dashboard.home.branchPerformance')}
                hint={t('dashboard.home.branchPerformanceHint')}
                icon="store"
                data={branchPerformance.map((row) => ({
                  label: row.branch_name || '—',
                  value: apiNumber(row.net_revenue),
                }))}
              />
            ) : null}
          </View>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  metricGrid: { flexWrap: 'wrap', gap: spacing.sm },
  metric: { flexGrow: 1, flexBasis: '46%', minWidth: 142 },
  chartStack: { gap: spacing.md },
});

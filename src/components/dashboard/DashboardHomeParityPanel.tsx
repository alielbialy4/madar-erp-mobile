import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { AppBadge, AppButton, AppChip } from '@/components/ui';
import { AppDateRangePicker } from '@/components/ui/AppDateRangePicker';
import { AppInlineAlert } from '@/components/feedback';
import { MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { DashboardBarChart } from './DashboardBarChart';
import { DashboardDataTable, StockStatusBadge } from './DashboardDataTable';
import { DashboardDonutChart } from './DashboardDonutChart';
import { DashboardListCard } from './DashboardListCard';
import { RevenueTrendChart } from './RevenueTrendChart';
import type { DashboardHomeData } from '@/api/dashboard';
import type { MainTabParamList } from '@/types/navigation';
import { dateDaysAgoLocal, todayLocalDateString } from '@/utils/dateLocal';
import { dateText, money, numberText } from '@/utils/format';
import { paymentTypeLabel } from '@/utils/paymentLabels';

type Props = {
  data: DashboardHomeData | null;
  dateRange: { from: string; to: string };
  allTime: boolean;
  onChangeFrom: (value: string) => void;
  onChangeTo: (value: string) => void;
  onApplyPreset?: (range: { from: string; to: string }) => void;
  onToggleAllTime: () => void;
  globalView?: boolean;
  navigation?: BottomTabNavigationProp<MainTabParamList>;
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

function firstDayOfCurrentMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export function DashboardHomeParityPanel({
  data,
  dateRange,
  allTime,
  onChangeFrom,
  onChangeTo,
  onApplyPreset,
  onToggleAllTime,
  globalView = false,
  navigation,
}: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const { can, hasFeature } = usePermissions();
  const sales = data?.sales;
  const kpis = sales?.kpis;
  const financial = data?.financial;
  const operational = data?.operational;

  const inventoryEnabled = hasFeature('inventory');
  const reportsEnabled = hasFeature('reports');

  const todayStr = todayLocalDateString();
  const d7Str = dateDaysAgoLocal(6);
  const d30Str = dateDaysAgoLocal(29);
  const monthStartStr = firstDayOfCurrentMonth();

  const activePreset = allTime
    ? 'all'
    : dateRange.from === todayStr && dateRange.to === todayStr
      ? 'today'
      : dateRange.from === d7Str && dateRange.to === todayStr
        ? '7d'
        : dateRange.from === d30Str && dateRange.to === todayStr
          ? '30d'
          : dateRange.from === monthStartStr && dateRange.to === todayStr
            ? 'month'
            : 'custom';

  const applyPresetRange = (from: string, to: string) => {
    if (allTime) onToggleAllTime();
    if (onApplyPreset) {
      onApplyPreset({ from, to });
    } else {
      onChangeFrom(from);
      onChangeTo(to);
    }
  };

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
      color: [c.chartPrimary, c.success, c.warning, c.info, c.refund][index % 5],
    })),
    [c.chartPrimary, c.info, c.refund, c.success, c.warning, financial?.payment_methods, t],
  );

  const daily = sales?.daily ?? [];
  const hourly = sales?.hourly ?? [];
  const topProducts = (sales?.top_products ?? []).slice(0, 6);
  const topCategories = (sales?.top_categories ?? []).slice(0, 6);
  const branchPerformance = operational?.branch_performance ?? [];
  const paymentMethods = financial?.payment_methods ?? [];
  const balances = (financial?.balances ?? []).slice(0, 10);
  const openShifts = operational?.open_shifts ?? [];
  const recentSales = operational?.recent_sales ?? [];
  const lowStock = operational?.low_stock_products ?? [];
  const reconciliationAlerts = Number(financial?.reconciliation_alert_count ?? operational?.alerts?.reconciliation_issues ?? 0);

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
    ...(apiNumber(kpis?.total_tax) > 0 ? [{ label: t('Tax'), value: money(apiNumber(kpis?.total_tax)), tone: 'neutral' as const }] : []),
    ...(apiNumber(kpis?.total_discount) > 0 ? [{ label: t('Discount'), value: money(apiNumber(kpis?.total_discount)), tone: 'neutral' as const }] : []),
    ...(apiNumber(kpis?.total_service_charge) > 0 ? [{ label: t('Service charge'), value: money(apiNumber(kpis?.total_service_charge)), tone: 'neutral' as const }] : []),
    { label: t('dashboard.home.averageDailyRevenue'), value: money(apiNumber(kpis?.avg_daily_revenue)), hint: `${numberText(apiNumber(kpis?.active_selling_days))} ${t('dashboard.home.sellingDays')}`, tone: 'neutral' as const },
    { label: t('dashboard.home.unitsSold'), value: numberText(apiNumber(kpis?.total_quantity_sold)), tone: 'info' as const },
  ];

  return (
    <>
      <MadarSection title={t('dashboard.home.filters')}>
        <MadarSurface style={{ gap: spacing.md }}>
          <View style={[styles.presetRow, flexRow]}>
            <AppChip label={t('ui.dateRange.presets.today', { defaultValue: 'اليوم' })} active={activePreset === 'today'} onPress={() => applyPresetRange(todayStr, todayStr)} />
            <AppChip label={t('ui.dateRange.presets.last7Days', { defaultValue: 'آخر 7 أيام' })} active={activePreset === '7d'} onPress={() => applyPresetRange(d7Str, todayStr)} />
            <AppChip label={t('dashboard.home.last30Days')} active={activePreset === '30d'} onPress={() => applyPresetRange(d30Str, todayStr)} />
            <AppChip label={t('ui.dateRange.presets.thisMonth', { defaultValue: 'هذا الشهر' })} active={activePreset === 'month'} onPress={() => applyPresetRange(monthStartStr, todayStr)} />
            <AppChip label={t('ui.dateRange.presets.all')} active={activePreset === 'all'} onPress={() => { if (!allTime) onToggleAllTime(); }} />
          </View>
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
              {reconciliationAlerts > 0 ? (
                <AppInlineAlert
                  tone="warning"
                  message={t('dashboard.home.reconciliationAlerts', {
                    count: reconciliationAlerts,
                    defaultValue: `يوجد ${reconciliationAlerts} تنبيه مطابقة مالية يتطلب المراجعة`,
                  })}
                />
              ) : null}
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
            {financial?.available && paymentMethods.length > 0 ? (
              <DashboardDataTable
                title={t('dashboard.home.paymentMethods')}
                hint={t('dashboard.home.paymentMethodsHint')}
                columns={[
                  { key: 'method', label: t('dashboard.home.paymentMethod'), flex: 1.2 },
                  { key: 'collected', label: t('dashboard.home.paidSales'), align: 'end', width: 108 },
                  { key: 'refunds', label: t('dashboard.home.refunds'), align: 'end', width: 100 },
                  { key: 'net', label: t('dashboard.home.netMovement'), align: 'end', width: 108 },
                ]}
                rows={paymentMethods.map((row) => ({
                  method: paymentLabel(row.payment_method, t),
                  collected: money(apiNumber(row.collected)),
                  refunds: money(apiNumber(row.refunds)),
                  net: money(apiNumber(row.net_collections ?? row.collected)),
                }))}
              />
            ) : null}
            {financial?.available && balances.length > 0 ? (
              <DashboardDataTable
                title={t('dashboard.home.accounts')}
                hint={t('dashboard.home.accountsHint')}
                columns={[
                  { key: 'account', label: t('dashboard.home.account'), flex: 1.4 },
                  { key: 'method', label: t('dashboard.home.paymentMethod'), width: 100 },
                  { key: 'balance', label: t('dashboard.home.balance'), align: 'end', width: 112 },
                  { key: 'net', label: t('dashboard.home.netMovement'), align: 'end', width: 108 },
                ]}
                rows={balances.map((acc) => ({
                  account: [acc.account, acc.masked_identifier || acc.provider_name].filter(Boolean).join(' · '),
                  method: acc.payment_method ? paymentLabel(acc.payment_method, t) : '—',
                  balance: money(apiNumber(acc.current_balance)),
                  net: money(apiNumber(acc.period_net)),
                }))}
                onRowPress={navigation ? () => navigation.navigate('MoreTab', { screen: 'FinancialAccounts' }) : undefined}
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
              <>
                <DashboardBarChart
                  title={t('dashboard.home.branchPerformance')}
                  hint={t('dashboard.home.branchPerformanceHint')}
                  icon="store"
                  data={branchPerformance.map((row) => ({
                    label: row.branch_name || '—',
                    value: apiNumber(row.net_revenue),
                  }))}
                />
                <DashboardDataTable
                  title={t('dashboard.home.branchPerformance')}
                  hint={t('dashboard.home.branchPerformanceHint')}
                  badge={`${branchPerformance.length}`}
                  columns={[
                    { key: 'branch', label: t('dashboard.home.branch'), flex: 1.3 },
                    { key: 'net', label: t('dashboard.home.netSales'), align: 'end', width: 108 },
                    { key: 'orders', label: t('dashboard.home.orders'), align: 'center', width: 76 },
                    { key: 'avg', label: t('dashboard.home.averageOrder'), align: 'end', width: 100 },
                    { key: 'share', label: t('dashboard.home.contribution'), align: 'end', width: 76 },
                  ]}
                  rows={branchPerformance.map((row) => ({
                    branch: row.branch_name || '—',
                    net: money(apiNumber(row.net_revenue)),
                    orders: numberText(apiNumber(row.orders_count)),
                    avg: money(apiNumber(row.avg_order_value)),
                    share: `${numberText(Number(apiNumber(row.contribution_pct).toFixed(1)))}%`,
                  }))}
                />
              </>
            ) : null}
            {openShifts.length > 0 ? (
              <DashboardDataTable
                title={t('dashboard.home.shifts')}
                hint={t('dashboard.home.shiftsHint')}
                badge={`${openShifts.length}`}
                badgeTone="success"
                columns={[
                  { key: 'branch', label: t('dashboard.home.branch'), flex: 1 },
                  { key: 'cashier', label: t('dashboard.home.cashier'), flex: 1 },
                  { key: 'opened', label: t('dashboard.home.openedAt'), width: 132 },
                  { key: 'status', label: t('dashboard.home.status'), align: 'center', width: 92 },
                ]}
                rows={openShifts.map((shift) => ({
                  branch: shift.branch_name || '—',
                  cashier: shift.cashier_name || '—',
                  opened: shift.opened_at ? dateText(shift.opened_at) : '—',
                  status: <AppBadge label={t('dashboard.status.openShift')} tone="success" />,
                }))}
                onRowPress={navigation ? () => navigation.navigate('MoreTab', { screen: 'ShiftManagement' }) : undefined}
              />
            ) : null}
            {recentSales.length > 0 ? (
              <DashboardListCard
                title={t('dashboard.home.recentActivity')}
                hint={t('dashboard.home.recentActivityHint')}
                sectionIcon="receipt"
                badge={`${recentSales.length}`}
                items={recentSales.map((sale) => ({
                  id: String(sale.id),
                  title: sale.invoice_number || `#${sale.id}`,
                  subtitle: [sale.branch_name, sale.customer_name].filter(Boolean).join(' · ') || '—',
                  meta: money(apiNumber(sale.total)),
                  icon: 'receipt',
                  iconTone: 'accent',
                  onPress: navigation
                    ? () => navigation.navigate('SalesTab', { screen: 'SaleDetail', params: { id: Number(sale.id) } })
                    : undefined,
                }))}
                emptyMessage={t('dashboard.home.noPeriodData')}
              />
            ) : null}
            {inventoryEnabled && lowStock.length > 0 ? (
              <DashboardDataTable
                title={t('dashboard.home.inventoryAlerts')}
                hint={t('dashboard.home.inventoryHint')}
                badge={`${lowStock.length}`}
                badgeTone="warning"
                columns={[
                  { key: 'name', label: t('dashboard.home.product'), flex: 1.3 },
                  { key: 'qty', label: t('dashboard.home.currentStock'), align: 'center', width: 84 },
                  { key: 'threshold', label: t('dashboard.home.alertLevel'), align: 'center', width: 84 },
                  { key: 'status', label: t('dashboard.home.status'), align: 'center', width: 92 },
                ]}
                rows={lowStock.map((product) => {
                  const qty = apiNumber(product.stock_quantity);
                  return {
                    name: product.name || '—',
                    qty: numberText(qty),
                    threshold: numberText(apiNumber(product.min_stock_alert)),
                    status: <StockStatusBadge quantity={qty} />,
                  };
                })}
                onRowPress={navigation
                  ? (_row, idx) => {
                      const prod = lowStock[idx];
                      if (prod?.id) {
                        navigation.navigate('ProductsTab', {
                          screen: 'ProductDetail',
                          params: { id: Number(prod.id), name: prod.name },
                        });
                      }
                    }
                  : undefined}
              />
            ) : null}
          </View>

          {navigation ? (
            <MadarSection title={t('dashboard.home.quickActions')}>
              <MadarSurface style={styles.quickStrip}>
                <View style={[styles.quickRow, flexRow]}>
                  {hasFeature('pos') && can('process_sales') ? (
                    <AppButton
                      title={t('dashboard.home.openPos')}
                      size="sm"
                      onPress={() => navigation.navigate('POSTab')}
                    />
                  ) : null}
                  {reportsEnabled ? (
                    <AppButton
                      title={t('dashboard.home.viewPayments')}
                      variant="outline"
                      size="sm"
                      onPress={() => navigation.navigate('MoreTab', { screen: 'FinancialAccounts' })}
                    />
                  ) : null}
                  {inventoryEnabled ? (
                    <AppButton
                      title={t('dashboard.home.viewInventory')}
                      variant="outline"
                      size="sm"
                      onPress={() => navigation.navigate('MoreTab', { screen: 'Inventory' })}
                    />
                  ) : null}
                  {reportsEnabled ? (
                    <>
                      <AppButton
                        title={t('dashboard.home.viewExpenses')}
                        variant="outline"
                        size="sm"
                        onPress={() => navigation.navigate('MoreTab', { screen: 'ReportViewer', params: { reportId: 'expenses' } })}
                      />
                      <AppButton
                        title={t('dashboard.home.viewDelivery')}
                        variant="outline"
                        size="sm"
                        onPress={() => navigation.navigate('MoreTab', { screen: 'ReportViewer', params: { reportId: 'delivery' } })}
                      />
                    </>
                  ) : null}
                </View>
              </MadarSurface>
            </MadarSection>
          ) : null}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  presetRow: { flexWrap: 'wrap', gap: spacing.xs },
  metricGrid: { flexWrap: 'wrap', gap: spacing.sm },
  metric: { flexGrow: 1, flexBasis: '46%', minWidth: 142 },
  chartStack: { gap: spacing.md },
  quickStrip: { gap: spacing.sm },
  quickRow: { flexWrap: 'wrap', gap: spacing.sm },
});

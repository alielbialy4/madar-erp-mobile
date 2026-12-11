import React, { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { AppBadge, AppButton, AppChip, AppText } from '@/components/ui';
import { AppDateRangePicker } from '@/components/ui/AppDateRangePicker';
import { AppInlineAlert } from '@/components/feedback';
import { MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { SIDEBAR_BORDER, SIDEBAR_FOOTER_BTN_BG, SIDEBAR_MUTED } from '@/constants/sidebarLayout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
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
  const { width } = useWindowDimensions();
  const isTablet = width >= 900;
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
    () =>
      (financial?.payment_methods ?? []).map((row, index) => ({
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
  const reconciliationAlerts = Number(
    financial?.reconciliation_alert_count ?? operational?.alerts?.reconciliation_issues ?? 0,
  );

  const heroSubMetrics = [
    {
      label: t('dashboard.home.grossSales'),
      value: money(apiNumber(kpis?.gross_revenue)),
    },
    {
      label: t('dashboard.home.orders'),
      value: numberText(apiNumber(kpis?.orders_count)),
    },
    {
      label: t('dashboard.home.averageOrder'),
      value: money(apiNumber(kpis?.avg_order_value)),
    },
  ];

  const metrics: {
    label: string;
    value: string;
    hint?: string;
    tone: 'neutral' | 'positive' | 'negative' | 'warning' | 'info';
    icon: keyof typeof MaterialIcons.glyphMap;
  }[] = [
    {
      label: t('dashboard.home.refunds'),
      value: money(apiNumber(kpis?.total_refunds)),
      hint: t('dashboard.home.refundsHint'),
      tone: 'warning',
      icon: 'assignment-return',
    },
    ...(kpis?.sale_cohort_net_sales != null
      ? [
          {
            label: t('dashboard.home.saleCohortNetSales'),
            value: money(apiNumber(kpis.sale_cohort_net_sales)),
            hint: t('dashboard.home.saleCohortNetSalesHint'),
            tone: 'info' as const,
            icon: 'insights' as const,
          },
        ]
      : []),
    ...(kpis?.gross_profit != null && kpis.cogs_status === 'available'
      ? [
          {
            label: t('dashboard.home.grossProfit'),
            value: money(apiNumber(kpis.gross_profit)),
            hint:
              kpis.gross_margin_pct == null
                ? undefined
                : `${t('dashboard.home.grossMargin')}: ${numberText(apiNumber(kpis.gross_margin_pct))}%`,
            tone: 'positive' as const,
            icon: 'trending-up' as const,
          },
        ]
      : []),
    ...(financial?.available && financial.expenses_paid != null
      ? [
          {
            label: t('dashboard.home.expenses'),
            value: money(apiNumber(financial.expenses_paid)),
            hint: t('dashboard.home.expensesHint'),
            tone: 'warning' as const,
            icon: 'account-balance-wallet' as const,
          },
        ]
      : []),
    ...(financial?.available
      ? [
          {
            label: t('dashboard.home.paidSales'),
            value: money(apiNumber(kpis?.total_paid)),
            hint: t('dashboard.home.paidSalesHint'),
            tone: 'positive' as const,
            icon: 'payments' as const,
          },
          {
            label: t('dashboard.home.unpaidBalance'),
            value: money(apiNumber(kpis?.unpaid_balance)),
            hint: t('dashboard.home.unpaidBalanceHint'),
            tone: 'warning' as const,
            icon: 'pending-actions' as const,
          },
        ]
      : []),
    ...(apiNumber(kpis?.total_tax) > 0
      ? [{ label: t('Tax'), value: money(apiNumber(kpis?.total_tax)), tone: 'neutral' as const, icon: 'receipt-long' as const }]
      : []),
    ...(apiNumber(kpis?.total_discount) > 0
      ? [{ label: t('Discount'), value: money(apiNumber(kpis?.total_discount)), tone: 'neutral' as const, icon: 'local-offer' as const }]
      : []),
    ...(apiNumber(kpis?.total_service_charge) > 0
      ? [
          {
            label: t('reports.salesDashboard.serviceCharge', { defaultValue: 'رسوم الخدمة' }),
            value: money(apiNumber(kpis?.total_service_charge)),
            tone: 'neutral' as const,
            icon: 'room-service' as const,
          },
        ]
      : []),
    {
      label: t('dashboard.home.averageDailyRevenue'),
      value: money(apiNumber(kpis?.avg_daily_revenue)),
      hint: `${numberText(apiNumber(kpis?.active_selling_days))} ${t('dashboard.home.sellingDays')}`,
      tone: 'neutral',
      icon: 'today',
    },
    {
      label: t('dashboard.home.unitsSold'),
      value: numberText(apiNumber(kpis?.total_quantity_sold)),
      tone: 'info',
      icon: 'inventory-2',
    },
  ];

  return (
    <View style={styles.root}>
      {/* Web-Matched Unified Filter Bar */}
      <MadarSurface style={styles.filterBarCard}>
        <View style={[styles.filterBarRow, isTablet && styles.filterBarRowTablet]}>
          <View style={styles.presetRow}>
            <AppChip
              label={t('ui.dateRange.presets.today', { defaultValue: 'اليوم' })}
              active={activePreset === 'today'}
              onPress={() => applyPresetRange(todayStr, todayStr)}
            />
            <AppChip
              label={t('ui.dateRange.presets.last7Days', { defaultValue: 'آخر 7 أيام' })}
              active={activePreset === '7d'}
              onPress={() => applyPresetRange(d7Str, todayStr)}
            />
            <AppChip
              label={t('dashboard.home.last30Days')}
              active={activePreset === '30d'}
              onPress={() => applyPresetRange(d30Str, todayStr)}
            />
            <AppChip
              label={t('ui.dateRange.presets.thisMonth', { defaultValue: 'هذا الشهر' })}
              active={activePreset === 'month'}
              onPress={() => applyPresetRange(monthStartStr, todayStr)}
            />
            <AppChip
              label={t('ui.dateRange.presets.all')}
              active={activePreset === 'all'}
              onPress={() => {
                if (!allTime) onToggleAllTime();
              }}
            />
          </View>

          <View style={[styles.rangePickerSlot, isTablet && styles.rangePickerSlotTablet]}>
            <AppDateRangePicker
              fromDate={dateRange.from}
              toDate={dateRange.to}
              onChangeFrom={onChangeFrom}
              onChangeTo={onChangeTo}
              onApplyRange={applyPresetRange}
              allTime={allTime}
              onSelectAllTime={() => {
                if (!allTime) onToggleAllTime();
              }}
              clearable={false}
            />
          </View>
        </View>
      </MadarSurface>

      {kpis ? (
        <>
          {/* Web Signature Deep Navy Executive Revenue Hero */}
          <View style={[styles.revenueHero, { backgroundColor: c.sidebar }, elevation(c, 'md')]}>
            <View style={[styles.revenueHeroTop, isTablet && styles.revenueHeroTopTablet]}>
              <View style={styles.revenueHeroMain}>
                <View style={styles.revenueLabelRow}>
                  <View style={[styles.revenueBadgeDot, { backgroundColor: c.navDot }]} />
                  <AppText style={[styles.revenueEyebrow, { color: SIDEBAR_MUTED }]}>
                    {t('dashboard.home.netSales')}
                  </AppText>
                  {revenueDelta != null ? (
                    <View
                      style={[
                        styles.heroDeltaPill,
                        {
                          backgroundColor:
                            revenueDelta >= 0 ? 'rgba(21, 128, 61, 0.28)' : 'rgba(220, 38, 38, 0.28)',
                          borderColor:
                            revenueDelta >= 0 ? 'rgba(74, 222, 128, 0.35)' : 'rgba(248, 113, 113, 0.35)',
                        },
                      ]}
                    >
                      <MaterialIcons
                        name={revenueDelta >= 0 ? 'trending-up' : 'trending-down'}
                        size={13}
                        color={c.sidebarForeground}
                      />
                      <AppText translate={false} style={[styles.heroDeltaText, { color: c.sidebarForeground }]}>
                        {`${revenueDelta > 0 ? '+' : ''}${numberText(Number(revenueDelta.toFixed(1)))}%`}
                      </AppText>
                    </View>
                  ) : null}
                </View>

                <AppText
                  numeric
                  translate={false}
                  style={[styles.revenueHeroAmount, { color: c.sidebarForeground }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {money(apiNumber(kpis.net_revenue))}
                </AppText>

                <AppText style={[styles.revenueHeroHint, { color: SIDEBAR_MUTED }]} numberOfLines={2}>
                  {t('dashboard.home.netSalesHint')}
                </AppText>
              </View>

              <View style={[styles.heroStatsStrip, isTablet && styles.heroStatsStripTablet]}>
                {heroSubMetrics.map((sub, idx) => (
                  <View
                    key={sub.label}
                    style={[
                      styles.heroStatBox,
                      {
                        backgroundColor: SIDEBAR_FOOTER_BTN_BG,
                        borderColor: SIDEBAR_BORDER,
                      },
                      idx > 0 && styles.heroStatSpacer,
                    ]}
                  >
                    <AppText style={[styles.heroStatLabel, { color: SIDEBAR_MUTED }]} numberOfLines={1}>
                      {sub.label}
                    </AppText>
                    <AppText
                      numeric
                      translate={false}
                      style={[styles.heroStatValue, { color: c.sidebarForeground }]}
                      numberOfLines={1}
                    >
                      {sub.value}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {/* Responsive Executive KPI Metric Grid */}
          <View style={styles.metricGrid}>
            {metrics.map((metric, index) => (
              <MetricBlock
                key={`${metric.label}-${index}`}
                label={metric.label}
                value={metric.value}
                hint={metric.hint}
                level="C"
                tone={metric.tone}
                icon={metric.icon}
                style={isTablet ? styles.metricTablet : styles.metricPhone}
              />
            ))}
          </View>

          {financial?.available === false ? (
            <AppInlineAlert message={t('dashboard.home.financialRestricted')} />
          ) : null}
          {reconciliationAlerts > 0 ? (
            <AppInlineAlert
              tone="warning"
              message={t('dashboard.home.reconciliationAlerts', {
                count: reconciliationAlerts,
                defaultValue: `يوجد ${reconciliationAlerts} تنبيه مطابقة مالية يتطلب المراجعة`,
              })}
            />
          ) : null}

          {/* Sales Trend Chart */}
          <RevenueTrendChart
            days={daily.map((row) => row.date)}
            revenue={daily.map((row) => apiNumber(row.net_revenue))}
            title={t('dashboard.home.salesPerformance')}
            hint={t('dashboard.home.salesPerformanceHint')}
            badge={
              allTime
                ? t('ui.dateRange.presets.all')
                : t('dashboard.home.period', { from: dateRange.from, to: dateRange.to })
            }
            variant="line"
          />

          {/* Payment Methods Breakdown (2-column on Tablet) */}
          {financial?.available && (paymentData.length > 0 || paymentMethods.length > 0) ? (
            <View style={isTablet ? styles.twoColGrid : styles.chartStack}>
              <View style={isTablet ? styles.colHalf : undefined}>
                <DashboardDonutChart
                  title={t('dashboard.home.paymentMethods')}
                  hint={t('dashboard.home.paymentMethodsHint')}
                  data={paymentData}
                />
              </View>
              {paymentMethods.length > 0 ? (
                <View style={isTablet ? styles.colHalf : undefined}>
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
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Hourly Sales & Top Products (2-column on Tablet) */}
          {hourly.length > 0 || topProducts.length > 0 ? (
            <View style={isTablet && hourly.length > 0 && topProducts.length > 0 ? styles.twoColGrid : styles.chartStack}>
              {hourly.length > 0 ? (
                <View style={isTablet && topProducts.length > 0 ? styles.colHalf : undefined}>
                  <DashboardBarChart
                    title={t('dashboard.home.hourlySales')}
                    hint={t('dashboard.home.hourlySalesHint')}
                    data={hourly.map((row) => ({
                      label: row.label?.trim() || `${String(row.hour).padStart(2, '0')}:00`,
                      value: apiNumber(row.net_revenue ?? row.revenue),
                    }))}
                  />
                </View>
              ) : null}
              {topProducts.length > 0 ? (
                <View style={isTablet && hourly.length > 0 ? styles.colHalf : undefined}>
                  <DashboardBarChart
                    title={t('dashboard.home.topProducts')}
                    hint={t('dashboard.home.productsHint')}
                    icon="inventory-2"
                    data={topProducts.map((row) => ({
                      label: row.product_name || '—',
                      value: apiNumber(row.revenue),
                    }))}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Top Categories & Financial Accounts (2-column on Tablet) */}
          {topCategories.length > 0 || (financial?.available && balances.length > 0) ? (
            <View
              style={
                isTablet && topCategories.length > 0 && financial?.available && balances.length > 0
                  ? styles.twoColGrid
                  : styles.chartStack
              }
            >
              {topCategories.length > 0 ? (
                <View
                  style={
                    isTablet && financial?.available && balances.length > 0 ? styles.colHalf : undefined
                  }
                >
                  <DashboardBarChart
                    title={t('dashboard.home.topCategories')}
                    hint={t('dashboard.home.productsHint')}
                    icon="category"
                    data={topCategories.map((row) => ({
                      label: row.category_name || '—',
                      value: apiNumber(row.revenue),
                    }))}
                  />
                </View>
              ) : null}
              {financial?.available && balances.length > 0 ? (
                <View style={isTablet && topCategories.length > 0 ? styles.colHalf : undefined}>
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
                    onRowPress={
                      navigation ? () => navigation.navigate('MoreTab', { screen: 'FinancialAccounts' }) : undefined
                    }
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Global Branch Performance */}
          {globalView && branchPerformance.length > 0 ? (
            <View style={isTablet ? styles.twoColGrid : styles.chartStack}>
              <View style={isTablet ? styles.colHalf : undefined}>
                <DashboardBarChart
                  title={t('dashboard.home.branchPerformance')}
                  hint={t('dashboard.home.branchPerformanceHint')}
                  icon="store"
                  data={branchPerformance.map((row) => ({
                    label: row.branch_name || '—',
                    value: apiNumber(row.net_revenue),
                  }))}
                />
              </View>
              <View style={isTablet ? styles.colHalf : undefined}>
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
              </View>
            </View>
          ) : null}

          {/* Open Shifts */}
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
              onRowPress={
                navigation ? () => navigation.navigate('MoreTab', { screen: 'ShiftManagement' }) : undefined
              }
            />
          ) : null}

          {/* Recent Activity & Inventory Alerts (2-column on Tablet) */}
          {recentSales.length > 0 || (inventoryEnabled && lowStock.length > 0) ? (
            <View
              style={
                isTablet && recentSales.length > 0 && inventoryEnabled && lowStock.length > 0
                  ? styles.twoColGrid
                  : styles.chartStack
              }
            >
              {recentSales.length > 0 ? (
                <View style={isTablet && inventoryEnabled && lowStock.length > 0 ? styles.colHalf : undefined}>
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
                </View>
              ) : null}

              {inventoryEnabled && lowStock.length > 0 ? (
                <View style={isTablet && recentSales.length > 0 ? styles.colHalf : undefined}>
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
                    onRowPress={
                      navigation
                        ? (_row, idx) => {
                            const prod = lowStock[idx];
                            if (prod?.id) {
                              navigation.navigate('ProductsTab', {
                                screen: 'ProductDetail',
                                params: { id: Number(prod.id), name: prod.name },
                              });
                            }
                          }
                        : undefined
                    }
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Quick Actions Bar */}
          {navigation ? (
            <MadarSection title={t('dashboard.home.quickActions')}>
              <MadarSurface style={styles.quickStrip}>
                <View style={styles.quickRow}>
                  {hasFeature('pos') && can('process_sales') ? (
                    <AppButton
                      title={t('dashboard.home.openPos')}
                      size="sm"
                      icon={<MaterialIcons name="point-of-sale" size={16} color={c.primaryForeground} />}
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
                        onPress={() =>
                          navigation.navigate('MoreTab', { screen: 'ReportViewer', params: { reportId: 'expenses' } })
                        }
                      />
                      <AppButton
                        title={t('dashboard.home.viewDelivery')}
                        variant="outline"
                        size="sm"
                        onPress={() =>
                          navigation.navigate('MoreTab', { screen: 'ReportViewer', params: { reportId: 'delivery' } })
                        }
                      />
                    </>
                  ) : null}
                </View>
              </MadarSurface>
            </MadarSection>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.lg,
  },
  filterBarCard: {
    padding: spacing.md,
  },
  filterBarRow: {
    gap: spacing.md,
  },
  filterBarRowTablet: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'nowrap',
  },
  presetRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs,
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  rangePickerSlot: {
    width: '100%',
  },
  rangePickerSlotTablet: {
    width: 'auto',
    minWidth: 232,
    maxWidth: 276,
    flexShrink: 0,
  },
  revenueHero: {
    borderRadius: radius.card,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: SIDEBAR_BORDER,
  },
  revenueHeroTop: {
    gap: spacing.lg,
  },
  revenueHeroTopTablet: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  revenueHeroMain: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs + 2,
  },
  revenueLabelRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  revenueBadgeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  revenueEyebrow: {
    ...textStart,
    fontSize: typography.controlLabel,
    fontFamily: fonts.bold,
    letterSpacing: 0.3,
  },
  heroDeltaPill: {
    ...flexRow,
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  heroDeltaText: {
    fontSize: 11.5,
    fontFamily: fonts.bold,
  },
  revenueHeroAmount: {
    ...textStart,
    fontSize: 34,
    lineHeight: 42,
    fontFamily: fonts.extraBold,
    fontWeight: '800',
  },
  revenueHeroHint: {
    ...textStart,
    fontSize: typography.metadata,
    fontFamily: fonts.regular,
    lineHeight: 18,
  },
  heroStatsStrip: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  heroStatsStripTablet: {
    flexShrink: 0,
  },
  heroStatBox: {
    minWidth: 132,
    flexGrow: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.button,
    borderWidth: 1,
    gap: 2,
  },
  heroStatSpacer: {},
  heroStatLabel: {
    ...textStart,
    fontSize: 11,
    fontFamily: fonts.medium,
  },
  heroStatValue: {
    ...textLtr,
    fontSize: 15,
    fontFamily: fonts.bold,
  },
  metricGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metricPhone: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 146,
  },
  metricTablet: {
    flexGrow: 1,
    flexBasis: '31%',
    minWidth: 196,
  },
  twoColGrid: {
    ...flexRow,
    alignItems: 'stretch',
    gap: spacing.lg,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
  },
  chartStack: {
    gap: spacing.lg,
  },
  quickStrip: {
    padding: spacing.md,
  },
  quickRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});

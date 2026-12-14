import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { AppBadge, AppButton, AppChip, AppIcon, AppText } from '@/components/ui';
import { AppDateRangePicker } from '@/components/ui/AppDateRangePicker';
import { AppInlineAlert } from '@/components/feedback';
import { MadarSection, MadarSurface, MetricBlock, FinancialValue } from '@/components/madar';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { SIDEBAR_BORDER, SIDEBAR_FOOTER_BTN_BG, SIDEBAR_MUTED } from '@/constants/sidebarLayout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { DashboardBarChart } from './DashboardBarChart';
import { DashboardDataTable, StockStatusBadge } from './DashboardDataTable';
import { DashboardDonutChart } from './DashboardDonutChart';
import { DashboardHourlySalesChart } from './DashboardHourlySalesChart';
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

function paymentMethodMeta(
  value?: string | null,
): { icon: 'payments' | 'credit-card' | 'account-balance-wallet' | 'account-balance'; badgeTone: 'success' | 'info' | 'default' | 'neutral' } {
  const key = (value ?? '').trim().toLowerCase();
  if (key.includes('cash')) return { icon: 'payments', badgeTone: 'success' };
  if (key.includes('card') || key.includes('visa') || key.includes('master')) {
    return { icon: 'credit-card', badgeTone: 'info' };
  }
  if (key.includes('wallet') || key.includes('insta') || key.includes('electronic')) {
    return { icon: 'account-balance-wallet', badgeTone: 'default' };
  }
  return { icon: 'account-balance', badgeTone: 'neutral' };
}

function formatHourLabel(hour: number, lang?: string): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (lang?.startsWith('fr')) return `${String(h).padStart(2, '0')}:00`;
  if (lang?.startsWith('en')) return `${h12} ${h < 12 ? 'AM' : 'PM'}`;
  return `${h12} ${h < 12 ? 'ص' : 'م'}`;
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
  const { t, i18n } = useTranslation();
  const c = useColors();
  const { width } = useWindowDimensions();
  const isTablet = width >= 900;
  const isUltraWide = width >= 1480;
  const { can, hasFeature } = usePermissions();
  const isCompactPhone = width < 375;
  const langPrefix = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const localizedCopy =
    langPrefix === 'en'
      ? {
          operationsNow: 'Live Operations',
          vsPreviousPeriod: 'vs previous period',
          outOfStockItems: 'out-of-stock items',
          lowStockItems: 'low-stock items',
          reconciliationAlertsLabel: 'financial reconciliation alerts',
        }
      : langPrefix === 'fr'
        ? {
            operationsNow: 'Opérations en direct',
            vsPreviousPeriod: 'vs période précédente',
            outOfStockItems: 'articles en rupture',
            lowStockItems: 'articles en stock bas',
            reconciliationAlertsLabel: 'alertes de rapprochement financier',
          }
        : {
            operationsNow: 'العمليات الآن',
            vsPreviousPeriod: 'مقارنة بالفترة السابقة',
            outOfStockItems: 'أصناف نافدة',
            lowStockItems: 'أصناف منخفضة المخزون',
            reconciliationAlertsLabel: 'تنبيه مطابقة مالية',
          };
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const sales = data?.sales;
  const kpis = sales?.kpis;
  const financial = data?.financial;
  const operational = data?.operational;
  const unavailableText = t('reports.metrics.unavailable', { defaultValue: 'غير متاح' });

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
    const currentValue = kpis?.net_revenue;
    if (previousValue == null || currentValue == null || previousValue === '' || currentValue === '') return null;
    const previous = Number(previousValue);
    const current = Number(currentValue);
    if (!Number.isFinite(previous) || !Number.isFinite(current) || previous === 0) return null;
    const raw = ((current - previous) / Math.abs(previous)) * 100;
    return Math.round(raw * 10) / 10;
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
  const openShiftCount = Number(operational?.alerts?.open_shifts ?? openShifts.length ?? 0);
  const lowStockCount = Number(operational?.alerts?.low_stock_products ?? lowStock.length ?? 0);
  const outOfStockCount = Number(
    operational?.alerts?.out_of_stock_products ??
      lowStock.filter((p) => p.out_of_stock || apiNumber(p.stock_quantity) <= 0).length ??
      0,
  );
  const activeBranchCount = Number(operational?.branch_count ?? branchPerformance.length ?? 0);
  const reconciliationAlerts = Number(
    financial?.reconciliation_alert_count ?? operational?.alerts?.reconciliation_issues ?? 0,
  );

  const heroSubMetrics = [
    {
      label: t('dashboard.home.grossSales'),
      value: money(apiNumber(kpis?.gross_revenue)),
    },
    {
      label: t('dashboard.home.refunds'),
      value: money(apiNumber(kpis?.total_refunds)),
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

  const opsSignals = [
    {
      label: t('dashboard.home.shifts', { defaultValue: 'الورديات المفتوحة' }),
      value: numberText(openShiftCount),
    },
    {
      label: t('dashboard.home.activeBranches', { defaultValue: 'الفروع النشطة' }),
      value: numberText(activeBranchCount),
    },
    ...(inventoryEnabled
      ? [
          {
            label: t('dashboard.home.outOfStock', { defaultValue: 'أصناف نافدة' }),
            value: numberText(outOfStockCount),
          },
          {
            label: t('dashboard.home.lowStock', { defaultValue: 'مخزون منخفض' }),
            value: numberText(lowStockCount),
          },
        ]
      : []),
  ];

  const metrics: {
    label: string;
    value: string;
    hint?: string;
    tone: 'neutral' | 'positive' | 'negative' | 'warning' | 'info';
    icon: string;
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
      : kpis?.cogs_status === 'unavailable'
        ? [
            {
              label: t('dashboard.home.grossProfit'),
              value: unavailableText,
              tone: 'neutral' as const,
              icon: 'trending-up' as const,
            },
          ]
        : []),
    {
      label: t('dashboard.home.expenses'),
      value:
        financial?.available && financial.expenses_paid != null
          ? money(apiNumber(financial.expenses_paid))
          : unavailableText,
      hint: financial?.available === false ? t('dashboard.home.financialRestricted') : t('dashboard.home.expensesHint'),
      tone: financial?.available ? 'warning' : 'neutral',
      icon: 'account-balance-wallet',
    },
    {
      label: t('dashboard.home.paidSales'),
      value: money(apiNumber(kpis?.total_paid)),
      hint: t('dashboard.home.paidSalesHint'),
      tone: 'positive',
      icon: 'payments',
    },
    {
      label: t('dashboard.home.unpaidBalance'),
      value: money(apiNumber(kpis?.unpaid_balance)),
      hint: t('dashboard.home.unpaidBalanceHint'),
      tone: 'warning',
      icon: 'pending-actions',
    },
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
      value: kpis?.avg_daily_revenue == null ? unavailableText : money(apiNumber(kpis.avg_daily_revenue)),
      hint:
        kpis?.active_selling_days == null
          ? undefined
          : `${numberText(apiNumber(kpis.active_selling_days))} ${t('dashboard.home.sellingDays')}`,
      tone: 'neutral',
      icon: 'today',
    },
    {
      label: t('dashboard.home.unitsSold'),
      value: kpis?.total_quantity_sold == null ? unavailableText : numberText(apiNumber(kpis.total_quantity_sold)),
      tone: 'info',
      icon: 'inventory-2',
    },
  ];

  return (
    <View style={styles.root}>
      {/* MADAR SIGNATURE Compact Command & Period Bar */}
      <MadarSurface style={styles.filterBarCard}>
        <View style={[styles.filterBarRow, isTablet && styles.filterBarRowTablet]}>
          <View style={styles.presetCluster}>
            {isTablet ? (
              <View
                style={[
                  styles.periodLeadBadge,
                  { backgroundColor: c.surfaceSecondary, borderColor: c.borderSubtle },
                ]}
              >
                <AppIcon name="today" size={14} color={c.accent} />
                <AppText style={[styles.periodLeadText, { color: c.textSecondary }]}>
                  {langPrefix === 'fr' ? 'Période' : langPrefix === 'en' ? 'Period' : 'الفترة'}
                </AppText>
              </View>
            ) : null}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presetRow}
              style={styles.presetScroll}
            >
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
          </ScrollView>
          </View>

          <View style={[styles.rangePickerSlot, isTablet && styles.rangePickerSlotTablet]}>
            <AppDateRangePicker
              hideTitle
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
          {/* MADAR SIGNATURE Deep Navy Executive Revenue Hero */}
          <View
            style={[
              styles.revenueHero,
              isCompactPhone && styles.revenueHeroCompact,
              { backgroundColor: c.surfaceSignature, borderColor: c.surfaceSignatureBorder },
              elevation(c, 'md'),
            ]}
          >
            <View style={[styles.heroAccentBar, { backgroundColor: c.navDot }]} />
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
                      <AppIcon
                        name={revenueDelta >= 0 ? 'trending-up' : 'trending-down'}
                        size={13}
                        color={c.sidebarForeground}
                        weight="bold"
                      />
                      <AppText translate={false} style={[styles.heroDeltaText, { color: c.sidebarForeground }]}>
                        {`${revenueDelta > 0 ? '+' : ''}${numberText(Number(revenueDelta.toFixed(1)))}%`}
                      </AppText>
                    </View>
                  ) : null}
                  {revenueDelta != null ? (
                    <AppText style={[styles.heroDeltaCaption, { color: SIDEBAR_MUTED }]}>
                      {localizedCopy.vsPreviousPeriod}
                    </AppText>
                  ) : null}
                </View>

                <AppText
                  numeric
                  translate={false}
                  style={[
                    styles.revenueHeroAmount,
                    width < 360
                      ? { fontSize: 25, lineHeight: 32 }
                      : width < 430
                        ? { fontSize: 30, lineHeight: 37 }
                        : null,
                    { color: c.sidebarForeground },
                  ]}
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

            {/* Live Operations Now Signals Strip */}
            <View style={[styles.opsNowStrip, isTablet && styles.opsNowStripTablet, { borderTopColor: SIDEBAR_BORDER }]}>
              <AppText style={[styles.opsNowTitle, { color: SIDEBAR_MUTED }]}>
                {localizedCopy.operationsNow}
              </AppText>
              <View style={styles.opsNowItems}>
                {opsSignals.map((sig) => (
                  <View key={sig.label} style={styles.opsNowPill}>
                    <AppText style={[styles.opsNowLabel, { color: SIDEBAR_MUTED }]}>{sig.label}:</AppText>
                    <AppText numeric translate={false} style={[styles.opsNowValue, { color: c.sidebarForeground }]}>
                      {sig.value}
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
          {openShiftCount > 0 || (inventoryEnabled && (lowStockCount > 0 || outOfStockCount > 0)) || reconciliationAlerts > 0 ? (
            <AppInlineAlert
              tone={reconciliationAlerts > 0 || (inventoryEnabled && outOfStockCount > 0) ? 'warning' : 'info'}
              message={[
                openShiftCount > 0 ? `${openShiftCount} ${t('dashboard.home.shifts', { defaultValue: 'ورديات مفتوحة' })}` : '',
                inventoryEnabled && outOfStockCount > 0 ? `${outOfStockCount} ${localizedCopy.outOfStockItems}` : '',
                inventoryEnabled && lowStockCount > 0 ? `${lowStockCount} ${localizedCopy.lowStockItems}` : '',
                reconciliationAlerts > 0
                  ? `${reconciliationAlerts} ${localizedCopy.reconciliationAlertsLabel}`
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')}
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

          {/* Payment Methods Breakdown (2-column only on ultra-wide so 4-col table never clips) */}
          {financial?.available ? (
            <View style={isUltraWide && paymentData.length > 0 ? styles.twoColGrid : styles.chartStack}>
              {paymentData.length > 0 ? (
                <View style={isUltraWide ? styles.colHalf : undefined}>
                  <DashboardDonutChart
                    title={t('dashboard.home.paymentMethods')}
                    hint={t('dashboard.home.paymentMethodsHint')}
                    data={paymentData}
                  />
                </View>
              ) : null}
              <View style={isUltraWide && paymentData.length > 0 ? styles.colHalf : undefined}>
                <DashboardDataTable
                  title={t('dashboard.home.paymentMethods')}
                  hint={t('dashboard.home.paymentMethodsHint')}
                  icon="payments"
                  iconTone="info"
                  badge={`${paymentMethods.length}`}
                  columns={[
                    { key: 'method', label: t('dashboard.home.paymentMethod'), flex: 1.25 },
                    { key: 'collected', label: t('dashboard.home.paidSales'), align: 'end', width: 124 },
                    { key: 'refunds', label: t('dashboard.home.refunds'), align: 'end', width: 112 },
                    { key: 'net', label: t('dashboard.home.netMovement'), align: 'end', width: 128 },
                  ]}
                  rows={paymentMethods.map((row) => {
                    const meta = paymentMethodMeta(row.payment_method);
                    const collectedVal = apiNumber(row.collected);
                    const refundsVal = apiNumber(row.refunds);
                    const netVal = apiNumber(row.net_collections ?? row.collected);
                    return {
                      method: (
                        <View style={styles.entityCellRow}>
                          <View
                            style={[
                              styles.entityCellIcon,
                              { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
                            ]}
                          >
                            <AppIcon name={meta.icon} size={15} color={c.accent} weight="duotone" />
                          </View>
                          <AppText style={[styles.entityCellTitle, { color: c.text }]} numberOfLines={1}>
                            {paymentLabel(row.payment_method, t)}
                          </AppText>
                        </View>
                      ),
                      collected: (
                        <FinancialValue amount={collectedVal} currency="ج.م" level="inline" align="end" />
                      ),
                      refunds: (
                        <FinancialValue
                          amount={refundsVal}
                          currency="ج.م"
                          level="inline"
                          tone={refundsVal > 0 ? 'negative' : 'muted'}
                          align="end"
                        />
                      ),
                      net: (
                        <FinancialValue
                          amount={netVal}
                          currency="ج.م"
                          level="inline"
                          showSign={netVal !== 0}
                          align="end"
                        />
                      ),
                    };
                  })}
                  emptyMessage={t('dashboard.home.noPeriodData', { defaultValue: 'لا توجد تحصيلات مسجلة في هذه الفترة' })}
                />
              </View>
            </View>
          ) : null}

          {/* Hourly Sales (full width below 1480px so all 24 hours render without horizontal clipping) & Top Products */}
          {hourly.length > 0 || topProducts.length > 0 ? (
            <View style={isUltraWide && hourly.length > 0 && topProducts.length > 0 ? styles.twoColGrid : styles.chartStack}>
              {hourly.length > 0 ? (
                <View style={isUltraWide && topProducts.length > 0 ? styles.colHalf : undefined}>
                  <DashboardHourlySalesChart
                    title={t('dashboard.home.hourlySales')}
                    hint={t('dashboard.home.hourlySalesHint')}
                    data={hourly.map((row) => ({
                      hour: row.hour,
                      label: row.label?.trim() || formatHourLabel(row.hour, i18n.language),
                      value: apiNumber(row.revenue ?? row.net_revenue),
                      orders: row.orders,
                    }))}
                  />
                </View>
              ) : null}
              {topProducts.length > 0 ? (
                <View style={isUltraWide && hourly.length > 0 ? styles.colHalf : undefined}>
                  <DashboardDataTable
                    title={t('dashboard.home.topProducts')}
                    hint={t('dashboard.home.productsHint')}
                    icon="star"
                    iconTone="warning"
                    badge={`${topProducts.length}`}
                    columns={[
                      { key: 'product', label: t('dashboard.home.product', { defaultValue: 'المنتج' }), flex: 1.45 },
                      { key: 'qty', label: t('dashboard.home.unitsSold', { defaultValue: 'الكمية' }), align: 'center', width: 92 },
                      { key: 'revenue', label: t('dashboard.home.netSales', { defaultValue: 'الإيراد' }), align: 'end', width: 126 },
                    ]}
                    rows={topProducts.map((row, idx) => ({
                      product: (
                        <View style={styles.entityCellRow}>
                          <View
                            style={[
                              styles.rankBadge,
                              {
                                backgroundColor: idx === 0 ? c.softPrimary : c.surfaceMuted,
                                borderColor: idx === 0 ? c.softPrimaryBorder : c.borderSubtle,
                              },
                            ]}
                          >
                            <AppText
                              numeric
                              translate={false}
                              style={[styles.rankBadgeText, { color: idx === 0 ? c.accent : c.textMuted }]}
                            >
                              {idx + 1}
                            </AppText>
                          </View>
                          <AppText style={[styles.entityCellTitle, { color: c.text }]} numberOfLines={2}>
                            {row.product_name || '—'}
                          </AppText>
                        </View>
                      ),
                      qty: (
                        <View style={[styles.countPill, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                          <AppText numeric translate={false} style={[styles.countPillText, { color: c.text }]}>
                            {numberText(apiNumber(row.quantity))}
                          </AppText>
                        </View>
                      ),
                      revenue: (
                        <FinancialValue amount={apiNumber(row.revenue)} currency="ج.م" level="inline" align="end" />
                      ),
                    }))}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Top Categories & Financial Accounts (2-column only on ultra-wide so 4-col table never clips) */}
          <View style={isUltraWide && topCategories.length > 0 ? styles.twoColGrid : styles.chartStack}>
            {topCategories.length > 0 ? (
              <View style={isUltraWide ? styles.colHalf : undefined}>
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
            <View style={isUltraWide && topCategories.length > 0 ? styles.colHalf : undefined}>
              <DashboardDataTable
                title={t('dashboard.home.accounts')}
                hint={t('dashboard.home.accountsHint')}
                icon="account-balance-wallet"
                iconTone="info"
                badge={financial?.available ? `${balances.length}` : undefined}
                columns={[
                  { key: 'account', label: t('dashboard.home.account'), flex: 1.5 },
                  { key: 'method', label: t('dashboard.home.paymentMethod'), align: 'center', width: 136 },
                  { key: 'balance', label: t('dashboard.home.balance'), align: 'end', width: 132 },
                  { key: 'net', label: t('dashboard.home.netMovement'), align: 'end', width: 132 },
                ]}
                rows={
                  financial?.available
                    ? balances.map((acc) => {
                        const meta = paymentMethodMeta(acc.payment_method);
                        const subtitle = acc.masked_identifier || acc.provider_name || null;
                        const balanceVal = apiNumber(acc.current_balance);
                        const netVal = apiNumber(acc.period_net);
                        return {
                          account: (
                            <View style={styles.entityCellRow}>
                              <View
                                style={[
                                  styles.entityCellIcon,
                                  { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                                ]}
                              >
                                <AppIcon name={meta.icon} size={16} color={c.accent} weight="duotone" />
                              </View>
                              <View style={styles.entityCellCopy}>
                                <AppText style={[styles.entityCellTitle, { color: c.text }]} numberOfLines={1}>
                                  {acc.account || '—'}
                                </AppText>
                                {subtitle ? (
                                  <AppText style={[styles.entityCellSubtitle, { color: c.textMuted }]} numberOfLines={1}>
                                    {subtitle}
                                  </AppText>
                                ) : null}
                              </View>
                            </View>
                          ),
                          method: acc.payment_method ? (
                            <AppBadge label={paymentLabel(acc.payment_method, t)} tone={meta.badgeTone} />
                          ) : (
                            '—'
                          ),
                          balance: (
                            <FinancialValue amount={balanceVal} currency="ج.م" level="inline" align="end" />
                          ),
                          net: (
                            <FinancialValue
                              amount={netVal}
                              currency="ج.م"
                              level="inline"
                              showSign={netVal !== 0}
                              tone={netVal === 0 ? 'muted' : 'default'}
                              align="end"
                            />
                          ),
                        };
                      })
                    : []
                }
                emptyMessage={
                  financial?.available === false
                    ? t('dashboard.home.financialRestricted')
                    : t('dashboard.home.noPeriodData', { defaultValue: 'لا توجد أرصدة حسابات متاحة' })
                }
                onRowPress={
                  financial?.available && navigation
                    ? () => navigation.navigate('MoreTab', { screen: 'FinancialAccounts' })
                    : undefined
                }
              />
            </View>
          </View>

          {/* Branch Performance (Global & Branch Views) */}
          <View style={isUltraWide && branchPerformance.length > 1 ? styles.twoColGrid : styles.chartStack}>
            {branchPerformance.length > 1 ? (
              <View style={isUltraWide ? styles.colHalf : undefined}>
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
            ) : null}
            <View style={isUltraWide && branchPerformance.length > 1 ? styles.colHalf : undefined}>
              <DashboardDataTable
                title={t('dashboard.home.branchPerformance')}
                hint={t('dashboard.home.branchPerformanceHint')}
                icon="store"
                iconTone="accent"
                badge={`${branchPerformance.length}`}
                columns={[
                  { key: 'branch', label: t('dashboard.home.branch'), flex: 1.4 },
                  { key: 'net', label: t('dashboard.home.netSales'), align: 'end', width: 132 },
                  { key: 'refunds', label: t('dashboard.home.refunds'), align: 'end', width: 112 },
                  { key: 'orders', label: t('dashboard.home.orders'), align: 'center', width: 94 },
                  { key: 'avg', label: t('dashboard.home.averageOrder'), align: 'end', width: 124 },
                  { key: 'share', label: t('dashboard.home.contribution'), align: 'end', width: 124 },
                ]}
                rows={branchPerformance.map((row) => {
                  const pct = Math.max(0, Math.min(100, Number(apiNumber(row.contribution_pct).toFixed(1))));
                  const refundsVal = apiNumber(row.total_refunds);
                  return {
                    branch: (
                      <View style={styles.entityCellRow}>
                        <View
                          style={[
                            styles.entityCellIcon,
                            { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
                          ]}
                        >
                          <AppIcon name="store" size={15} color={c.accent} weight="duotone" />
                        </View>
                        <AppText style={[styles.entityCellTitle, { color: c.text }]} numberOfLines={1}>
                          {row.branch_name || '—'}
                        </AppText>
                      </View>
                    ),
                    net: (
                      <FinancialValue amount={apiNumber(row.net_revenue)} currency="ج.م" level="inline" align="end" />
                    ),
                    refunds: (
                      <FinancialValue
                        amount={refundsVal}
                        currency="ج.م"
                        level="inline"
                        tone={refundsVal > 0 ? 'negative' : 'muted'}
                        align="end"
                      />
                    ),
                    orders: (
                      <View style={[styles.countPill, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                        <AppText numeric translate={false} style={[styles.countPillText, { color: c.text }]}>
                          {numberText(apiNumber(row.orders_count))}
                        </AppText>
                      </View>
                    ),
                    avg: (
                      <FinancialValue amount={apiNumber(row.avg_order_value)} currency="ج.م" level="inline" align="end" />
                    ),
                    share: (
                      <View style={styles.shareCell}>
                        <View style={[styles.shareTrack, { backgroundColor: c.surfaceMuted }]}>
                          <View
                            style={[
                              styles.shareFill,
                              { width: `${pct}%`, backgroundColor: c.chartPrimary },
                            ]}
                          />
                        </View>
                        <AppText numeric translate={false} style={[styles.sharePctText, { color: c.text }]}>
                          {`${numberText(pct)}%`}
                        </AppText>
                      </View>
                    ),
                  };
                })}
                emptyMessage={t('dashboard.home.noPeriodData', { defaultValue: 'لا توجد بيانات أداء فروع في هذه الفترة' })}
              />
            </View>
          </View>

          {/* Open Shifts */}
          <DashboardDataTable
            title={t('dashboard.home.shifts')}
            hint={t('dashboard.home.shiftsHint')}
            icon="point-of-sale"
            iconTone={openShifts.length > 0 ? 'success' : 'neutral'}
            badge={`${openShifts.length}`}
            badgeTone={openShifts.length > 0 ? 'success' : 'neutral'}
            columns={[
              { key: 'branch', label: t('dashboard.home.branch'), flex: 1.2 },
              { key: 'cashier', label: t('dashboard.home.cashier'), flex: 1.1 },
              { key: 'opened', label: t('dashboard.home.openedAt'), width: 152 },
              { key: 'status', label: t('dashboard.home.status'), align: 'center', width: 112 },
            ]}
            rows={openShifts.map((shift) => ({
              branch: (
                <View style={styles.entityCellRow}>
                  <View
                    style={[
                      styles.entityCellIcon,
                      { backgroundColor: c.softSuccess, borderColor: c.softSuccessBorder },
                    ]}
                  >
                    <AppIcon name="point-of-sale" size={15} color={c.success} weight="duotone" />
                  </View>
                  <View style={styles.entityCellCopy}>
                    <AppText style={[styles.entityCellTitle, { color: c.text }]} numberOfLines={1}>
                      {shift.branch_name || '—'}
                    </AppText>
                    {shift.shift_no != null ? (
                      <AppText translate={false} style={[styles.entityCellSubtitle, { color: c.textMuted }]}>
                        {`#${shift.shift_no}`}
                      </AppText>
                    ) : null}
                  </View>
                </View>
              ),
              cashier: shift.cashier_name || '—',
              opened: shift.opened_at ? dateText(shift.opened_at) : '—',
              status: <AppBadge label={t('dashboard.status.openShift')} tone="success" />,
            }))}
            emptyMessage={t('dashboard.home.noOpenShifts', { defaultValue: 'لا توجد ورديات مفتوحة حالياً' })}
            onRowPress={
              navigation ? () => navigation.navigate('MoreTab', { screen: 'ShiftManagement' }) : undefined
            }
          />

          {/* Recent Activity & Inventory Alerts (2-column only on ultra-wide so 4-col alerts table never clips) */}
          <View style={isUltraWide && inventoryEnabled ? styles.twoColGrid : styles.chartStack}>
            <View style={isUltraWide && inventoryEnabled ? styles.colHalf : undefined}>
              <DashboardListCard
                title={t('dashboard.home.recentActivity')}
                hint={t('dashboard.home.recentActivityHint')}
                sectionIcon="receipt"
                badge={`${recentSales.length}`}
                headerAction={
                  navigation ? (
                    <AppButton
                      title={langPrefix === 'fr' ? 'Toutes les ventes' : langPrefix === 'en' ? 'All Sales' : 'كل المبيعات'}
                      variant="secondary"
                      size="sm"
                      leftIcon="receipt-long"
                      onPress={() => navigation.navigate('SalesTab')}
                    />
                  ) : undefined
                }
                summaryFooter={
                  recentSales.length > 0
                    ? (() => {
                        const listedTotal = recentSales.reduce((acc, s) => acc + apiNumber(s.total), 0);
                        const listedAvg = listedTotal / recentSales.length;
                        return [
                          {
                            label:
                              langPrefix === 'fr'
                                ? `Total (${numberText(recentSales.length)})`
                                : langPrefix === 'en'
                                  ? `Total (${numberText(recentSales.length)} shown)`
                                  : `الإجمالي (${numberText(recentSales.length)} فواتير)`,
                            value: money(listedTotal),
                          },
                          {
                            label:
                              langPrefix === 'fr'
                                ? 'Moyenne facture'
                                : langPrefix === 'en'
                                  ? 'Average bill'
                                  : 'متوسط الفاتورة',
                            value: money(listedAvg),
                          },
                        ];
                      })()
                    : undefined
                }
                items={recentSales.map((sale) => {
                  const pm = paymentMethodMeta(sale.payment_type);
                  const currencyLabel = langPrefix === 'ar' ? 'ج.م' : 'EGP';
                  const customerLabel =
                    sale.customer_name?.trim() ||
                    t('sales.walkInCustomer', { defaultValue: langPrefix === 'fr' ? 'Client comptoir' : langPrefix === 'en' ? 'Walk-in customer' : 'عميل نقدي' });
                  return {
                    id: String(sale.id),
                    title: sale.invoice_number ? `\u2066${sale.invoice_number}\u2069` : `#${sale.id}`,
                    inlineBadge: sale.payment_type ? paymentLabel(sale.payment_type, t) : undefined,
                    inlineBadgeTone: pm.badgeTone,
                    subtitle: [customerLabel, sale.branch_name].filter(Boolean).join(' · ') || '—',
                    detail: sale.sale_date ? dateText(sale.sale_date) : undefined,
                    amount: apiNumber(sale.total),
                    currency: currencyLabel,
                    icon: pm.icon,
                    iconTone:
                      pm.badgeTone === 'success'
                        ? 'success'
                        : pm.badgeTone === 'neutral'
                          ? 'neutral'
                          : 'info',
                    onPress: navigation
                      ? () => navigation.navigate('SalesTab', { screen: 'SaleDetail', params: { id: Number(sale.id) } })
                      : undefined,
                  };
                })}
                emptyMessage={t('dashboard.home.noPeriodData', { defaultValue: 'لا توجد مبيعات حديثة في هذه الفترة' })}
              />
            </View>

            {inventoryEnabled ? (
              <View style={isUltraWide ? styles.colHalf : undefined}>
                <DashboardDataTable
                  title={t('dashboard.home.inventoryAlerts')}
                  hint={t('dashboard.home.inventoryHint')}
                  badge={`${lowStock.length}`}
                  badgeTone={lowStock.length > 0 ? 'warning' : 'success'}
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
                      status: <StockStatusBadge quantity={qty} outOfStock={Boolean(product.out_of_stock)} />,
                    };
                  })}
                  emptyMessage={t('dashboard.home.stockHealthy', { defaultValue: 'المخزون سليم — لا توجد أصناف تحت حد التنبيه' })}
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

          {/* Quick Actions Bar */}
          {navigation ? (
            <MadarSection title={t('dashboard.home.quickActions')}>
              <MadarSurface style={styles.quickStrip}>
                <View style={styles.quickRow}>
                  {!globalView && hasFeature('pos') && can('process_sales') ? (
                    <AppButton
                      title={t('dashboard.home.openPos')}
                      size="sm"
                      icon={<AppIcon name="point-of-sale" size={16} color={c.primaryForeground} weight="fill" />}
                      onPress={() => navigation.navigate('POSTab')}
                    />
                  ) : null}
                  {reportsEnabled ? (
                    <AppButton
                      title={t('dashboard.home.viewPayments')}
                      variant="secondary"
                      size="sm"
                      onPress={() =>
                        navigation.navigate('MoreTab', {
                          screen: 'FinancialAccountsReport',
                          params: {
                            initialTab: 'sales_methods',
                            initialFilters: {
                              branch_id: globalView ? '' : (activeBranch?.id ?? ''),
                              from_date: allTime ? '' : dateRange.from,
                              to_date: allTime ? '' : dateRange.to,
                            },
                          },
                        })
                      }
                    />
                  ) : null}
                  {inventoryEnabled ? (
                    <AppButton
                      title={t('dashboard.home.viewInventory')}
                      variant="secondary"
                      size="sm"
                      onPress={() => navigation.navigate('MoreTab', { screen: 'Inventory' })}
                    />
                  ) : null}
                  {reportsEnabled ? (
                    <>
                      <AppButton
                        title={t('dashboard.home.viewExpenses')}
                        variant="secondary"
                        size="sm"
                        onPress={() =>
                          navigation.navigate('MoreTab', {
                            screen: 'ReportViewer',
                            params: {
                              reportId: 'expenses',
                              initialFilters: {
                                branch_id: globalView ? '' : (activeBranch?.id ?? ''),
                                from_date: allTime ? '' : dateRange.from,
                                to_date: allTime ? '' : dateRange.to,
                              },
                            },
                          })
                        }
                      />
                      <AppButton
                        title={t('dashboard.home.viewDelivery')}
                        variant="secondary"
                        size="sm"
                        onPress={() =>
                          navigation.navigate('MoreTab', {
                            screen: 'ReportViewer',
                            params: {
                              reportId: 'delivery',
                              initialFilters: {
                                branch_id: globalView ? '' : (activeBranch?.id ?? ''),
                                from_date: allTime ? '' : dateRange.from,
                                to_date: allTime ? '' : dateRange.to,
                              },
                            },
                          })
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
    padding: spacing.sm + 2,
  },
  filterBarRow: {
    gap: spacing.sm + 2,
  },
  filterBarRowTablet: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'nowrap',
  },
  presetCluster: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
    minWidth: 0,
  },
  periodLeadBadge: {
    ...flexRow,
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexShrink: 0,
  },
  periodLeadText: {
    fontSize: typography.caption,
    fontFamily: fonts.bold,
  },
  presetScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  presetRow: {
    ...flexRow,
    flexWrap: 'nowrap',
    gap: spacing.xs + 2,
    alignItems: 'center',
  },
  rangePickerSlot: {
    width: '100%',
  },
  rangePickerSlotTablet: {
    width: 'auto',
    minWidth: 248,
    maxWidth: 296,
    flexShrink: 0,
  },
  revenueHero: {
    borderRadius: radius.feature,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: SIDEBAR_BORDER,
    overflow: 'hidden',
    position: 'relative',
  },
  revenueHeroCompact: {
    padding: spacing.lg,
  },
  heroAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  revenueHeroTop: {
    gap: spacing.lg,
  },
  revenueHeroTopTablet: {
    gap: spacing.lg,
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
  heroDeltaCaption: {
    fontSize: 11,
    fontFamily: fonts.regular,
  },
  opsNowStrip: {
    gap: spacing.xs + 2,
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  opsNowStripTablet: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  opsNowTitle: {
    ...textStart,
    fontSize: 11.5,
    fontFamily: fonts.bold,
    letterSpacing: 0.3,
  },
  opsNowItems: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
    alignItems: 'center',
    flexShrink: 1,
  },
  opsNowPill: {
    ...flexRow,
    alignItems: 'center',
    gap: 4,
  },
  opsNowLabel: {
    fontSize: 11.5,
    fontFamily: fonts.regular,
  },
  opsNowValue: {
    fontSize: 12.5,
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
    width: '100%',
  },
  heroStatsStripTablet: {
    width: '100%',
  },
  heroStatBox: {
    minWidth: 132,
    flexBasis: '22%',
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
  entityCellRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 0,
  },
  entityCellIcon: {
    width: 30,
    height: 30,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  entityCellCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  entityCellTitle: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.bold,
    lineHeight: 18,
  },
  entityCellSubtitle: {
    ...textStart,
    fontSize: 11,
    fontFamily: fonts.regular,
    lineHeight: 14,
  },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rankBadgeText: {
    fontSize: 11,
    fontFamily: fonts.bold,
  },
  countPill: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 2,
    minWidth: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countPillText: {
    fontSize: 12,
    fontFamily: fonts.bold,
  },
  shareCell: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs + 2,
  },
  shareTrack: {
    width: 44,
    height: 6,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  shareFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  sharePctText: {
    ...textLtr,
    fontSize: 12,
    fontFamily: fonts.bold,
    minWidth: 38,
  },
});

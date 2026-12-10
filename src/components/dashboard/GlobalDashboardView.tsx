import React, { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppBadge } from '@/components/ui';
import { AppErrorState } from '@/components/feedback';
import { AttentionBand, MadarSection, MetricBlock } from '@/components/madar';
import { DashboardHero } from './DashboardHero';
import { DashboardScopePill } from './DashboardScopePill';
import { RevenueTrendChart } from './RevenueTrendChart';
import { TopProductsChart } from './TopProductsChart';
import { BranchPerformanceChart } from './BranchPerformanceChart';
import { DashboardDataTable, StockStatusBadge } from './DashboardDataTable';
import { DashboardSkeleton } from './DashboardSkeleton';
import { createDashboardStyles } from './dashboardStyles';
import { useColors } from '@/hooks/useColors';
import { useLocaleStore } from '@/store/localeStore';
import { money, numberText } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '@/types/navigation';
import type { DashboardHomeData } from '@/api/dashboard';
import { DashboardHomeParityPanel } from './DashboardHomeParityPanel';

export type GlobalAnalyticsPayload = Record<string, unknown> & {
  error?: string;
  overview?: Record<string, unknown>;
  branch_performance?: Record<string, unknown>[];
  revenue_trend?: { days?: string[]; revenue?: number[] };
  top_products?: Record<string, unknown>[];
  low_stock_products?: Record<string, unknown>[];
};

type Shell = {
  lastUpdatedLabel: string;
  isLoading: boolean;
  onRefresh: () => void;
};

type Props = {
  data: GlobalAnalyticsPayload | null;
  homeData: DashboardHomeData | null;
  dateRange: { from: string; to: string };
  allTime: boolean;
  onChangeFrom: (value: string) => void;
  onChangeTo: (value: string) => void;
  onApplyPreset?: (range: { from: string; to: string }) => void;
  onToggleAllTime: () => void;
  loading: boolean;
  error: string | null;
  shell: Shell;
  navigation: BottomTabNavigationProp<MainTabParamList>;
  onRetry: () => void;
};

export function GlobalDashboardView({ data, homeData, dateRange, allTime, onChangeFrom, onChangeTo, onApplyPreset, onToggleAllTime, loading, error, shell, navigation, onRetry }: Props) {
  const c = useColors();
  const language = useLocaleStore((s) => s.language);
  const copy =
    language === 'en'
      ? {
          title: 'Global Control Dashboard',
          subtitle: 'Global view — track revenue, performance, and alerts across all branches.',
          loadingSub: 'Loading system metrics…',
          revenue: 'Revenue',
          todayRev: "Today's Revenue",
          opsToday: 'ops today',
          monthRev: 'Monthly Revenue',
          total: 'Total',
          todaySales: "Today's Sales",
        }
      : language === 'fr'
        ? {
            title: 'Tableau de bord global',
            subtitle: 'Vue globale — revenus, performances et alertes sur toutes les succursales.',
            loadingSub: 'Chargement des indicateurs système…',
            revenue: 'Revenus',
            todayRev: 'Revenus du jour',
            opsToday: 'ventes aujourd’hui',
            monthRev: 'Revenus du mois',
            total: 'Total',
            todaySales: 'Ventes du jour',
          }
        : {
            title: 'لوحة التحكم الشاملة',
            subtitle: 'الوضع العام — متابعة الإيرادات والأداء والتنبيهات عبر جميع الفروع.',
            loadingSub: 'جاري تحميل مؤشرات النظام…',
            revenue: 'الإيرادات',
            todayRev: 'إيرادات اليوم',
            opsToday: 'عملية اليوم',
            monthRev: 'إيرادات الشهر',
            total: 'إجمالي',
            todaySales: 'مبيعات اليوم',
          };
  const { width } = useWindowDimensions();
  const isTablet = width >= 900;
  const ds = useMemo(() => createDashboardStyles(c), [c]);

  if (loading && !data) {
    return (
      <View style={ds.page}>
        <DashboardHero
          title={copy.title}
          subtitle={copy.loadingSub}
          lastUpdatedLabel={shell.lastUpdatedLabel}
          isLoading
          onRefresh={shell.onRefresh}
        />
        <DashboardHomeParityPanel data={homeData} dateRange={dateRange} allTime={allTime} onChangeFrom={onChangeFrom} onChangeTo={onChangeTo} onApplyPreset={onApplyPreset} onToggleAllTime={onToggleAllTime} globalView navigation={navigation} />
        <DashboardSkeleton variant="global" />
      </View>
    );
  }

  if (error && !data) {
    return <AppErrorState message={error} onRetry={onRetry} />;
  }

  const d = data ?? {};
  if (d.error) {
    return <AppErrorState message={String(d.error)} onRetry={onRetry} />;
  }

  const overview = d.overview ?? {};
  const trend = d.revenue_trend ?? {};
  const branchPerf = d.branch_performance ?? [];
  const topProducts = d.top_products ?? [];
  const lowStock = d.low_stock_products ?? [];
  const todayRevenue = Number(overview.today_revenue ?? 0);
  const monthRevenue = Number(overview.month_revenue ?? 0);
  const monthExpenses = Number(overview.month_expenses ?? 0);

  const scopeBadges = (
    <>
      <DashboardScopePill variant="hero" label="النطاق العام" dotColor={c.info} />
      <DashboardScopePill
        variant="hero"
        label={`${numberText(overview.branches_count ?? 0)} فرع نشط`}
        dotColor={c.accent}
      />
    </>
  );

  const attentionItems = [
    lowStock.length > 0
      ? {
          id: 'low-stock',
          title: `${numberText(lowStock.length)} تنبيه مخزون عبر الفروع`,
          detail: 'راجع المنتجات المنخفضة قبل تأثيرها على المبيعات.',
          tone: 'warning' as const,
          onPress: () => navigation.navigate('ProductsTab'),
        }
      : null,
    monthExpenses > 0 && monthRevenue > 0 && monthExpenses / monthRevenue >= 0.35
      ? {
          id: 'expense-pressure',
          title: 'ضغط مصروفات مرتفع هذا الشهر',
          detail: `${money(monthExpenses)} مصروف مقابل ${money(monthRevenue)} إيراد`,
          tone: 'danger' as const,
          onPress: () => navigation.navigate('MoreTab', { screen: 'Expenses' }),
        }
      : null,
  ].filter(Boolean) as {
    id: string;
    title: string;
    detail?: string;
    tone?: 'warning' | 'danger' | 'info';
    onPress?: () => void;
  }[];

  return (
    <View style={ds.page}>
      <DashboardHero
        title={copy.title}
        subtitle={copy.subtitle}
        scopeBadges={scopeBadges}
        lastUpdatedLabel={shell.lastUpdatedLabel}
        isLoading={shell.isLoading}
        onRefresh={shell.onRefresh}
      />

      <DashboardHomeParityPanel
        data={homeData}
        dateRange={dateRange}
        allTime={allTime}
        onChangeFrom={onChangeFrom}
        onChangeTo={onChangeTo}
        onApplyPreset={onApplyPreset}
        onToggleAllTime={onToggleAllTime}
        globalView
        navigation={navigation}
      />

      <MadarSection title={copy.revenue}>
        <View style={isTablet ? styles.heroSplit : styles.heroStack}>
          <MetricBlock
            label={copy.todayRev}
            value={money(todayRevenue)}
            hint={`${numberText(overview.today_sales ?? 0)} ${copy.opsToday}`}
            level="A"
            tone="positive"
            style={styles.heroMetric}
          />
          <MetricBlock
            label={copy.monthRev}
            value={money(monthRevenue)}
            hint={`${copy.total} ${money(overview.total_revenue ?? 0)}`}
            level="B"
            style={styles.heroMetric}
          />
        </View>
        <View style={styles.secondaryRow}>
          <MetricBlock
            label={copy.todaySales}
            value={numberText(overview.today_sales ?? 0)}
            level="C"
            style={styles.secondaryMetric}
          />
          <MetricBlock
            label="مصروفات الشهر"
            value={money(monthExpenses)}
            level="C"
            tone={monthExpenses > 0 ? 'warning' : 'neutral'}
            style={styles.secondaryMetric}
          />
          <MetricBlock
            label="الفروع"
            value={numberText(overview.branches_count ?? 0)}
            level="C"
            style={styles.secondaryMetric}
          />
        </View>
      </MadarSection>

      <AttentionBand items={attentionItems} />

      <MadarSection title="قاعدة تشغيلية">
        <View style={styles.secondaryRow}>
          <MetricBlock label="العملاء" value={numberText(overview.total_customers ?? 0)} level="D" style={styles.secondaryMetric} />
          <MetricBlock label="المنتجات" value={numberText(overview.total_products ?? 0)} level="D" style={styles.secondaryMetric} />
          <MetricBlock label="المشتريات" value={numberText(overview.total_purchases ?? 0)} level="D" style={styles.secondaryMetric} />
        </View>
      </MadarSection>

      <View style={isTablet ? ds.widgetGridTablet : ds.widgetStack}>
        <View style={isTablet ? ds.widgetMain : undefined}>
          {homeData?.sales?.daily === undefined ? (
            <RevenueTrendChart
              days={trend.days ?? []}
              revenue={(trend.revenue ?? []).map((n) => Number(n ?? 0))}
              title="اتجاه الإيرادات"
              hint="آخر 30 يومًا على مستوى النظام."
              badge="30 يوم"
              variant="line"
            />
          ) : null}
        </View>
        <View style={isTablet ? ds.widgetSide : undefined}>
          {homeData?.sales?.top_products === undefined ? (
            <TopProductsChart products={topProducts as { product_name?: string; name?: string; total_sold?: number }[]} />
          ) : null}
        </View>
      </View>

      {homeData?.operational?.branch_performance === undefined && branchPerf.length > 0 ? (
        <>
          <BranchPerformanceChart branches={branchPerf} />
          <DashboardDataTable
            title="مقارنة الفروع"
            hint="مبيعات وإيرادات وورديات نشطة"
            badge={`${branchPerf.length} فرع`}
            columns={[
              { key: 'name', label: 'الفرع', flex: 1.2 },
              { key: 'today_sales', label: 'مبيعات اليوم', align: 'center', width: 96 },
              { key: 'today_revenue', label: 'إيراد اليوم', align: 'center', width: 104 },
              { key: 'month_revenue', label: 'إيراد الشهر', align: 'center', width: 104 },
              { key: 'active_shifts', label: 'ورديات', align: 'center', width: 72 },
            ]}
            rows={branchPerf.map((b) => ({
              name: String(b.name ?? '—'),
              today_sales: numberText(b.today_sales ?? 0),
              today_revenue: money(b.today_revenue ?? 0),
              month_revenue: money(b.month_revenue ?? 0),
              active_shifts: (
                <AppBadge
                  label={numberText(b.active_shifts ?? 0)}
                  tone={Number(b.active_shifts ?? 0) > 0 ? 'success' : 'neutral'}
                />
              ),
            }))}
            footerHint={branchPerf.length === 1 ? 'فرع واحد فقط — أضف فروعًا لمقارنة أوضح.' : undefined}
          />
        </>
      ) : null}

      {lowStock.length > 0 ? (
        <DashboardDataTable
          title="تنبيهات المخزون"
          hint="منتجات منخفضة أو نافدة عبر الفروع"
          badge={`${lowStock.length}`}
          badgeTone="warning"
          columns={[
            { key: 'name', label: 'المنتج', flex: 1.2 },
            { key: 'qty', label: 'الكمية', align: 'center', width: 80 },
            { key: 'threshold', label: 'حد التنبيه', align: 'center', width: 96 },
            { key: 'status', label: 'الحالة', align: 'center', width: 88 },
          ]}
          rows={lowStock.map((p) => {
            const qty = Number(p.stock_quantity ?? 0);
            return {
              name: String(p.name ?? '—'),
              qty: numberText(qty),
              threshold: numberText(p.min_stock_alert ?? 0),
              status: <StockStatusBadge quantity={qty} />,
            };
          })}
          onRowPress={(_row, idx) => {
            const item = lowStock[idx];
            if (item?.id) {
              navigation.navigate('ProductsTab', {
                screen: 'ProductDetail',
                params: { id: Number(item.id), name: String(item.name ?? '') },
              });
            }
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heroSplit: {
    ...flexRow,
    gap: spacing.md,
  },
  heroStack: {
    gap: spacing.md,
  },
  heroMetric: {
    flex: 1,
  },
  secondaryRow: {
    ...flexRow,
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  secondaryMetric: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 96,
  },
});

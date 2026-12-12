import React, { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppErrorState } from '@/components/feedback';
import { AttentionBand, MadarSection, MetricBlock } from '@/components/madar';
import { DashboardHero } from './DashboardHero';
import { DashboardScopePill } from './DashboardScopePill';
import { RevenueTrendChart } from './RevenueTrendChart';
import { TopProductsChart } from './TopProductsChart';
import { DashboardSkeleton } from './DashboardSkeleton';
import { createDashboardStyles } from './dashboardStyles';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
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

export function GlobalDashboardView({
  data,
  homeData,
  dateRange,
  allTime,
  onChangeFrom,
  onChangeTo,
  onApplyPreset,
  onToggleAllTime,
  loading,
  error,
  shell,
  navigation,
  onRetry,
}: Props) {
  const c = useColors();
  const { hasFeature } = usePermissions();
  const inventoryEnabled = hasFeature('inventory');
  const storeBranches = useBranchStore((s) => s.branches);
  const language = useLocaleStore((s) => s.language);
  const copy =
    language === 'en'
      ? {
          eyebrow: 'Global View',
          title: 'Executive Control Dashboard',
          subtitle: 'Consolidated revenue, financial movements, branch performance, and alerts across all branches.',
          loadingSub: 'Loading system metrics…',
          globalScope: 'All Branches',
          activeBranches: 'active branches',
          lowStockTitle: 'stock alerts across branches',
          lowStockDetail: 'Review low-stock items before they impact branch sales.',
          expensePressure: 'High monthly expense ratio',
          opsBase: 'Enterprise Footprint',
          branches: 'Branches',
          customers: 'Customers',
          products: 'Products',
          purchases: 'Purchases',
          revenue: 'Revenue',
          todayRev: "Today's Revenue",
          opsToday: 'ops today',
          monthRev: 'Monthly Revenue',
          total: 'Total',
        }
      : language === 'fr'
        ? {
            eyebrow: 'Vue globale',
            title: 'Tableau de bord exécutif',
            subtitle: 'Revenus consolidés, trésorerie, performance par succursale et alertes.',
            loadingSub: 'Chargement des indicateurs système…',
            globalScope: 'Toutes les succursales',
            activeBranches: 'succursales actives',
            lowStockTitle: 'alertes de stock inter-succursales',
            lowStockDetail: 'Vérifiez les articles en stock bas.',
            expensePressure: 'Ratio de dépenses mensuelles élevé',
            opsBase: 'Empreinte opérationnelle',
            branches: 'Succursales',
            customers: 'Clients',
            products: 'Produits',
            purchases: 'Achats',
            revenue: 'Revenus',
            todayRev: 'Revenus du jour',
            opsToday: 'ventes aujourd’hui',
            monthRev: 'Revenus du mois',
            total: 'Total',
          }
        : {
            eyebrow: 'العرض العام',
            title: 'لوحة التحكم التنفيذية',
            subtitle: 'متابعة الإيرادات الموحدة وحركة الحسابات وأداء الفروع والتنبيهات عبر كامل الشبكة.',
            loadingSub: 'جاري تحميل مؤشرات النظام…',
            globalScope: 'جميع الفروع',
            activeBranches: 'فرع نشط',
            lowStockTitle: 'تنبيه مخزون عبر الفروع',
            lowStockDetail: 'راجع المنتجات المنخفضة قبل تأثيرها على المبيعات.',
            expensePressure: 'ضغط مصروفات مرتفع هذا الشهر',
            opsBase: 'القاعدة التشغيلية للشبكة',
            branches: 'الفروع النشطة',
            customers: 'العملاء',
            products: 'المنتجات',
            purchases: 'المشتريات',
            revenue: 'الإيرادات',
            todayRev: 'إيرادات اليوم',
            opsToday: 'عملية اليوم',
            monthRev: 'إيرادات الشهر',
            total: 'إجمالي',
          };

  const { width } = useWindowDimensions();
  const isTablet = width >= 900;
  const ds = useMemo(() => createDashboardStyles(c), [c]);

  if (loading && !data && !homeData) {
    return (
      <View style={ds.page}>
        <DashboardHero
          eyebrow={copy.eyebrow}
          title={copy.title}
          subtitle={copy.loadingSub}
          lastUpdatedLabel={shell.lastUpdatedLabel}
          isLoading
          onRefresh={shell.onRefresh}
        />
        <DashboardSkeleton variant="global" />
      </View>
    );
  }

  if (error && !data && !homeData) {
    return <AppErrorState message={error} onRetry={onRetry} />;
  }

  const d = data ?? {};
  if (d.error && !homeData) {
    return <AppErrorState message={String(d.error)} onRetry={onRetry} />;
  }

  const overview = d.overview ?? {};
  const trend = d.revenue_trend ?? {};
  const topProducts = d.top_products ?? [];
  const lowStock = d.low_stock_products ?? [];
  const todayRevenue = Number(overview.today_revenue ?? 0);
  const monthRevenue = Number(overview.month_revenue ?? 0);
  const monthExpenses = Number(overview.month_expenses ?? 0);
  const hasHomeParity = Boolean(homeData?.sales?.kpis);

  const activeBranchesCount = Number(
    homeData?.operational?.branch_count ??
      homeData?.operational?.branch_performance?.length ??
      overview.branches_count ??
      storeBranches.filter((b) => (b as { is_active?: boolean }).is_active !== false).length ??
      0,
  );

  const scopeBadges = (
    <>
      <DashboardScopePill variant="hero" label={copy.globalScope} dotColor={c.onDarkInfo} />
      <DashboardScopePill
        variant="hero"
        label={`${numberText(activeBranchesCount)} ${copy.activeBranches}`}
        dotColor={c.onDarkSuccess}
      />
    </>
  );

  const attentionItems = [
    inventoryEnabled && lowStock.length > 0
      ? {
          id: 'low-stock',
          title: `${numberText(lowStock.length)} ${copy.lowStockTitle}`,
          detail: copy.lowStockDetail,
          tone: 'warning' as const,
          onPress: () => navigation.navigate('ProductsTab'),
        }
      : null,
    monthExpenses > 0 && monthRevenue > 0 && monthExpenses / monthRevenue >= 0.35
      ? {
          id: 'expense-pressure',
          title: copy.expensePressure,
          detail: `${money(monthExpenses)} / ${money(monthRevenue)}`,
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
        eyebrow={copy.eyebrow}
        title={copy.title}
        subtitle={copy.subtitle}
        scopeBadges={scopeBadges}
        lastUpdatedLabel={shell.lastUpdatedLabel}
        isLoading={shell.isLoading}
        onRefresh={shell.onRefresh}
      />

      <AttentionBand items={attentionItems} />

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

      {Object.keys(overview).length > 0 ? (
        <MadarSection title={copy.opsBase}>
          <View style={styles.secondaryRow}>
            <MetricBlock
              label={copy.branches}
              value={numberText(overview.branches_count ?? 0)}
              level="D"
              icon="store"
              style={styles.secondaryMetric}
            />
            <MetricBlock
              label={copy.customers}
              value={numberText(overview.total_customers ?? 0)}
              level="D"
              icon="people-outline"
              style={styles.secondaryMetric}
            />
            <MetricBlock
              label={copy.products}
              value={numberText(overview.total_products ?? 0)}
              level="D"
              icon="inventory-2"
              style={styles.secondaryMetric}
            />
            <MetricBlock
              label={copy.purchases}
              value={numberText(overview.total_purchases ?? 0)}
              level="D"
              icon="shopping-bag"
              style={styles.secondaryMetric}
            />
          </View>
        </MadarSection>
      ) : null}

      {!hasHomeParity ? (
        <>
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
          </MadarSection>

          <RevenueTrendChart
            days={trend.days ?? []}
            revenue={(trend.revenue ?? []).map((n) => Number(n ?? 0))}
            title="اتجاه الإيرادات"
            hint="آخر 30 يومًا على مستوى النظام."
            badge="30 يوم"
            variant="line"
          />

          <TopProductsChart
            products={topProducts as { product_name?: string; name?: string; total_sold?: number }[]}
          />
        </>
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
    gap: spacing.md,
    flexWrap: 'wrap',
  },
  secondaryMetric: {
    flexGrow: 1,
    flexBasis: '22%',
    minWidth: 136,
  },
});

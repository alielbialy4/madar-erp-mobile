import React, { useCallback, useMemo, useState } from 'react';
import { reportsAPI } from '@/api/reports';
import { useTabbedReport } from '@/hooks/useTabbedReport';
import { normalizeRecipesReport } from '@/utils/inventoryReportNormalizers';
import { CostPolicyBadge, TabbedReportScreen } from './tabbed/TabbedReportScreen';
import {
  RECIPES_TABS,
  RECIPES_TABS_NEEDING_DATES,
  RECIPES_TABS_WITH_COMPARISON,
  recipesColumns,
  recipesEmptyMessage,
  recipesKpis,
  type RecipesTab,
} from './tabbed/recipesTabColumns';

type Props = {
  navigation: { goBack: () => void };
  route?: {
    params?: {
      initialTab?: string;
      initialFilters?: Record<string, string | number | boolean | undefined>;
    };
  };
};

const VALID_RECIPES_TABS = new Set<RecipesTab>([
  'consumption',
  'cost',
  'missing',
  'negative',
  'variance',
  'finished_goods',
]);

export function RecipeReportsScreen({ navigation, route }: Props) {
  const initialTabCandidate = (route?.params?.initialTab ?? route?.params?.initialFilters?.tab) as RecipesTab | undefined;
  const [activeTab, setActiveTab] = useState<RecipesTab>(
    initialTabCandidate && VALID_RECIPES_TABS.has(initialTabCandidate) ? initialTabCandidate : 'consumption',
  );

  const fetchReport = useCallback(
    (params: Parameters<typeof reportsAPI.recipesReport>[0]) => reportsAPI.recipesReport(params),
    [],
  );

  const normalize = useCallback(
    (payload: unknown, previous?: ReturnType<typeof normalizeRecipesReport> | null) =>
      normalizeRecipesReport(payload, activeTab, previous),
    [activeTab],
  );

  const {
    filters,
    setFilters,
    page,
    setPage,
    loading,
    tableLoading,
    data,
    error,
    refresh,
    perPage,
    needsDates,
    supportsComparison,
  } = useTabbedReport({
    tab: activeTab,
    tabsNeedingDates: RECIPES_TABS_NEEDING_DATES,
    tabsWithComparison: RECIPES_TABS_WITH_COMPARISON,
    initialFilters: route?.params?.initialFilters,
    fetch: fetchReport,
    normalize,
  });

  const breakdowns = useMemo(() => {
    if (activeTab === 'consumption' || activeTab === 'finished_goods') {
      return [
        {
          title: 'حسب المكوّن',
          dataKey: 'by_ingredient' as const,
          labelKey: 'ingredient_name',
          valueKey: 'consumed_qty',
          valueFormat: 'number' as const,
        },
        {
          title: 'التكلفة اليومية',
          dataKey: 'daily' as const,
          labelKey: 'date',
          valueKey: 'total_cost',
          valueFormat: 'money' as const,
        },
      ];
    }
    if (activeTab === 'cost') {
      return [
        {
          title: 'أعلى المنتجات تكلفة وصفة',
          dataKey: 'by_product' as const,
          labelKey: 'product_name',
          valueKey: 'total',
          valueFormat: 'money' as const,
        },
      ];
    }
    if (activeTab === 'missing') {
      return [
        {
          title: 'حسب المنتج',
          dataKey: 'by_product' as const,
          labelKey: 'product_name',
          valueKey: 'total',
          valueFormat: 'number' as const,
        },
      ];
    }
    if (activeTab === 'negative') {
      return [
        {
          title: 'حسب المكوّن السالب',
          dataKey: 'by_ingredient' as const,
          labelKey: 'ingredient_name',
          valueKey: 'stock_quantity',
          valueFormat: 'number' as const,
        },
      ];
    }
    if (activeTab === 'variance') {
      return [
        {
          title: 'حسب المكوّن',
          dataKey: 'by_ingredient' as const,
          labelKey: 'ingredient_name',
          valueKey: 'consumed_qty',
          valueFormat: 'number' as const,
        },
      ];
    }
    return [];
  }, [activeTab]);

  const varianceNote =
    activeTab === 'variance' && typeof data?.meta?.note === 'string' && data.meta.note.trim()
      ? data.meta.note.trim()
      : null;

  return (
    <TabbedReportScreen
      title="تقارير تكلفة الوصفات"
      subtitle="استهلاك الخامات، التكلفة والهامش، الوصفات الناقصة، والفرق المتوقع مقابل الفعلي"
      tabs={RECIPES_TABS}
      activeTab={activeTab}
      onTabChange={(tab) => setActiveTab(tab as RecipesTab)}
      filters={filters}
      onFiltersChange={setFilters}
      needsDates={needsDates}
      supportsComparison={supportsComparison}
      exportEndpoint="/reports/recipes"
      savedReportType="recipes"
      bannerMessage={varianceNote}
      loading={loading}
      tableLoading={tableLoading}
      error={error}
      data={data}
      onRefresh={refresh}
      kpis={recipesKpis(activeTab)}
      breakdowns={breakdowns}
      columns={recipesColumns(activeTab)}
      emptyMessage={recipesEmptyMessage(activeTab)}
      page={page}
      perPage={perPage}
      onPageChange={setPage}
      onBack={navigation.goBack}
      extraBadges={activeTab === 'cost' ? <CostPolicyBadge policy={data?.meta.cost_policy} /> : null}
    />
  );
}

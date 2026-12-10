import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppSelect } from '@/components/ui';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { AppErrorState, AppLoadingState } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { useReportFilterOptions } from '@/hooks/useReportFilterOptions';
import type { TabbedReportFilters } from '@/hooks/useTabbedReport';
import type { TabbedReportData } from '@/utils/inventoryReportNormalizers';
import { useColors } from '@/hooks/useColors';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { ReportTabBar } from './ReportTabBar';
import { ReportKpiRow, type KpiItem } from './ReportKpiRow';
import { ReportBreakdownSection } from './ReportBreakdownSection';
import { ReportTableSection, type ReportColumnDef } from './ReportTableSection';

type Tab = { id: string; label: string };

type BreakdownConfig = {
  title: string;
  description?: string;
  dataKey: keyof TabbedReportData;
  labelKey: string;
  valueKey: string;
  valueFormat?: 'money' | 'number' | 'text';
};

type Props = {
  title: string;
  subtitle: string;
  tabs: Tab[];
  activeTab: string;
  onTabChange: (tab: string) => void;
  filters: TabbedReportFilters;
  onFiltersChange: (filters: TabbedReportFilters) => void;
  needsDates: boolean;
  supportsComparison?: boolean;
  loading: boolean;
  tableLoading: boolean;
  error: string | null;
  data: TabbedReportData | null;
  onRefresh: () => void;
  kpis: KpiItem[];
  breakdowns?: BreakdownConfig[];
  columns: ReportColumnDef[];
  emptyMessage: string;
  page: number;
  perPage: number;
  onPageChange: (page: number) => void;
  onBack: () => void;
  extraBadges?: React.ReactNode;
};

export function TabbedReportScreen({
  title,
  subtitle,
  tabs,
  activeTab,
  onTabChange,
  filters,
  onFiltersChange,
  needsDates,
  supportsComparison,
  loading,
  tableLoading,
  error,
  data,
  onRefresh,
  kpis,
  breakdowns = [],
  columns,
  emptyMessage,
  page,
  perPage,
  onPageChange,
  onBack,
  extraBadges,
}: Props) {
  const c = useColors();
  const [filterOpen, setFilterOpen] = useState(false);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const loadBranches = useBranchStore((s) => s.loadBranches);
  const isGlobalView = viewMode === 'global';
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const { warehouses, products, suppliers } = useReportFilterOptions(['warehouse', 'product', 'supplier']);

  useEffect(() => {
    if (isGlobalView && branches.length === 0) void loadBranches();
  }, [isGlobalView, branches.length, loadBranches]);

  const branchOptions = useMemo(
    () => [{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))],
    [branches],
  );

  const warehouseOptions = useMemo(
    () => [{ label: 'كل المستودعات', value: '' }, ...warehouses.map((w) => ({ label: w.label, value: w.id }))],
    [warehouses],
  );

  const productOptions = useMemo(
    () => [{ label: 'كل المنتجات', value: '' }, ...products.map((p) => ({ label: p.label, value: p.id }))],
    [products],
  );

  const supplierOptions = useMemo(
    () => [{ label: 'كل الموردين', value: '' }, ...suppliers.map((s) => ({ label: s.label, value: s.id }))],
    [suppliers],
  );

  const headerRight = (
    <View style={{ ...flexRow, gap: spacing.xs + 2, alignItems: 'center' }}>
      <AppButton
        title="تصفية"
        variant="outline"
        size="sm"
        icon={<MaterialIcons name="tune" size={16} color={c.text} />}
        onPress={() => setFilterOpen(true)}
      />
      <Pressable
        onPress={() => void onRefresh()}
        accessibilityRole="button"
        accessibilityLabel="تحديث"
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <MaterialIcons name="refresh" size={20} color={c.textMuted} />
      </Pressable>
    </View>
  );

  const summary = data?.summary ?? {};
  const pagination = data?.pagination ?? { total: 0, per_page: perPage, current_page: page, last_page: 1 };

  return (
    <AppScreen title={title} subtitle={subtitle} onBack={onBack} headerRight={headerRight}>
      <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.md }}>
        <ReportTabBar tabs={tabs} activeTab={activeTab} onTabChange={onTabChange} />
        {needsDates ? (
          <View style={{ minWidth: 260 }}>
            <AppDateRangePicker
              fromDate={filters.from_date}
              toDate={filters.to_date}
              onChangeFrom={(from_date) => onFiltersChange({ ...filters, from_date })}
              onChangeTo={(to_date) => onFiltersChange({ ...filters, to_date })}
              onApplyRange={(from_date, to_date) => onFiltersChange({ ...filters, from_date, to_date })}
              clearable={false}
            />
          </View>
        ) : null}
      </View>

      {extraBadges ? <View style={{ ...flexRow, gap: spacing.sm, flexWrap: 'wrap' }}>{extraBadges}</View> : null}

      {loading && !data ? <AppLoadingState /> : null}
      {error && !data ? <AppErrorState message={error} onRetry={() => void onRefresh()} /> : null}

      {data ? (
        <View style={{ gap: spacing.lg }}>
          {kpis.length ? <ReportKpiRow items={kpis} summary={summary} /> : null}
          {breakdowns.map((bd) => (
            <ReportBreakdownSection
              key={bd.title}
              title={bd.title}
              description={bd.description}
              data={(data[bd.dataKey] as Record<string, unknown>[] | undefined) ?? []}
              labelKey={bd.labelKey}
              valueKey={bd.valueKey}
              valueFormat={bd.valueFormat}
              rows={[]}
            />
          ))}
          <ReportTableSection
            title="التفاصيل"
            description="قائمة السجلات مع ترقيم الصفحات"
            columns={columns}
            rows={data.rows}
            loading={tableLoading}
            emptyMessage={emptyMessage}
            page={page}
            perPage={perPage}
            total={pagination.total}
            onPageChange={onPageChange}
          />
        </View>
      ) : null}

      <AppBottomSheet visible={filterOpen} onClose={() => setFilterOpen(false)} title="فلاتر التقرير">
        <View style={{ gap: spacing.md }}>
          {isGlobalView ? (
            <AppSelect
              label="الفرع"
              value={filters.branch_id || null}
              options={branchOptions}
              onChange={(v) => onFiltersChange({ ...filters, branch_id: v ?? '' })}
            />
          ) : null}
          <AppSelect
            label="المستودع"
            value={filters.warehouse_id || null}
            options={warehouseOptions}
            onChange={(v) => onFiltersChange({ ...filters, warehouse_id: v ?? '' })}
          />
          {productOptions.length > 1 ? (
            <AppSelect
              label="المنتج / الخامة"
              value={filters.product_id || null}
              options={productOptions}
              onChange={(v) => onFiltersChange({ ...filters, product_id: v ?? '' })}
            />
          ) : null}
          {supplierOptions.length > 1 ? (
            <AppSelect
              label="المورد"
              value={filters.supplier_id || null}
              options={supplierOptions}
              onChange={(v) => onFiltersChange({ ...filters, supplier_id: v ?? '' })}
            />
          ) : null}
          {needsDates ? (
            <AppDateRangePicker
              fromDate={filters.from_date}
              toDate={filters.to_date}
              onChangeFrom={(from_date) => onFiltersChange({ ...filters, from_date })}
              onChangeTo={(to_date) => onFiltersChange({ ...filters, to_date })}
              onApplyRange={(from_date, to_date) =>
                onFiltersChange({ ...filters, from_date, to_date })
              }
            />
          ) : null}
          {supportsComparison ? (
            <>
              <AppSelect
                label="مقارنة الفترة"
                value={filters.include_comparison ? 'yes' : 'no'}
                options={[
                  { label: 'بدون مقارنة', value: 'no' },
                  { label: 'مع مقارنة', value: 'yes' },
                ]}
                onChange={(v) => onFiltersChange({ ...filters, include_comparison: v === 'yes' })}
              />
              {filters.include_comparison ? (
                <AppDateRangePicker
                  title="فترة المقارنة المخصصة (اختياري)"
                  fromDate={filters.compare_from_date ?? ''}
                  toDate={filters.compare_to_date ?? ''}
                  onChangeFrom={(compare_from_date) =>
                    onFiltersChange({ ...filters, compare_from_date, comparison_mode: compare_from_date ? 'custom' : 'previous_period' })
                  }
                  onChangeTo={(compare_to_date) =>
                    onFiltersChange({ ...filters, compare_to_date, comparison_mode: compare_to_date ? 'custom' : 'previous_period' })
                  }
                  onApplyRange={(compare_from_date, compare_to_date) =>
                    onFiltersChange({
                      ...filters,
                      compare_from_date,
                      compare_to_date,
                      comparison_mode: compare_from_date && compare_to_date ? 'custom' : 'previous_period',
                    })
                  }
                />
              ) : null}
            </>
          ) : null}
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إعادة ضبط"
              variant="outline"
              style={{ flex: 1 }}
              onPress={() => {
                onFiltersChange({
                  ...filters,
                  branch_id: isGlobalView ? '' : (activeBranch?.id ?? ''),
                  warehouse_id: '',
                  product_id: '',
                  supplier_id: '',
                  include_comparison: false,
                  compare_from_date: '',
                  compare_to_date: '',
                  comparison_mode: 'previous_period',
                });
                setFilterOpen(false);
              }}
            />
            <AppButton title="تطبيق" style={{ flex: 1 }} onPress={() => setFilterOpen(false)} />
          </View>
        </View>
      </AppBottomSheet>
    </AppScreen>
  );
}

export function CostPolicyBadge({ policy }: { policy?: unknown }) {
  if (!policy) return null;
  return <AppBadge label={`سياسة التكلفة: ${String(policy)}`} tone="info" />;
}

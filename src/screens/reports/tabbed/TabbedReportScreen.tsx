import React, { useEffect, useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { AppBottomSheet, ReportScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppIconButton, AppInput, AppSelect } from '@/components/ui';
import { SwitchRow } from '@/components/forms/FormSection';
import { AppBanner, AppErrorState, AppLoadingState, useAppDialog, useToast } from '@/components/feedback';
import { reportsAPI } from '@/api/reports';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { useReportFilterOptions } from '@/hooks/useReportFilterOptions';
import type { TabbedReportFilters } from '@/hooks/useTabbedReport';
import type { TabbedReportData } from '@/utils/inventoryReportNormalizers';
import { normalizeApiError } from '@/utils/errors';
import { downloadApiFileToDevice } from '@/utils/fileTransfer';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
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

const PRODUCT_ROLE_OPTIONS = [
  { label: 'كل أنواع الخامات', value: '' },
  { label: 'خامة أساسية', value: 'raw_material' },
  { label: 'مادة تعبئة وتغليف', value: 'packaging_material' },
  { label: 'نصف مصنّع', value: 'semi_finished' },
];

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
  showProductRoleFilter?: boolean;
  exportEndpoint?: string;
  savedReportType?: string;
  bannerMessage?: string | null;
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
  showProductRoleFilter,
  exportEndpoint,
  savedReportType,
  bannerMessage,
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
  const toast = useToast();
  const dialog = useAppDialog();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const { can } = usePermissions();
  const canExport = can('export_data');
  const [filterOpen, setFilterOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [savedShared, setSavedShared] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);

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

  const handleExport = async (format: 'xlsx' | 'csv' | 'pdf') => {
    if (!exportEndpoint) return;
    setExporting(true);
    try {
      const dateStamp = filters.to_date || new Date().toISOString().slice(0, 10);
      const filename = `report-${savedReportType ?? 'tabbed'}-${activeTab}-${dateStamp}.${format}`;
      const mimeType =
        format === 'pdf'
          ? 'application/pdf'
          : format === 'csv'
            ? 'text/csv'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      const params: Record<string, string | number | boolean | undefined> = {
        tab: activeTab,
        branch_id: filters.branch_id || undefined,
        warehouse_id: filters.warehouse_id || undefined,
        product_id: filters.product_id ? Number(filters.product_id) || filters.product_id : undefined,
        supplier_id: filters.supplier_id ? Number(filters.supplier_id) || filters.supplier_id : undefined,
        product_role: filters.product_role || undefined,
        from_date: needsDates && filters.from_date ? filters.from_date : undefined,
        to_date: needsDates && filters.to_date ? filters.to_date : undefined,
        format,
      };
      const saved = await downloadApiFileToDevice(exportEndpoint, filename, {
        params,
        mimeType,
        dialogTitle: title,
      });
      toast.success('تم تصدير التقرير بنجاح');
      if (!saved.shared && saved.uri) {
        await dialog.alert({ title: 'تم الحفظ', message: `تم حفظ الملف في:\n${saved.uri}`, tone: 'info' });
      }
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  const handleSavePreset = async () => {
    if (!savedReportType) return;
    if (!savedName.trim()) {
      toast.error('أدخل اسم التقرير المحفوظ');
      return;
    }
    setSavingPreset(true);
    try {
      await reportsAPI.savedCreate({
        type: savedReportType,
        name: savedName.trim(),
        branch_id: filters.branch_id || undefined,
        filters: { ...filters, tab: activeTab },
        is_shared: savedShared,
      });
      toast.success('تم حفظ التقرير بنجاح');
      setSaveOpen(false);
      setSavedName('');
      setSavedShared(false);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSavingPreset(false);
    }
  };

  const resetFilters = () => {
    onFiltersChange({
      ...filters,
      branch_id: isGlobalView ? '' : (activeBranch?.id ?? ''),
      warehouse_id: '',
      product_id: '',
      supplier_id: '',
      product_role: '',
      include_comparison: false,
      compare_from_date: '',
      compare_to_date: '',
      comparison_mode: 'previous_period',
    });
    setFilterOpen(false);
  };

  const headerRight = (
    <View style={{ ...flexRow, gap: spacing.xs + 2, alignItems: 'center', flexWrap: 'wrap' }}>
      {savedReportType ? (
        <AppIconButton
          icon="bookmark-border"
          variant="default"
          accessibilityLabel="حفظ التقرير"
          onPress={() => {
            const tabLabel = tabs.find((t) => t.id === activeTab)?.label ?? activeTab;
            setSavedName(`${title} — ${tabLabel}`);
            setSaveOpen(true);
          }}
        />
      ) : null}
      <AppButton
        title="تصفية"
        variant="secondary"
        size="sm"
        leftIcon="tune"
        onPress={() => setFilterOpen(true)}
      />
      <AppIconButton
        icon="refresh"
        variant="default"
        accessibilityLabel="تحديث"
        onPress={() => void onRefresh()}
      />
    </View>
  );

  const exportActions =
    canExport && exportEndpoint ? (
      <View style={{ ...flexRow, gap: spacing.xs, flexWrap: 'wrap' }}>
        <AppButton
          title="Excel"
          variant="secondary"
          size="sm"
          leftIcon="download"
          loading={exporting}
          disabled={exporting}
          onPress={() => void handleExport('xlsx')}
        />
        <AppButton
          title="CSV"
          variant="secondary"
          size="sm"
          leftIcon="download"
          loading={exporting}
          disabled={exporting}
          onPress={() => void handleExport('csv')}
        />
        <AppButton
          title="PDF"
          variant="secondary"
          size="sm"
          leftIcon="download"
          loading={exporting}
          disabled={exporting}
          onPress={() => void handleExport('pdf')}
        />
      </View>
    ) : undefined;

  const summary = data?.summary ?? {};
  const pagination = data?.pagination ?? { total: 0, per_page: perPage, current_page: page, last_page: 1 };

  const activeFilterPills: string[] = [];
  if (filters.branch_id) {
    const bName = branches.find((b) => String(b.id) === String(filters.branch_id))?.name;
    if (bName) activeFilterPills.push(`\u2068${bName}\u2069`);
  }
  if (filters.warehouse_id) {
    const wName = warehouses.find((w) => w.id === filters.warehouse_id)?.label;
    if (wName) activeFilterPills.push(wName);
  }
  if (filters.product_role) {
    const rLabel = PRODUCT_ROLE_OPTIONS.find((o) => o.value === filters.product_role)?.label;
    if (rLabel) activeFilterPills.push(rLabel);
  }
  if (filters.include_comparison) {
    activeFilterPills.push('مقارنة فترة سابقة');
  }

  return (
    <ReportScreenLayout
      title={title}
      subtitle={subtitle}
      onBack={onBack}
      headerRight={headerRight}
      exportActions={exportActions}
      filters={
        <View style={{ gap: spacing.sm }}>
          <View
            style={{
              ...(tablet ? flexRow : {}),
              alignItems: tablet ? 'center' : 'stretch',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: spacing.sm,
            }}
          >
            <View style={{ flexShrink: 1 }}>
              <ReportTabBar tabs={tabs} activeTab={activeTab} onTabChange={onTabChange} />
            </View>
            {needsDates ? (
              <View style={tablet ? { minWidth: 280, maxWidth: 340 } : { width: '100%' }}>
                <AppDateRangePicker
                  fromDate={filters.from_date}
                  toDate={filters.to_date}
                  onChangeFrom={(from_date) => onFiltersChange({ ...filters, from_date })}
                  onChangeTo={(to_date) => onFiltersChange({ ...filters, to_date })}
                  onApplyRange={(from_date, to_date) => onFiltersChange({ ...filters, from_date, to_date })}
                  clearable
                  hideTitle
                />
              </View>
            ) : null}
          </View>

          {extraBadges || activeFilterPills.length > 0 ? (
            <View style={{ ...flexRow, gap: spacing.xs + 2, flexWrap: 'wrap', alignItems: 'center' }}>
              {extraBadges}
              {activeFilterPills.map((pill) => (
                <AppBadge key={pill} label={pill} tone="neutral" />
              ))}
            </View>
          ) : null}
        </View>
      }
    >
      {bannerMessage ? <AppBanner tone="info" message={bannerMessage} /> : null}

      {loading && !data ? <AppLoadingState /> : null}
      {error && !data ? <AppErrorState message={error} onRetry={() => void onRefresh()} /> : null}

      {data ? (
        <View style={{ gap: spacing.lg }}>
          {kpis.length ? <ReportKpiRow items={kpis} summary={summary} comparison={data.comparison} /> : null}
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
            description="قائمة السجلات التفصيلية حسب الفلاتر المحددة"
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

      <AppBottomSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="تصفية التقرير"
        subtitle={title}
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="إعادة ضبط" variant="secondary" style={{ flex: 1 }} onPress={resetFilters} />
            <AppButton title="تطبيق التصفية" variant="primary" style={{ flex: 1 }} onPress={() => setFilterOpen(false)} />
          </View>
        }
      >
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
          {showProductRoleFilter ? (
            <AppSelect
              label="نوع الخامة"
              value={filters.product_role || null}
              options={PRODUCT_ROLE_OPTIONS}
              onChange={(v) => onFiltersChange({ ...filters, product_role: v ?? '' })}
            />
          ) : null}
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
              onApplyRange={(from_date, to_date) => onFiltersChange({ ...filters, from_date, to_date })}
              clearable
            />
          ) : null}
          {supportsComparison ? (
            <>
              <SwitchRow
                label="مقارنة مع فترة سابقة"
                value={Boolean(filters.include_comparison)}
                onValueChange={(include_comparison) => onFiltersChange({ ...filters, include_comparison })}
              />
              {filters.include_comparison ? (
                <AppDateRangePicker
                  title="فترة المقارنة المخصصة (اختياري)"
                  fromDate={filters.compare_from_date ?? ''}
                  toDate={filters.compare_to_date ?? ''}
                  onChangeFrom={(compare_from_date) =>
                    onFiltersChange({
                      ...filters,
                      compare_from_date,
                      comparison_mode: compare_from_date ? 'custom' : 'previous_period',
                    })
                  }
                  onChangeTo={(compare_to_date) =>
                    onFiltersChange({
                      ...filters,
                      compare_to_date,
                      comparison_mode: compare_to_date ? 'custom' : 'previous_period',
                    })
                  }
                  onApplyRange={(compare_from_date, compare_to_date) =>
                    onFiltersChange({
                      ...filters,
                      compare_from_date,
                      compare_to_date,
                      comparison_mode: compare_from_date && compare_to_date ? 'custom' : 'previous_period',
                    })
                  }
                  clearable
                />
              ) : null}
            </>
          ) : null}
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="حفظ التقرير والفلاتر"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="إلغاء" variant="secondary" style={{ flex: 1 }} onPress={() => setSaveOpen(false)} />
            <AppButton title="حفظ" variant="primary" loading={savingPreset} style={{ flex: 1 }} onPress={() => void handleSavePreset()} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label="اسم التقرير المحفوظ *"
            value={savedName}
            onChangeText={setSavedName}
            placeholder="مثال: تكلفة الوصفات الشهرية"
          />
          <SwitchRow
            label="مشاركة التقرير مع فريق المنشأة"
            value={savedShared}
            onValueChange={setSavedShared}
          />
        </View>
      </AppBottomSheet>
    </ReportScreenLayout>
  );
}

export function CostPolicyBadge({ policy }: { policy?: unknown }) {
  if (!policy) return null;
  return <AppBadge label={`سياسة التكلفة: ${String(policy)}`} tone="info" />;
}

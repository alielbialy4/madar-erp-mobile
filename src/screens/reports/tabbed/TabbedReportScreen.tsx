import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppDateRangePicker, AppIconButton, AppInput, AppSelect } from '@/components/ui';
import { SwitchRow } from '@/components/forms/FormSection';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { AppBanner, AppErrorState, AppLoadingState, useAppDialog, useToast } from '@/components/feedback';
import { reportsAPI } from '@/api/reports';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { useReportFilterOptions } from '@/hooks/useReportFilterOptions';
import type { TabbedReportFilters } from '@/hooks/useTabbedReport';
import type { TabbedReportData } from '@/utils/inventoryReportNormalizers';
import { normalizeApiError } from '@/utils/errors';
import { downloadApiFileToDevice } from '@/utils/fileTransfer';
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
  const c = useColors();
  const toast = useToast();
  const dialog = useAppDialog();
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

  const headerRight = (
    <View style={{ ...flexRow, gap: spacing.xs + 2, alignItems: 'center' }}>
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
              clearable
            />
          </View>
        ) : null}
      </View>

      {canExport && exportEndpoint ? (
        <View style={{ ...flexRow, gap: spacing.xs, flexWrap: 'wrap' }}>
          <AppButton
            title="Excel"
            variant="outline"
            size="sm"
            loading={exporting}
            disabled={exporting}
            onPress={() => void handleExport('xlsx')}
          />
          <AppButton
            title="CSV"
            variant="outline"
            size="sm"
            loading={exporting}
            disabled={exporting}
            onPress={() => void handleExport('csv')}
          />
          <AppButton
            title="PDF"
            variant="outline"
            size="sm"
            loading={exporting}
            disabled={exporting}
            onPress={() => void handleExport('pdf')}
          />
        </View>
      ) : null}

      {extraBadges ? <View style={{ ...flexRow, gap: spacing.sm, flexWrap: 'wrap' }}>{extraBadges}</View> : null}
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
              onApplyRange={(from_date, to_date) =>
                onFiltersChange({ ...filters, from_date, to_date })
              }
              clearable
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
                  clearable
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
                  product_role: '',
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

      <AppBottomSheet visible={saveOpen} onClose={() => setSaveOpen(false)} title="حفظ التقرير المخصص">
        <View style={{ gap: spacing.md }}>
          <AppInput
            label="اسم التقرير المحفوظ"
            value={savedName}
            onChangeText={setSavedName}
            placeholder="مثال: تكلفة الوصفات الشهرية"
          />
          <SwitchRow
            label="مشاركة التقرير مع فريق المنشأة"
            value={savedShared}
            onValueChange={setSavedShared}
          />
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="إلغاء" variant="outline" style={{ flex: 1 }} onPress={() => setSaveOpen(false)} />
            <AppButton title="حفظ" loading={savingPreset} style={{ flex: 1 }} onPress={() => void handleSavePreset()} />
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

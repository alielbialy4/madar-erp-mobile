import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppBottomSheet, AppScreen, ReportScreenLayout } from '@/components/layout';
import { AppButton, AppDateRangePicker, AppIconButton, AppInput } from '@/components/ui';
import { SwitchRow } from '@/components/forms/FormSection';
import { AppBanner, AppEmptyState, AppErrorState, AppSkeletonReport, useToast } from '@/components/feedback';
import { reportsAPI } from '@/api/reports';
import { defaultReportFilters, useReport } from '@/hooks/useReport';
import { usePermissions } from '@/hooks/usePermissions';
import { getReportDefinition } from '@/reports/reportDefinitions';
import { localizeReportHubCopy } from '@/reports/reportHubLocalization';
import type { ReportDefinition, ReportId } from '@/reports/types';
import { useBranchStore } from '@/store/branchStore';
import { useLocaleStore } from '@/store/localeStore';
import { useColors } from '@/hooks/useColors';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { calendarDateText } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { ReportFilterSheet } from './ReportFilterSheet';
import { ReportSummaryCards } from './ReportSummaryCards';
import { ReportListCards } from './ReportListCards';
import { ReportFilterChips } from './ReportFilterChips';
import { ReportExportActions } from './ReportExportActions';
import { ReportBarChart } from './ReportBarChart';

type Props = {
  reportId: ReportId;
  initialFilters?: Record<string, string | number | boolean | undefined>;
  navigation: { goBack: () => void; navigate?: (screen: string, params?: Record<string, unknown>) => void };
};

export function BaseReportScreen({ reportId, initialFilters, navigation }: Props) {
  const definition = getReportDefinition(reportId);
  if (!definition) {
    return (
      <AppScreen title="تقرير غير موجود" onBack={navigation.goBack}>
        <AppEmptyState title="التقرير غير معرّف في التطبيق" />
      </AppScreen>
    );
  }
  return <BaseReportScreenContent definition={definition} initialFilters={initialFilters} navigation={navigation} />;
}

function BaseReportScreenContent({
  definition,
  initialFilters: routeFilters,
  navigation,
}: {
  definition: ReportDefinition;
  initialFilters?: Record<string, string | number | boolean | undefined>;
  navigation: { goBack: () => void; navigate?: (screen: string, params?: Record<string, unknown>) => void };
}) {
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const { can, canAll, hasFeature } = usePermissions();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const language = useLocaleStore((s) => s.language);
  const localizedCopy = useMemo(
    () => localizeReportHubCopy(definition.id, definition.title, definition.description, language),
    [definition.description, definition.id, definition.title, language],
  );
  const allPeriodsLabel =
    language === 'fr' ? 'Toutes les périodes' : language === 'en' ? 'All periods' : 'كل الفترات';
  const loadMoreLabel =
    language === 'fr' ? 'Charger plus' : language === 'en' ? 'Load more' : 'تحميل المزيد';
  const loadingLabel =
    language === 'fr' ? 'Chargement...' : language === 'en' ? 'Loading...' : 'جاري التحميل...';
  const emptyPeriodLabel =
    language === 'fr'
      ? 'Aucune donnée disponible pour cette période.'
      : language === 'en'
        ? 'No data available for the selected period.'
        : 'لا توجد بيانات لهذا التقرير في الفترة المحددة.';

  const initialReportFilters = useMemo(() => {
    const f = defaultReportFilters(definition);
    if (viewMode === 'branch' && activeBranch?.id) f.branch_id = activeBranch.id;
    return { ...f, ...(routeFilters ?? {}) };
  }, [activeBranch, definition, viewMode, routeFilters]);

  const [filters, setFilters] = useState(initialReportFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [savedShared, setSavedShared] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);

  useEffect(() => {
    if (!definition.filters.includes('branch')) return;
    if (routeFilters?.branch_id !== undefined) return;
    if (viewMode === 'global') {
      setFilters((prev) => (prev.branch_id ? { ...prev, branch_id: '' } : prev));
    } else if (viewMode === 'branch' && activeBranch?.id) {
      setFilters((prev) => (prev.branch_id === activeBranch.id ? prev : { ...prev, branch_id: activeBranch.id }));
    }
  }, [activeBranch?.id, definition.filters, routeFilters?.branch_id, viewMode]);

  const allowed =
    can(definition.permission) &&
    canAll(definition.allOfPermissions) &&
    (!definition.feature || hasFeature(definition.feature));

  const { payload, metrics, loading, loadingMore, error, refresh, loadMore, hasMore } = useReport(
    definition,
    filters,
  );

  const hasDateRange = definition.filters.includes('dateRange');
  const canSavePreset = definition.id !== 'saved-reports';

  const handleSaveReport = async () => {
    if (!savedName.trim()) {
      toast.error('أدخل اسم التقرير المحفوظ');
      return;
    }
    setSavingPreset(true);
    try {
      await reportsAPI.savedCreate({
        type: definition.savedReportType ?? definition.id,
        name: savedName.trim(),
        branch_id: filters.branch_id || undefined,
        filters: filters as unknown as Record<string, unknown>,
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
    <View style={styles.headerActions}>
      {canSavePreset ? (
        <AppIconButton
          icon="bookmark-border"
          variant="default"
          accessibilityLabel="حفظ التقرير"
          onPress={() => {
            setSavedName(`${definition.title} (${filters.to_date})`);
            setSaveOpen(true);
          }}
        />
      ) : null}
      <AppButton
        title="تصفية"
        variant="secondary"
        size="sm"
        icon={<AppIcon name="tune" size={16} color={c.text} />}
        onPress={() => setFilterOpen(true)}
      />
      <AppIconButton icon="refresh" variant="default" accessibilityLabel="تحديث" onPress={() => void refresh()} />
    </View>
  );

  const subtitle = hasDateRange
    ? filters.from_date && filters.to_date
      ? `${localizedCopy.description} · ${calendarDateText(filters.from_date)} → ${calendarDateText(filters.to_date)}`
      : `${localizedCopy.description} · ${allPeriodsLabel}`
    : localizedCopy.description;

  const missingBudget = useMemo(() => {
    if (definition.id !== 'budget-vs-actual' || !payload) return false;
    const obj = (payload as { status?: string; data?: { status?: string } }) ?? {};
    return obj.status === 'missing_budget' || obj.data?.status === 'missing_budget';
  }, [definition.id, payload]);

  const bannerMessage = useMemo(() => {
    if (!payload || !definition.extractBanner) return null;
    return definition.extractBanner(payload);
  }, [definition, payload]);

  const comparisonPayload = useMemo(() => {
    if (!payload) return undefined;
    const data = extractData<Record<string, unknown>>(payload as never) ?? (payload as Record<string, unknown>);
    return data?.comparison && typeof data.comparison === 'object'
      ? (data.comparison as Record<string, unknown>)
      : undefined;
  }, [payload]);

  const sectionsContent = useMemo(() => {
    if (!payload) return [];
    const q = definition.clientFilter ? filters.search.trim().toLowerCase() : '';
    const st = definition.clientFilter ? filters.status.trim().toLowerCase() : '';
    return definition.sections.map((section) => {
      let rows = section.extractRows(payload);
      if (q) {
        rows = rows.filter((row) =>
          Object.values(row).some((val) => val != null && String(val).toLowerCase().includes(q)),
        );
      }
      if (st) {
        rows = rows.filter((row) => String(row.status ?? '').toLowerCase() === st);
      }
      return { section, rows };
    });
  }, [definition.clientFilter, definition.sections, filters.search, filters.status, payload]);

  const missingRequiredFilter =
    (definition.requiredFilter === 'branch' && !filters.branch_id) ||
    (definition.requiredFilter === 'product' && !filters.product_id) ||
    (definition.requiredFilter === 'category' && !filters.category_id)
      ? definition.requiredFilter
      : null;

  const hasRows = sectionsContent.some((s) => s.rows.length > 0);

  if (!allowed) {
    return (
      <AppScreen title={localizedCopy.title} onBack={navigation.goBack}>
        <AppErrorState message="ليس لديك صلاحية لعرض هذا التقرير." />
      </AppScreen>
    );
  }

  return (
    <ReportScreenLayout
      title={localizedCopy.title}
      subtitle={subtitle}
      onBack={navigation.goBack}
      headerRight={headerRight}
      filters={
        <View style={[styles.filterBar, tablet && styles.filterBarTablet]}>
          {hasDateRange ? (
            <View style={tablet ? styles.datePickerTablet : styles.datePickerPhone}>
              <AppDateRangePicker
                fromDate={filters.from_date}
                toDate={filters.to_date}
                onChangeFrom={(from_date) => setFilters((prev) => ({ ...prev, from_date }))}
                onChangeTo={(to_date) => setFilters((prev) => ({ ...prev, to_date }))}
                onApplyRange={(from_date, to_date) => setFilters((prev) => ({ ...prev, from_date, to_date }))}
                clearable
                hideTitle
              />
            </View>
          ) : null}
          <View style={styles.chipsWrap}>
            <ReportFilterChips definition={definition} filters={filters} />
          </View>
        </View>
      }
      exportActions={<ReportExportActions definition={definition} filters={filters} />}
    >
      {loading && !payload ? <AppSkeletonReport /> : null}
      {missingRequiredFilter && !payload ? (
        <View style={{ gap: spacing.md, alignItems: 'center' }}>
          <AppEmptyState
            title={
              missingRequiredFilter === 'branch'
                ? 'اختر فرعاً محدداً لعرض التقرير'
                : missingRequiredFilter === 'product'
                  ? 'اختر منتجاً لعرض التقرير'
                  : 'اختر تصنيفاً لعرض التقرير'
            }
            message={
              error ??
              (missingRequiredFilter === 'branch'
                ? 'هذا التقرير يعمل على مستوى الفرع. افتح التصفية لاختيار الفرع المطلوب.'
                : 'افتح التصفية لاختيار المحدد المطلوب لعرض البيانات.')
            }
          />
          <AppButton
            title={
              missingRequiredFilter === 'branch'
                ? 'اختيار الفرع'
                : missingRequiredFilter === 'product'
                  ? 'اختيار المنتج'
                  : 'اختيار التصنيف'
            }
            variant="primary"
            icon={<AppIcon name="tune" size={16} color={c.onPrimary} />}
            onPress={() => setFilterOpen(true)}
          />
        </View>
      ) : error && !payload ? (
        <AppErrorState message={error} onRetry={() => void refresh()} />
      ) : null}
      {payload ? (
        missingBudget ? (
          <View style={{ gap: spacing.md }}>
            <AppBanner
              tone="warning"
              message="لا توجد موازنة مالية معتمدة لهذه الفترة والفرع. أنشئ موازنة أولاً لمقارنة الأداء الفعلي بالمخطط."
            />
            {navigation.navigate ? (
              <AppButton
                title="إدارة الموازنات"
                variant="secondary"
                onPress={() => navigation.navigate?.('Budgets')}
              />
            ) : null}
          </View>
        ) : (
          <>
            {definition.clientFilter && filters.search.trim() && definition.clientSearchNotice ? (
              <AppBanner tone="info" message={definition.clientSearchNotice} />
            ) : bannerMessage ? (
              <AppBanner tone="info" message={bannerMessage} />
            ) : null}
            <ReportSummaryCards definition={definition} metrics={metrics} comparison={comparisonPayload} />
            {definition.chart && payload
              ? (() => {
                  const chartSection = sectionsContent.find((s) => s.section.id === definition.chart!.sectionId);
                  if (!chartSection?.rows.length) return null;
                  return (
                    <ReportBarChart
                      title={chartSection.section.title}
                      rows={chartSection.rows}
                      labelKey={definition.chart.labelKey}
                      valueKey={definition.chart.valueKey}
                      valueFormat={definition.chart.valueFormat}
                    />
                  );
                })()
              : null}
            {sectionsContent.map(({ section, rows }) =>
              rows.length ? (
                <ReportListCards
                  key={section.id}
                  section={section}
                  rows={rows}
                  onNavigate={navigation.navigate}
                />
              ) : null,
            )}
            {!hasRows ? <AppEmptyState title={emptyPeriodLabel} /> : null}
            {hasMore ? (
              <AppButton
                title={loadingMore ? loadingLabel : loadMoreLabel}
                variant="secondary"
                disabled={loadingMore}
                onPress={() => void loadMore()}
              />
            ) : null}
          </>
        )
      ) : null}
      <ReportFilterSheet
        visible={filterOpen}
        definition={definition}
        filters={filters}
        onClose={() => setFilterOpen(false)}
        onApply={setFilters}
      />
      <AppBottomSheet
        visible={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="حفظ التقرير والفلاتر"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => setSaveOpen(false)}
            />
            <AppButton
              title="حفظ"
              variant="primary"
              style={{ flex: 1 }}
              loading={savingPreset}
              onPress={() => void handleSaveReport()}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label="اسم التقرير المحفوظ *"
            value={savedName}
            onChangeText={setSavedName}
            placeholder="مثال: مبيعات الشهر الحالي"
          />
          <SwitchRow
            label="مشاركة التقرير مع الفريق"
            value={savedShared}
            onValueChange={setSavedShared}
          />
        </View>
      </AppBottomSheet>
    </ReportScreenLayout>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  filterBar: {
    gap: spacing.sm + 2,
  },
  filterBarTablet: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  datePickerPhone: {
    width: '100%',
  },
  datePickerTablet: {
    minWidth: 280,
    maxWidth: 340,
  },
  chipsWrap: {
    flex: 1,
    minWidth: 200,
  },
});

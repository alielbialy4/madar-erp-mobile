import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet, ReportScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppIcon, AppIconButton, AppInput, AppText as Text } from '@/components/ui';
import { SwitchRow } from '@/components/forms/FormSection';
import { MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppBanner, AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { reportsAPI } from '@/api/reports';
import { REPORT_DEFINITIONS } from '@/reports/reportDefinitions';
import type { ReportId } from '@/reports/types';
import type { LegacyTab } from './LegacyReportsScreen';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateText, numberText } from '@/utils/format';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';

type SavedReportRow = {
  id?: string | number;
  _id?: string | number;
  name?: string | null;
  type?: string | null;
  branch_name?: string | null;
  branch_id?: string | null;
  is_shared?: boolean | null;
  filters?: Record<string, string | number | boolean | undefined> | null;
  created_at?: string | null;
};

type ResolvedSavedTarget =
  | { kind: 'overview' }
  | { kind: 'financial-accounts'; tab?: string }
  | { kind: 'raw-materials' }
  | { kind: 'recipes' }
  | { kind: 'legacy'; tab: LegacyTab }
  | { kind: 'viewer'; reportId: ReportId };

function normalizeType(value?: string | null): string {
  return String(value ?? '').trim().toLowerCase().replace(/_/g, '-');
}

function savedBranchId(row: SavedReportRow): string {
  if (typeof row.branch_id === 'string' && row.branch_id.trim()) return row.branch_id;
  if (typeof row.filters?.branch_id === 'string') return row.filters.branch_id;
  return typeof row.branch_id === 'string' ? row.branch_id : '';
}

const LEGACY_SAVED_TYPE_TO_TAB: Record<string, LegacyTab> = {
  sales: 'comprehensive-sales',
  'comprehensive-sales': 'comprehensive-sales',
  purchases: 'comprehensive-purchases',
  'comprehensive-purchases': 'comprehensive-purchases',
  products: 'products',
  customers: 'customers',
  suppliers: 'suppliers',
  employees: 'employees',
  payments: 'payments',
  'profit-loss': 'profit-loss',
  inventory: 'inventory',
  comprehensive: 'comprehensive',
};

const WEB_CANONICAL_TYPE_TO_REPORT_ID: Record<string, ReportId> = {
  'sales-dashboard': 'sales-dashboard',
  'sales-summary': 'sales-dashboard',
  'sales-by-product': 'sales-by-product',
  'sales-product-detail': 'sales-product-detail',
  'sales-by-category': 'sales-by-category',
  'sales-category-detail': 'sales-category-detail',
  refunds: 'sales-refunds',
  'sales-refunds': 'sales-refunds',
  'sales-returns-by-product': 'sales-returns-by-product',
  'sales-returns-by-category': 'sales-returns-by-category',
  'purchase-returns-by-product': 'purchase-returns-by-product',
  'purchase-returns-by-category': 'purchase-returns-by-category',
  tax: 'sales-tax',
  'sales-tax': 'sales-tax',
  layaway: 'sales-layaway',
  'sales-layaway': 'sales-layaway',
  'hourly-sales': 'sales-hourly',
  'sales-hourly': 'sales-hourly',
  treasury: 'treasury',
  'treasury-summary': 'treasury',
  expenses: 'expenses',
  'expenses-summary': 'expenses',
  'expenses-detail': 'expenses-detail',
  'profit-loss-operational': 'profit-loss-operational',
  'budget-vs-actual': 'budget-vs-actual',
  'inventory-valuation': 'inventory-valuation',
  'inventory-movements': 'inventory-movements',
  'stock-movements': 'inventory-movements',
  'inventory-expiry': 'inventory-expiry',
  'expiry-stock': 'inventory-expiry',
  'stock-counts': 'inventory-stock-counts',
  'inventory-stock-counts': 'inventory-stock-counts',
  'stock-adjustments': 'inventory-stock-adjustments',
  'inventory-stock-adjustments': 'inventory-stock-adjustments',
  'stock-transfers': 'inventory-stock-transfers',
  'inventory-stock-transfers': 'inventory-stock-transfers',
  'warehouse-utilization': 'inventory-warehouse-utilization',
  'inventory-warehouse-utilization': 'inventory-warehouse-utilization',
  'product-variants': 'products-variants',
  'products-variants': 'products-variants',
  'customer-aging': 'customers-aging',
  'customers-aging': 'customers-aging',
  loyalty: 'customers-loyalty',
  'customers-loyalty': 'customers-loyalty',
  wallet: 'customers-wallet',
  'customers-wallet': 'customers-wallet',
  'supplier-aging': 'suppliers-aging',
  'suppliers-aging': 'suppliers-aging',
  'supplier-payments': 'suppliers-payments',
  'suppliers-payments': 'suppliers-payments',
  'supplier-cash-out': 'supplier-cash-out',
  'purchase-requisitions': 'suppliers-requisitions',
  'suppliers-requisitions': 'suppliers-requisitions',
  coupons: 'marketing-coupons',
  'marketing-coupons': 'marketing-coupons',
  promotions: 'marketing-promotions',
  'marketing-promotions': 'marketing-promotions',
  'gift-cards': 'gift-cards',
  dining: 'dining',
  'table-reservations': 'dining-reservations',
  'dining-reservations': 'dining-reservations',
  delivery: 'delivery',
  shifts: 'shifts',
  'shift-performance': 'shifts',
  'partner-performance': 'partner-performance',
  partner: 'partner-performance',
  'driver-settlements': 'operations-driver-settlements',
  'operations-driver-settlements': 'operations-driver-settlements',
  'cash-drawer': 'operations-cash-drawer',
  'operations-cash-drawer': 'operations-cash-drawer',
  'kitchen-performance': 'operations-kitchen-performance',
  'operations-kitchen-performance': 'operations-kitchen-performance',
  'offline-sync': 'operations-offline-sync',
  'operations-offline-sync': 'operations-offline-sync',
  'pos-device-sync-manifest': 'operations-device-sync-manifest',
  'device-sync-manifest': 'operations-device-sync-manifest',
  'operations-device-sync-manifest': 'operations-device-sync-manifest',
  'drawer-reconciliation': 'operations-drawer-reconciliation',
  'operations-drawer-reconciliation': 'operations-drawer-reconciliation',
  'multi-register-rollout': 'operations-multi-register-rollout',
  'operations-multi-register-rollout': 'operations-multi-register-rollout',
};

function resolveSavedTarget(row: SavedReportRow): ResolvedSavedTarget | null {
  const type = normalizeType(row.type);
  if (!type) return null;
  if (type === 'overview' || type === 'reports-overview') {
    return { kind: 'overview' };
  }
  if (type === 'financial-accounts' || type === 'financial-reports') {
    const savedTab =
      typeof row.filters?.tab === 'string'
        ? row.filters.tab
        : typeof row.filters?.financial_tab === 'string'
          ? row.filters.financial_tab
          : undefined;
    return { kind: 'financial-accounts', tab: savedTab };
  }
  if (type === 'raw-materials') {
    return { kind: 'raw-materials' };
  }
  if (type === 'recipes' || type === 'recipe-reports') {
    return { kind: 'recipes' };
  }
  if (type in LEGACY_SAVED_TYPE_TO_TAB) {
    return { kind: 'legacy', tab: LEGACY_SAVED_TYPE_TO_TAB[type]! };
  }
  if (type in WEB_CANONICAL_TYPE_TO_REPORT_ID) {
    return { kind: 'viewer', reportId: WEB_CANONICAL_TYPE_TO_REPORT_ID[type]! };
  }
  const bySavedType = REPORT_DEFINITIONS.find((d) => normalizeType(d.savedReportType) === type);
  if (bySavedType) return { kind: 'viewer', reportId: bySavedType.id };
  const byId = REPORT_DEFINITIONS.find((d) => d.id === type);
  if (byId) return { kind: 'viewer', reportId: byId.id };
  const byMethod = REPORT_DEFINITIONS.find((d) => normalizeType(d.apiMethod) === type);
  if (byMethod) return { kind: 'viewer', reportId: byMethod.id };
  const byRoute = REPORT_DEFINITIONS.find((d) => normalizeType(d.webRoute.split('/').pop()) === type);
  if (byRoute) return { kind: 'viewer', reportId: byRoute.id };
  return null;
}

function localizedReportTypeLabel(row: SavedReportRow): string {
  const resolved = resolveSavedTarget(row);
  if (resolved?.kind === 'overview') return 'نظرة عامة التقارير';
  if (resolved?.kind === 'financial-accounts') return 'تقارير الحسابات المالية';
  if (resolved?.kind === 'raw-materials') return 'تقرير الخامات';
  if (resolved?.kind === 'recipes') return 'تقارير الوصفات';
  if (resolved?.kind === 'viewer') {
    const def = REPORT_DEFINITIONS.find((d) => d.id === resolved.reportId);
    if (def) return def.title;
  }
  const FALLBACK_TYPES_AR: Record<string, string> = {
    sales: 'تقرير المبيعات الكلاسيكي',
    'comprehensive-sales': 'مبيعات شاملة (كلاسيكي)',
    purchases: 'تقرير المشتريات الكلاسيكي',
    'comprehensive-purchases': 'مشتريات شاملة (كلاسيكي)',
    products: 'تقرير المنتجات (كلاسيكي)',
    customers: 'تقرير العملاء (كلاسيكي)',
    suppliers: 'تقرير الموردين (كلاسيكي)',
    employees: 'تقرير الموظفين (كلاسيكي)',
    payments: 'تقرير المدفوعات (كلاسيكي)',
    'profit-loss': 'الأرباح والخسائر (كلاسيكي)',
    inventory: 'تقرير المخزون (كلاسيكي)',
    comprehensive: 'التقرير الشامل (كلاسيكي)',
  };
  const key = normalizeType(row.type);
  return FALLBACK_TYPES_AR[key] ?? (row.type ? String(row.type) : 'تقرير');
}

export function SavedReportsScreen({ navigation }: { navigation: any }) {
  const { t } = useTranslation();
  const c = useColors();
  const toast = useToast();
  const branches = useBranchStore((s) => s.branches);
  const [rows, setRows] = useState<SavedReportRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<SavedReportRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editShared, setEditShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(
    async (nextPage = page) => {
      setLoading(true);
      setError(null);
      try {
        const response = await reportsAPI.savedList({ page: nextPage, per_page: 20 });
        const data = extractData<Record<string, unknown>>(response) ?? {};
        const list = Array.isArray(data.data)
          ? data.data
          : Array.isArray(response.data)
            ? response.data
            : [];
        setRows(list as SavedReportRow[]);
        setPage(Number(data.current_page ?? nextPage) || nextPage);
        setTotalPages(Number(data.last_page ?? 1) || 1);
        setTotal(Number(data.total ?? list.length) || 0);
      } catch (err) {
        setError(normalizeApiError(err).message);
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [page],
  );

  useEffect(() => {
    void load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const deleteSaved = async () => {
    if (!deletingId) return;
    setBusy(true);
    setMessage(null);
    try {
      await reportsAPI.savedDelete(deletingId);
      setRows((prev) => prev.filter((row) => String(row.id ?? row._id) !== deletingId));
      setTotal((prev) => Math.max(0, prev - 1));
      toast.success('تم حذف التقرير المحفوظ');
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setDeletingId(null);
    }
  };

  const updateSaved = async () => {
    if (!editingRow) return;
    const id = String(editingRow.id ?? editingRow._id ?? '');
    if (!id || !editName.trim()) {
      toast.error(t('reports.saved.nameRequired', { defaultValue: 'أدخل اسم التقرير' }));
      return;
    }
    setBusy(true);
    try {
      await reportsAPI.savedUpdate(id, {
        name: editName.trim(),
        branch_id: editingRow.branch_id ?? null,
        filters: (editingRow.filters ?? undefined) as Record<string, unknown> | undefined,
        is_shared: editShared,
      });
      toast.success(t('reports.saved.updateSuccess', { defaultValue: 'تم تحديث التقرير المحفوظ' }));
      setEditingRow(null);
      await load(page);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const openSavedRow = (row: SavedReportRow) => {
    const target = resolveSavedTarget(row);
    if (!target) {
      setMessage('نوع هذا التقرير المحفوظ غير معروف. أعد حفظه بنوع تقرير مدعوم.');
      return;
    }
    const initialFilters: Record<string, string | number | boolean | undefined> = {
      ...(row.filters ?? {}),
      branch_id: savedBranchId(row),
    };
    if (target.kind === 'overview') {
      navigation.navigate('ReportsOverview', { initialFilters });
      return;
    }
    if (target.kind === 'financial-accounts') {
      navigation.navigate('FinancialAccountsReport', { initialTab: target.tab, initialFilters });
      return;
    }
    if (target.kind === 'raw-materials') {
      navigation.navigate('RawMaterialsReport', { initialFilters });
      return;
    }
    if (target.kind === 'recipes') {
      navigation.navigate('RecipeReports', { initialFilters });
      return;
    }
    if (target.kind === 'legacy') {
      navigation.navigate('LegacyReports', { initialTab: target.tab, initialFilters });
      return;
    }
    navigation.navigate('ReportViewer', { reportId: target.reportId, initialFilters });
  };

  const sharedCount = useMemo(() => rows.filter((r) => Boolean(r.is_shared)).length, [rows]);

  const headerRight = (
    <AppIconButton
      icon="refresh"
      variant="default"
      accessibilityLabel={t('reports.common.refresh', { defaultValue: 'تحديث' })}
      onPress={() => void load(1)}
    />
  );

  return (
    <ReportScreenLayout
      title={t('reports.saved.title', { defaultValue: 'التقارير المحفوظة' })}
      subtitle="تشغيل وإدارة إعدادات التقارير والفلاتر المحفوظة مسبقاً"
      onBack={navigation.goBack}
      headerRight={headerRight}
    >
      {loading && rows.length === 0 ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={() => void load(page)} /> : null}
      {message ? <AppBanner tone="warning" message={message} /> : null}

      {!loading && !error && rows.length === 0 ? (
        <AppEmptyState
          title={t('reports.saved.empty', { defaultValue: 'لا توجد تقارير محفوظة' })}
          message="احفظ أي تقرير مع فلاتره المفضلة باستخدام زر الحفظ أعلى شاشة التقرير للعودة إليه سريعاً."
        />
      ) : null}

      {rows.length > 0 ? (
        <View style={{ gap: spacing.lg }}>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
            <MetricBlock
              label="إجمالي التقارير المحفوظة"
              value={`\u2066${numberText(total || rows.length)}\u2069`}
              level="C"
              tone="info"
              icon="bookmark"
              style={{ flex: 1, minWidth: 160 }}
            />
            <MetricBlock
              label="مشتركة مع الفريق"
              value={`\u2066${numberText(sharedCount)}\u2069`}
              level="C"
              tone={sharedCount > 0 ? 'positive' : 'neutral'}
              icon="group"
              style={{ flex: 1, minWidth: 160 }}
            />
          </View>

          <MadarSection
            title="قائمة التقارير المحفوظة"
            action={<AppBadge label={numberText(total || rows.length)} tone="neutral" />}
          >
            <View style={{ gap: spacing.sm + 2 }}>
              {rows.map((row) => {
                const id = String(row.id ?? row._id ?? '');
                const resolvedTarget = resolveSavedTarget(row);
                const branchId = savedBranchId(row);
                const resolvedBranchName =
                  row.branch_name ||
                  (branchId
                    ? branches.find((b) => String(b.id) === String(branchId))?.name ?? 'فرع محدد'
                    : 'كل الفروع');
                return (
                  <MadarSurface key={id} style={{ gap: spacing.sm + 2 }}>
                    <View style={{ ...flexRow, alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm }}>
                      <View style={{ ...flexRow, flex: 1, alignItems: 'center', gap: spacing.sm + 2 }}>
                        <View
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: radius.button,
                            borderWidth: 1,
                            borderColor: c.softPrimaryBorder,
                            backgroundColor: c.selectedSurface,
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <AppIcon name="bookmark" size={18} color={c.accent} weight="duotone" />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text
                            style={{
                              ...textStart,
                              color: c.text,
                              fontFamily: fonts.bold,
                              fontSize: typography.body,
                            }}
                            numberOfLines={2}
                          >
                            {String(row.name ?? 'تقرير محفوظ')}
                          </Text>
                          <Text
                            style={{
                              ...textStart,
                              color: c.textMuted,
                              fontFamily: fonts.medium,
                              fontSize: typography.caption,
                            }}
                            numberOfLines={2}
                          >
                            {`${localizedReportTypeLabel(row)} · \u2068${resolvedBranchName}\u2069 · ${dateText(row.created_at ?? undefined)}`}
                          </Text>
                        </View>
                      </View>
                      <AppBadge
                        label={row.is_shared ? 'مشترك' : 'خاص'}
                        tone={row.is_shared ? 'info' : 'neutral'}
                      />
                    </View>

                    <View
                      style={{
                        ...flexRow,
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                        paddingTop: spacing.xs,
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: c.borderSubtle,
                      }}
                    >
                      <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs + 2, flexWrap: 'wrap' }}>
                        <AppButton
                          title="تشغيل التقرير"
                          size="sm"
                          variant="primary"
                          leftIcon="play-arrow"
                          disabled={!resolvedTarget}
                          onPress={() => openSavedRow(row)}
                        />
                        <AppButton
                          title={t('reports.saved.editAction', { defaultValue: 'تعديل' })}
                          size="sm"
                          variant="secondary"
                          leftIcon="edit"
                          disabled={!id}
                          onPress={() => {
                            setEditingRow(row);
                            setEditName(String(row.name ?? ''));
                            setEditShared(Boolean(row.is_shared));
                          }}
                        />
                      </View>
                      <AppButton
                        title={t('reports.common.delete', { defaultValue: 'حذف' })}
                        size="sm"
                        variant="dangerGhost"
                        leftIcon="delete-outline"
                        onPress={() => setDeletingId(id)}
                        disabled={!id}
                      />
                    </View>
                  </MadarSurface>
                );
              })}
            </View>
          </MadarSection>

          {totalPages > 1 ? (
            <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
              <AppButton
                title={t('reports.common.previous', { defaultValue: 'السابق' })}
                variant="secondary"
                size="sm"
                disabled={page <= 1 || loading}
                onPress={() => void load(page - 1)}
              />
              <Text numeric translate={false} style={[textLtr, { color: c.textMuted, fontFamily: fonts.bold }]}>
                {`\u2066${page} / ${totalPages}\u2069`}
              </Text>
              <AppButton
                title={t('reports.common.next', { defaultValue: 'التالي' })}
                variant="secondary"
                size="sm"
                disabled={page >= totalPages || loading}
                onPress={() => void load(page + 1)}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      <AppBottomSheet
        visible={Boolean(editingRow)}
        onClose={() => setEditingRow(null)}
        title={t('reports.saved.editTitle', { defaultValue: 'تعديل التقرير المحفوظ' })}
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title={t('common.cancel', { defaultValue: 'إلغاء' })}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => setEditingRow(null)}
            />
            <AppButton
              title={t('common.save', { defaultValue: 'حفظ التعديلات' })}
              variant="primary"
              style={{ flex: 1 }}
              loading={busy}
              onPress={() => void updateSaved()}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label={`${t('reports.common.name', { defaultValue: 'اسم التقرير' })} *`}
            value={editName}
            onChangeText={setEditName}
          />
          <SwitchRow
            label={t('reports.saved.sharedLabel', { defaultValue: 'مشاركة التقرير مع الفريق' })}
            value={editShared}
            onValueChange={setEditShared}
          />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={deletingId !== null}
        title="حذف تقرير محفوظ"
        message="سيتم حذف التقرير المحفوظ من الخادم. هل تريد المتابعة؟"
        confirmLabel="حذف"
        onConfirm={() => void deleteSaved()}
        onCancel={() => setDeletingId(null)}
        loading={busy}
      />
    </ReportScreenLayout>
  );
}

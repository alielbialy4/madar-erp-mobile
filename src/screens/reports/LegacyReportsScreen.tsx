import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppScreen } from '@/components/layout';
import { AppButton, AppChip } from '@/components/ui';
import { reportsAPI } from '@/api/reports';
import { defaultReportFilters, useReport } from '@/hooks/useReport';
import type { ReportDefinition } from '@/reports/types';
import { ReportFilterSheet } from './ReportFilterSheet';
import { ReportFilterChips } from './ReportFilterChips';
import { ReportSummaryCards } from './ReportSummaryCards';
import { ReportListCards } from './ReportListCards';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { useBranchStore } from '@/store/branchStore';
import { reportRows, reportSummary } from '@/utils/reportNormalizers';
import { useColors } from '@/hooks/useColors';

type LegacyTab =
  | 'comprehensive-sales'
  | 'comprehensive-purchases'
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'employees'
  | 'payments'
  | 'profit-loss'
  | 'inventory'
  | 'comprehensive';

const TABS: { id: LegacyTab; label: string; apiMethod: keyof typeof reportsAPI }[] = [
  { id: 'comprehensive-sales', label: 'مبيعات شاملة', apiMethod: 'comprehensiveSales' },
  { id: 'comprehensive-purchases', label: 'مشتريات شاملة', apiMethod: 'comprehensivePurchases' },
  { id: 'products', label: 'المنتجات', apiMethod: 'products' },
  { id: 'customers', label: 'العملاء', apiMethod: 'customers' },
  { id: 'suppliers', label: 'الموردون', apiMethod: 'suppliers' },
  { id: 'employees', label: 'الموظفون', apiMethod: 'employees' },
  { id: 'payments', label: 'المدفوعات', apiMethod: 'payments' },
  { id: 'profit-loss', label: 'الأرباح والخسائر', apiMethod: 'profitLoss' },
  { id: 'inventory', label: 'المخزون', apiMethod: 'inventory' },
  { id: 'comprehensive', label: 'التقرير الشامل', apiMethod: 'comprehensive' },
];

const ROW_KEYS: Record<LegacyTab, string[]> = {
  'comprehensive-sales': ['sales', 'items', 'data'],
  'comprehensive-purchases': ['purchases', 'items', 'data'],
  products: ['products', 'data', 'rows'],
  customers: ['customers', 'data'],
  suppliers: ['suppliers', 'data'],
  employees: ['employees', 'data'],
  payments: ['payments', 'data'],
  'profit-loss': ['daily_data', 'lines', 'items', 'data'],
  inventory: ['products', 'items', 'data'],
  comprehensive: ['rows', 'items', 'data'],
};

function comprehensiveRows(payload: unknown): Record<string, unknown>[] {
  const s = reportSummary(payload) as Record<string, Record<string, unknown> | undefined>;
  if (!s || typeof s !== 'object') return [];
  const rows: Record<string, unknown>[] = [];
  if (s.sales) rows.push({ name: 'المبيعات', total: s.sales.total ?? 0, amount: s.sales.total_paid ?? 0, status: `${s.sales.count ?? 0} عملية` });
  if (s.refunds) rows.push({ name: 'المرتجعات', total: s.refunds.total ?? 0, amount: s.refunds.total ?? 0, status: 'مرتجع' });
  if (s.purchases) rows.push({ name: 'المشتريات', total: s.purchases.total ?? 0, amount: s.purchases.total ?? 0, status: `${s.purchases.count ?? 0} فاتورة` });
  if (s.products) rows.push({ name: 'قيمة المخزون', total: s.products.inventory_value ?? 0, amount: s.products.inventory_value ?? 0, status: `${s.products.active ?? 0} منتج` });
  if (s.customers) rows.push({ name: 'ديون العملاء', total: s.customers.total_debts ?? 0, amount: s.customers.total_debts ?? 0, status: `${s.customers.total ?? 0} عميل` });
  if (s.profit) rows.push({ name: 'صافي الربح', total: s.profit.amount ?? 0, amount: s.profit.revenue ?? 0, status: `${s.profit.margin ?? 0}%` });
  return rows;
}

function legacyDefinition(tab: LegacyTab): ReportDefinition {
  const metricsByTab: Record<LegacyTab, ReportDefinition['metrics']> = {
    'comprehensive-sales': [
      { key: 'total_sales', label: 'إجمالي المبيعات', format: 'money', tone: 'primary' },
      { key: 'total_paid', label: 'المدفوع', format: 'money', tone: 'success' },
      { key: 'total_transactions', label: 'عدد العمليات', format: 'number', tone: 'info' },
    ],
    'comprehensive-purchases': [
      { key: 'total_purchases', label: 'إجمالي المشتريات', format: 'money', tone: 'primary' },
      { key: 'total_paid', label: 'المدفوع', format: 'money', tone: 'success' },
      { key: 'total_remaining', label: 'المتبقي', format: 'money', tone: 'warning' },
    ],
    products: [
      { key: 'total_products', label: 'إجمالي المنتجات', format: 'number', tone: 'info' },
      { key: 'inventory_value', label: 'قيمة المخزون', format: 'money', tone: 'primary' },
      { key: 'low_stock_products', label: 'منخفض المخزون', format: 'number', tone: 'warning' },
    ],
    customers: [
      { key: 'total_customers', label: 'إجمالي العملاء', format: 'number', tone: 'info' },
      { key: 'total_debts', label: 'إجمالي الديون', format: 'money', tone: 'danger' },
    ],
    suppliers: [
      { key: 'total_suppliers', label: 'إجمالي الموردين', format: 'number', tone: 'info' },
      { key: 'active_suppliers', label: 'الموردون النشطون', format: 'number', tone: 'success' },
    ],
    employees: [
      { key: 'total_employees', label: 'إجمالي الموظفين', format: 'number', tone: 'info' },
      { key: 'cashier_count', label: 'الكاشيرية', format: 'number', tone: 'primary' },
      { key: 'admin_count', label: 'الإداريون', format: 'number', tone: 'warning' },
    ],
    payments: [
      { key: 'total_payments', label: 'إجمالي المدفوعات', format: 'money', tone: 'primary' },
      { key: 'cash_payments', label: 'نقدي', format: 'money', tone: 'success' },
      { key: 'total_count', label: 'العمليات', format: 'number', tone: 'info' },
    ],
    inventory: [
      { key: 'total_inventory_value', label: 'قيمة المخزون', format: 'money', tone: 'primary' },
      { key: 'low_stock_count', label: 'منخفض المخزون', format: 'number', tone: 'warning' },
    ],
    'profit-loss': [
      { key: 'revenue', label: 'صافي الإيرادات', format: 'money', tone: 'success' },
      { key: 'expenses', label: 'المصروفات', format: 'money', tone: 'danger' },
      { key: 'profit', label: 'صافي الربح', format: 'money', tone: 'primary' },
    ],
    comprehensive: [
      { key: 'sales.total', label: 'المبيعات', format: 'money', tone: 'primary' },
      { key: 'purchases.total', label: 'المشتريات', format: 'money', tone: 'warning' },
      { key: 'profit.amount', label: 'الربح', format: 'money', tone: 'success' },
    ],
  };

  const fieldsByTab: Record<LegacyTab, ReportDefinition['sections'][number]['fields']> = {
    'comprehensive-sales': [
      { key: 'invoice_number', label: 'رقم الفاتورة', format: 'text', primary: true },
      { key: 'total', label: 'المبلغ', format: 'money' },
      { key: 'paid', label: 'المدفوع', format: 'money' },
      { key: 'status', label: 'الحالة', format: 'badge' },
      { key: 'payment_type', label: 'الدفع', format: 'badge' },
      { key: 'sale_date', label: 'التاريخ', format: 'date' },
    ],
    'comprehensive-purchases': [
      { key: 'invoice_number', label: 'رقم الفاتورة', format: 'text', primary: true },
      { key: 'total', label: 'الإجمالي', format: 'money' },
      { key: 'paid', label: 'المدفوع', format: 'money' },
      { key: 'status', label: 'الحالة', format: 'badge' },
      { key: 'purchase_date', label: 'التاريخ', format: 'date' },
    ],
    products: [
      { key: 'name', label: 'المنتج', format: 'text', primary: true },
      { key: 'total_revenue', label: 'المبيعات', format: 'money' },
      { key: 'selling_price', label: 'سعر البيع', format: 'money' },
      { key: 'stock_quantity', label: 'الرصيد', format: 'number' },
      { key: 'total_sold', label: 'المباع', format: 'number' },
    ],
    customers: [
      { key: 'name', label: 'العميل', format: 'text', primary: true },
      { key: 'total_spent', label: 'إجمالي الإنفاق', format: 'money' },
      { key: 'debt', label: 'المديونية', format: 'money' },
      { key: 'total_orders', label: 'الطلبات', format: 'number' },
      { key: 'phone', label: 'الهاتف', format: 'text' },
    ],
    suppliers: [
      { key: 'name', label: 'المورد', format: 'text', primary: true },
      { key: 'purchases_total', label: 'المشتريات', format: 'money' },
      { key: 'purchases_paid', label: 'المدفوع', format: 'money' },
      { key: 'total_orders', label: 'الفواتير', format: 'number' },
      { key: 'phone', label: 'الهاتف', format: 'text' },
    ],
    employees: [
      { key: 'name', label: 'الموظف', format: 'text', primary: true },
      { key: 'total_sales', label: 'المبيعات', format: 'money' },
      { key: 'average_sale', label: 'المتوسط', format: 'money' },
      { key: 'total_transactions', label: 'العمليات', format: 'number' },
      { key: 'role', label: 'الدور', format: 'badge' },
    ],
    payments: [
      { key: 'payment_method', label: 'الطريقة', format: 'badge', primary: true },
      { key: 'amount', label: 'المبلغ', format: 'money' },
      { key: 'created_at', label: 'التاريخ', format: 'date' },
    ],
    inventory: [
      { key: 'name', label: 'المنتج', format: 'text', primary: true },
      { key: 'inventory_value', label: 'القيمة', format: 'money' },
      { key: 'stock_quantity', label: 'الكمية', format: 'number' },
    ],
    'profit-loss': [
      { key: 'date', label: 'التاريخ', format: 'text', primary: true },
      { key: 'revenue', label: 'الإيرادات', format: 'money' },
      { key: 'expenses', label: 'المصروفات', format: 'money' },
      { key: 'profit', label: 'الربح', format: 'money' },
    ],
    comprehensive: [
      { key: 'name', label: 'البند', format: 'text', primary: true },
      { key: 'total', label: 'الإجمالي', format: 'money' },
      { key: 'amount', label: 'الصافي / المحصل', format: 'money' },
      { key: 'status', label: 'التفاصيل', format: 'text' },
    ],
  };

  return {
    id: 'legacy-comprehensive',
    title: TABS.find((t) => t.id === tab)?.label ?? 'كلاسيكي',
    description: 'تقرير كلاسيكي من الويب',
    group: 'other',
    icon: 'assessment',
    webRoute: '/reports/legacy',
    permission: 'view_reports',
    apiMethod: TABS.find((t) => t.id === tab)?.apiMethod ?? 'comprehensiveSales',
    filters: ['dateRange', 'branch', 'customer', 'supplier', 'cashier', 'status', 'paymentMethod', 'perPage'],
    paginated: tab === 'products' || tab === 'customers',
    metrics: metricsByTab[tab],
    sections: [
      {
        id: 'rows',
        title: 'البيانات',
        extractRows: (p) => (tab === 'comprehensive' ? comprehensiveRows(p) : reportRows(p, ROW_KEYS[tab])),
        fields: fieldsByTab[tab],
      },
    ],
  };
}

export function LegacyReportsScreen({ navigation }: { navigation: { goBack: () => void } }) {
  const c = useColors();
  const [tab, setTab] = useState<LegacyTab>('comprehensive-sales');
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const [filters, setFilters] = useState(() => {
    const f = defaultReportFilters();
    if (viewMode === 'branch' && activeBranch?.id) f.branch_id = activeBranch.id;
    return f;
  });
  const [filterOpen, setFilterOpen] = useState(false);
  const definition = useMemo(() => legacyDefinition(tab), [tab]);
  const { payload, metrics, loading, refreshing, error, refresh, loadMore, hasMore, loadingMore } = useReport(definition, filters);

  const resolvedMetrics = useMemo(() => reportSummary(payload) as Record<string, unknown>, [payload]);
  const section = definition.sections[0];
  const rows = section?.extractRows(payload) ?? [];

  const subtitle = `${filters.from_date} — ${filters.to_date}`;

  const headerRight = (
    <Pressable onPress={() => setFilterOpen(true)} accessibilityLabel="فلاتر">
      <MaterialIcons name="filter-list" size={24} color={c.text} />
    </Pressable>
  );

  return (
    <AppScreen
      title="التقارير الكلاسيكية"
      subtitle={subtitle}
      onBack={navigation.goBack}
      headerRight={headerRight}
      refreshing={refreshing}
      onRefresh={() => void refresh()}
    >
      <ScrollChips tab={tab} onChange={setTab} />
      {loading && !payload ? <AppLoadingState /> : null}
      {error && !payload ? <AppErrorState message={error} onRetry={() => void refresh()} /> : null}
      {payload ? (
        <>
          <ReportFilterChips definition={definition} filters={filters} />
          <ReportSummaryCards definition={definition} metrics={{ ...metrics, ...resolvedMetrics }} />
          {rows.length && section ? <ReportListCards section={section} rows={rows} /> : (
            <AppEmptyState title="لا توجد بيانات لهذا التقرير في الفترة المحددة." />
          )}
          {hasMore ? (
            <AppButton title={loadingMore ? 'جاري التحميل...' : 'تحميل المزيد'} variant="secondary" disabled={loadingMore} onPress={() => void loadMore()} />
          ) : null}
        </>
      ) : null}
      <ReportFilterSheet
        visible={filterOpen}
        definition={definition}
        filters={filters}
        onClose={() => setFilterOpen(false)}
        onApply={setFilters}
      />
    </AppScreen>
  );
}

function ScrollChips({ tab, onChange }: { tab: LegacyTab; onChange: (t: LegacyTab) => void }) {
  return (
    <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md }}>
      {TABS.map((t) => (
        <AppChip key={t.id} label={t.label} active={tab === t.id} onPress={() => onChange(t.id)} />
      ))}
    </View>
  );
}

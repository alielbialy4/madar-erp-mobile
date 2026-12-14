import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { AppButton, AppInput, AppSegmentedControl, AppSelect } from '@/components/ui';
import { SwitchRow } from '@/components/forms/FormSection';
import type { ReportDefinition, ReportFilters } from '@/reports/types';
import { defaultReportFilters } from '@/hooks/useReport';
import { useReportFilterOptions } from '@/hooks/useReportFilterOptions';
import { useBranchStore } from '@/store/branchStore';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { ReportDateRangePicker } from './ReportDateRangePicker';
import { ReportBranchFilter } from './ReportBranchFilter';

const STATUS_OPTIONS_DEFAULT = [
  { value: '', label: 'الكل' },
  { value: 'pending', label: 'قيد الانتظار' },
  { value: 'completed', label: 'مكتمل' },
  { value: 'cancelled', label: 'ملغى' },
  { value: 'active', label: 'نشط' },
  { value: 'overdue', label: 'متأخر' },
];

const STATUS_OPTIONS_BY_REPORT: Record<string, { value: string; label: string }[]> = {
  'sales-refunds': [
    { value: 'completed', label: 'مكتمل' },
    { value: 'all', label: 'الكل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'sales-layaway': [
    { value: '', label: 'الكل' },
    { value: 'active', label: 'نشط' },
    { value: 'overdue', label: 'متأخر' },
    { value: 'completed', label: 'مكتمل' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'sales-by-product': [
    { value: '', label: 'المبيعات المكتملة (افتراضي)' },
    { value: 'all', label: 'الكل' },
    { value: 'completed', label: 'مكتمل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'sales-by-category': [
    { value: '', label: 'المبيعات المكتملة (افتراضي)' },
    { value: 'all', label: 'الكل' },
    { value: 'completed', label: 'مكتمل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'sales-product-detail': [
    { value: '', label: 'المبيعات المكتملة (افتراضي)' },
    { value: 'all', label: 'الكل' },
    { value: 'completed', label: 'مكتمل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'sales-category-detail': [
    { value: '', label: 'المبيعات المكتملة (افتراضي)' },
    { value: 'all', label: 'الكل' },
    { value: 'completed', label: 'مكتمل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'sales-tax': [
    { value: '', label: 'المبيعات المكتملة (افتراضي)' },
    { value: 'all', label: 'الكل' },
    { value: 'completed', label: 'مكتمل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'sales-returns-by-product': [
    { value: 'completed', label: 'مكتمل' },
    { value: 'all', label: 'الكل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'purchase-returns-by-product': [
    { value: 'completed', label: 'مكتمل' },
    { value: 'all', label: 'الكل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'sales-returns-by-category': [
    { value: 'completed', label: 'مكتمل' },
    { value: 'all', label: 'الكل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'purchase-returns-by-category': [
    { value: 'completed', label: 'مكتمل' },
    { value: 'all', label: 'الكل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'inventory-movements': [
    { value: '', label: 'الكل' },
    { value: 'completed', label: 'مكتمل' },
    { value: 'in_transit', label: 'في الطريق' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'inventory-stock-counts': [
    { value: '', label: 'الكل' },
    { value: 'draft', label: 'مسودة' },
    { value: 'posted', label: 'مرحّل' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'inventory-stock-transfers': [
    { value: '', label: 'الكل' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'in_transit', label: 'في الطريق' },
    { value: 'completed', label: 'مكتمل' },
    { value: 'rejected', label: 'مرفوض' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'suppliers-requisitions': [
    { value: '', label: 'الكل' },
    { value: 'submitted', label: 'مقدم' },
    { value: 'approved', label: 'معتمد' },
    { value: 'rejected', label: 'مرفوض' },
    { value: 'fulfilled', label: 'منجز' },
  ],
  'dining-reservations': [
    { value: '', label: 'الكل' },
    { value: 'confirmed', label: 'مؤكدة' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'completed', label: 'منجزة' },
    { value: 'cancelled', label: 'ملغاة' },
  ],
  'operations-offline-sync': [
    { value: '', label: 'الكل' },
    { value: 'success', label: 'ناجح' },
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'failed', label: 'فشل' },
  ],
  'gift-cards': [
    { value: '', label: 'الكل' },
    { value: 'active', label: 'نشطة' },
    { value: 'partially_used', label: 'مستخدمة جزئياً' },
    { value: 'used', label: 'مستخدمة بالكامل' },
    { value: 'expired', label: 'منتهية' },
    { value: 'cancelled', label: 'ملغاة' },
  ],
};

function getStatusOptions(reportId: string): { value: string; label: string }[] {
  return STATUS_OPTIONS_BY_REPORT[reportId] ?? STATUS_OPTIONS_DEFAULT;
}

const PAYMENT_OPTIONS = [
  { value: '', label: 'الكل' },
  { value: 'cash', label: 'نقدي' },
  { value: 'card', label: 'بطاقة' },
  { value: 'electronic_wallet', label: 'محفظة إلكترونية' },
  { value: 'instapay', label: 'إنستا باي' },
  { value: 'bank_transfer', label: 'تحويل بنكي' },
  { value: 'payment_gateway', label: 'بوابة دفع' },
  { value: 'wallet', label: 'محفظة العميل' },
  { value: 'credit', label: 'آجل' },
  { value: 'layaway', label: 'تقسيط' },
];

const STOCK_ADJUSTMENT_TYPE_OPTIONS = [
  { value: '', label: 'الكل' },
  { value: 'addition', label: 'إضافة' },
  { value: 'subtraction', label: 'خصم' },
];

const MOVEMENT_TYPE_OPTIONS = [
  { value: '', label: 'الكل' },
  { value: 'transfer', label: 'تحويل' },
  { value: 'adjustment', label: 'تسوية' },
];

const GROUP_BY_OPTIONS = [
  { value: '', label: 'حسب المنتج (افتراضي)' },
  { value: 'product', label: 'حسب المنتج' },
  { value: 'category', label: 'حسب التصنيف' },
  { value: 'customer', label: 'حسب العميل' },
];

const COMPARISON_MODE_OPTIONS = [
  { value: 'previous_period', label: 'الفترة السابقة المماثلة' },
  { value: 'previous_year', label: 'نفس الفترة من العام الماضي' },
  { value: 'custom', label: 'فترة مخصصة' },
];

const WALLET_TYPE_OPTIONS = [
  { value: '', label: 'الكل' },
  { value: 'deposit', label: 'إيداع' },
  { value: 'withdrawal', label: 'سحب' },
  { value: 'sale_payment', label: 'دفع بيع' },
  { value: 'refund', label: 'استرداد' },
  { value: 'adjustment', label: 'تسوية' },
];

const PER_PAGE_OPTIONS = [
  { value: '25', label: '25 صف' },
  { value: '50', label: '50 صف' },
  { value: '100', label: '100 صف' },
];

const FINANCIAL_TAB_OPTIONS = [
  { value: 'overview', label: 'نظرة عامة مالية' },
  { value: 'account-balances', label: 'أرصدة الحسابات المالية' },
  { value: 'collections-by-method', label: 'التحصيلات حسب طريقة الدفع' },
  { value: 'collections-by-account', label: 'التحصيلات حسب الحساب' },
  { value: 'refunds', label: 'المرتجعات حسب الحساب' },
  { value: 'expenses', label: 'المصروفات حسب الحساب' },
  { value: 'transfers', label: 'التحويلات بين الحسابات' },
  { value: 'cash-flow', label: 'التدفقات النقدية' },
  { value: 'liabilities', label: 'الالتزامات والذمم' },
];

const MONTH_OPTIONS = [
  { value: '', label: 'كل أشهر الفترة' },
  { value: '1', label: 'يناير (1)' },
  { value: '2', label: 'فبراير (2)' },
  { value: '3', label: 'مارس (3)' },
  { value: '4', label: 'أبريل (4)' },
  { value: '5', label: 'مايو (5)' },
  { value: '6', label: 'يونيو (6)' },
  { value: '7', label: 'يوليو (7)' },
  { value: '8', label: 'أغسطس (8)' },
  { value: '9', label: 'سبتمبر (9)' },
  { value: '10', label: 'أكتوبر (10)' },
  { value: '11', label: 'نوفمبر (11)' },
  { value: '12', label: 'ديسمبر (12)' },
];

type Props = {
  visible: boolean;
  definition: ReportDefinition;
  filters: ReportFilters;
  onClose: () => void;
  onApply: (filters: ReportFilters) => void;
};

export function ReportFilterSheet({ visible, definition, filters, onClose, onApply }: Props) {
  const [draft, setDraft] = useState(filters);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const options = useReportFilterOptions(definition.filters);

  useEffect(() => {
    if (visible) setDraft(filters);
  }, [visible, filters]);

  const patch = (partial: Partial<ReportFilters>) => setDraft((f) => ({ ...f, ...partial }));

  const apply = () => {
    const next = { ...draft };
    if (definition.filters.includes('branch') && !next.branch_id && viewMode === 'branch' && activeBranch?.id) {
      next.branch_id = activeBranch.id;
    }
    onApply(next);
    onClose();
  };

  const reset = () => {
    const base = defaultReportFilters(definition);
    if (viewMode === 'branch' && activeBranch?.id) base.branch_id = activeBranch.id;
    setDraft(base);
    onApply(base);
    onClose();
  };

  const toSelectOpts = (items: { id: string; label: string }[]) => [
    { value: '', label: 'الكل' },
    ...items.map((item) => ({ value: item.id, label: item.label })),
  ];

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="تصفية التقرير"
      subtitle={definition.title}
      size="form"
      footer={
        <View style={{ ...flexRow, gap: spacing.sm }}>
          <AppButton title="إعادة ضبط" variant="secondary" onPress={reset} style={{ flex: 1 }} />
          <AppButton title="تطبيق التصفية" variant="primary" onPress={apply} style={{ flex: 1 }} />
        </View>
      }
    >
      <View style={{ gap: spacing.md }}>
        {definition.filters.includes('financialReportTab') ? (
          <AppSelect
            label="القسم المالي"
            value={draft.financial_tab || 'account-balances'}
            options={FINANCIAL_TAB_OPTIONS}
            onChange={(financial_tab) => patch({ financial_tab: financial_tab || 'account-balances' })}
          />
        ) : null}

        {definition.filters.includes('yearMonth') ? (
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <AppInput
                label="السنة الميلادية"
                value={String(draft.year ?? new Date().getFullYear())}
                onChangeText={(v) => {
                  const yr = parseInt(v.replace(/\D/g, ''), 10);
                  if (Number.isFinite(yr) && yr >= 2000 && yr <= 2100) {
                    patch({
                      year: yr,
                      from_date: '',
                      to_date: '',
                    });
                  } else {
                    patch({ year: undefined });
                  }
                }}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppSelect
                label="الشهر"
                value={draft.month ? String(draft.month) : ''}
                options={MONTH_OPTIONS}
                onChange={(v) => {
                  const yr = draft.year ?? new Date().getFullYear();
                  const moNum = v ? Number(v) : undefined;
                  patch({
                    year: yr,
                    month: moNum,
                    from_date: '',
                    to_date: '',
                  });
                }}
              />
            </View>
          </View>
        ) : null}

        {definition.filters.includes('dateRange') ? (
          <ReportDateRangePicker
            title="الفترة الزمنية"
            fromDate={draft.from_date}
            toDate={draft.to_date}
            onChangeFrom={(v) => patch({ from_date: v })}
            onChangeTo={(v) => patch({ to_date: v })}
            onApplyRange={(from_date, to_date) => patch({ from_date, to_date })}
          />
        ) : null}

        {definition.filters.includes('branch') ? (
          <ReportBranchFilter branchId={draft.branch_id} onChange={(branch_id) => patch({ branch_id })} />
        ) : null}

        {definition.filters.includes('warehouse') ? (
          <AppSelect
            label="المستودع"
            value={draft.warehouse_id}
            options={toSelectOpts(options.warehouses)}
            onChange={(warehouse_id) => patch({ warehouse_id })}
          />
        ) : null}

        {definition.filters.includes('category') ? (
          <AppSelect
            label="التصنيف"
            value={draft.category_id}
            options={toSelectOpts(options.categories)}
            onChange={(category_id) => patch({ category_id })}
          />
        ) : null}

        {definition.filters.includes('expenseCategory') ? (
          <AppSelect
            label="تصنيف المصروفات"
            value={draft.expense_category_id ?? ''}
            options={toSelectOpts(options.expenseCategories)}
            onChange={(expense_category_id) => patch({ expense_category_id })}
          />
        ) : null}

        {definition.filters.includes('groupBy') ? (
          <AppSelect
            label="تجميع البيانات حسب"
            value={draft.group_by ?? ''}
            options={GROUP_BY_OPTIONS}
            onChange={(group_by) => patch({ group_by: (group_by as ReportFilters['group_by']) || '' })}
          />
        ) : null}

        {definition.filters.includes('shiftId') ? (
          <AppInput
            label="معرّف الوردية (Shift ID)"
            value={draft.shift_id ?? ''}
            onChangeText={(shift_id) => patch({ shift_id })}
            placeholder="UUID أو رقم الوردية"
          />
        ) : null}

        {definition.filters.includes('product') ? (
          <>
            {options.products.length ? (
              <AppSelect
                label="المنتج"
                value={draft.product_id}
                options={toSelectOpts(options.products)}
                onChange={(product_id) => patch({ product_id })}
              />
            ) : null}
            <AppInput
              label="معرف المنتج"
              value={draft.product_id}
              onChangeText={(product_id) => patch({ product_id })}
              placeholder="رقم المنتج"
              keyboardType="number-pad"
            />
          </>
        ) : null}

        {definition.filters.includes('customer') ? (
          <AppSelect
            label="العميل"
            value={draft.customer_id}
            options={toSelectOpts(options.customers)}
            onChange={(customer_id) => patch({ customer_id })}
          />
        ) : null}

        {definition.filters.includes('supplier') ? (
          <AppSelect
            label="المورد"
            value={draft.supplier_id}
            options={toSelectOpts(options.suppliers)}
            onChange={(supplier_id) => patch({ supplier_id })}
          />
        ) : null}

        {definition.filters.includes('cashier') ? (
          <AppSelect
            label="الكاشير"
            value={draft.cashier_id}
            options={toSelectOpts(options.cashiers)}
            onChange={(cashier_id) => patch({ cashier_id })}
          />
        ) : null}

        {definition.filters.includes('driver') ? (
          <AppSelect
            label="السائق"
            value={draft.driver_id ?? ''}
            options={toSelectOpts(options.drivers)}
            onChange={(driver_id) => patch({ driver_id })}
          />
        ) : null}

        {definition.filters.includes('search') ? (
          <AppInput
            label="بحث"
            value={draft.search}
            onChangeText={(search) => patch({ search })}
            placeholder={definition.searchPlaceholder ?? 'اسم أو باركود'}
          />
        ) : null}

        {definition.filters.includes('couponCode') ? (
          <AppInput
            label="كود الكوبون"
            value={draft.coupon_code}
            onChangeText={(coupon_code) => patch({ coupon_code })}
          />
        ) : null}

        {definition.filters.includes('status') ? (
          <AppSelect
            label="الحالة"
            value={draft.status}
            options={getStatusOptions(definition.id)}
            onChange={(status) => patch({ status })}
          />
        ) : null}

        {definition.filters.includes('paymentMethod') ? (
          <AppSelect
            label="طريقة الدفع"
            value={draft.payment_method}
            options={PAYMENT_OPTIONS}
            onChange={(payment_method) => patch({ payment_method })}
          />
        ) : null}

        {definition.filters.includes('movementType') ? (
          <AppSelect
            label="نوع الحركة"
            value={draft.type}
            options={MOVEMENT_TYPE_OPTIONS}
            onChange={(type) => patch({ type })}
          />
        ) : null}

        {definition.filters.includes('type') ? (
          <AppSelect
            label="النوع"
            value={draft.type}
            options={definition.id === 'customers-wallet' ? WALLET_TYPE_OPTIONS : STOCK_ADJUSTMENT_TYPE_OPTIONS}
            onChange={(type) => patch({ type })}
          />
        ) : null}

        {definition.filters.includes('expiryOptions') ? (
          <>
            <AppInput
              label="أيام قبل الانتهاء"
              value={String(draft.days_threshold)}
              onChangeText={(v) => patch({ days_threshold: Number(v) || 30 })}
              keyboardType="number-pad"
            />
            <SwitchRow
              label="المنتجات المنتهية الصلاحية فقط"
              value={Boolean(draft.expired_only)}
              onValueChange={(v) => patch({ expired_only: v, near_expiry_only: v ? false : draft.near_expiry_only })}
            />
            <SwitchRow
              label="المنتجات قريبة الانتهاء فقط"
              value={Boolean(draft.near_expiry_only)}
              onValueChange={(v) => patch({ near_expiry_only: v, expired_only: v ? false : draft.expired_only })}
            />
          </>
        ) : null}

        {definition.filters.includes('overdueOnly') ? (
          <SwitchRow
            label="الخطط المتأخرة فقط"
            value={Boolean(draft.overdue_only)}
            onValueChange={(v) => patch({ overdue_only: v })}
          />
        ) : null}

        {definition.filters.includes('includeUnsold') ? (
          <SwitchRow
            label="إظهار الأصناف غير المباعة في الكتالوج"
            value={draft.include_unsold !== false}
            onValueChange={(include_unsold) => patch({ include_unsold })}
          />
        ) : null}

        {definition.filters.includes('includeEmptyCategories') ? (
          <SwitchRow
            label="إظهار التصنيفات بدون مبيعات"
            value={draft.include_empty_categories !== false}
            onValueChange={(include_empty_categories) => patch({ include_empty_categories })}
          />
        ) : null}

        {definition.filters.includes('rollup') ? (
          <SwitchRow
            label="تجميع موازنات الفروع الفرعية (Rollup)"
            value={Boolean(draft.rollup)}
            onValueChange={(rollup) => patch({ rollup })}
          />
        ) : null}

        {definition.filters.includes('comparison') ? (
          <>
            <SwitchRow
              label="مقارنة مع فترة سابقة"
              value={Boolean(draft.include_comparison)}
              onValueChange={(include_comparison) => patch({ include_comparison })}
            />
            {draft.include_comparison ? (
              <>
                <AppSelect
                  label="نوع المقارنة"
                  value={draft.comparison_mode ?? 'previous_period'}
                  options={COMPARISON_MODE_OPTIONS}
                  onChange={(comparison_mode) =>
                    patch({ comparison_mode: (comparison_mode as ReportFilters['comparison_mode']) || 'previous_period' })
                  }
                />
                {draft.comparison_mode === 'custom' ? (
                  <ReportDateRangePicker
                    title="فترة المقارنة المخصصة"
                    fromDate={draft.compare_from_date ?? ''}
                    toDate={draft.compare_to_date ?? ''}
                    onChangeFrom={(compare_from_date) => patch({ compare_from_date })}
                    onChangeTo={(compare_to_date) => patch({ compare_to_date })}
                    onApplyRange={(compare_from_date, compare_to_date) =>
                      patch({ compare_from_date, compare_to_date })
                    }
                  />
                ) : null}
              </>
            ) : null}
          </>
        ) : null}

        {definition.filters.includes('perPage') ? (
          <AppSegmentedControl
            options={PER_PAGE_OPTIONS}
            value={String(draft.per_page)}
            onChange={(n) => patch({ per_page: Number(n) })}
          />
        ) : null}
      </View>
    </AppBottomSheet>
  );
}

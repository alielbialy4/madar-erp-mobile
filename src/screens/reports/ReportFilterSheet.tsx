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
  'inventory-stock-counts': [
    { value: '', label: 'الكل' },
    { value: 'draft', label: 'مسودة' },
    { value: 'posted', label: 'مرحّل' },
    { value: 'cancelled', label: 'ملغي' },
  ],
  'inventory-stock-transfers': [
    { value: '', label: 'الكل' },
    { value: 'in_transit', label: 'في الطريق' },
    { value: 'completed', label: 'مكتمل' },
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
  { value: 'all', label: 'الكل (موحّد)' },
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
    const base = defaultReportFilters();
    if (definition.id === 'budget-vs-actual') {
      const now = new Date();
      const yr = now.getFullYear();
      const mo = String(now.getMonth() + 1).padStart(2, '0');
      const dy = String(now.getDate()).padStart(2, '0');
      base.from_date = `${yr}-${mo}-01`;
      base.to_date = `${yr}-${mo}-${dy}`;
      base.year = yr;
      base.month = now.getMonth() + 1;
    }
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
          <AppButton title="إعادة ضبط" variant="outline" onPress={reset} style={{ flex: 1 }} />
          <AppButton title="تطبيق التصفية" onPress={apply} style={{ flex: 1 }} />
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
                    const mo = draft.month ? String(draft.month).padStart(2, '0') : '01';
                    const lastDay = draft.month
                      ? new Date(yr, draft.month, 0).getDate()
                      : 31;
                    const endMo = draft.month ? mo : '12';
                    patch({
                      year: yr,
                      from_date: `${yr}-${mo}-01`,
                      to_date: `${yr}-${endMo}-${String(lastDay).padStart(2, '0')}`,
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
                  if (moNum) {
                    const mo = String(moNum).padStart(2, '0');
                    const lastDay = new Date(yr, moNum, 0).getDate();
                    patch({
                      year: yr,
                      month: moNum,
                      from_date: `${yr}-${mo}-01`,
                      to_date: `${yr}-${mo}-${String(lastDay).padStart(2, '0')}`,
                    });
                  } else {
                    patch({
                      year: yr,
                      month: undefined,
                      from_date: `${yr}-01-01`,
                      to_date: `${yr}-12-31`,
                    });
                  }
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

        {definition.filters.includes('search') ? (
          <AppInput
            label="بحث"
            value={draft.search}
            onChangeText={(search) => patch({ search })}
            placeholder="اسم أو باركود"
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

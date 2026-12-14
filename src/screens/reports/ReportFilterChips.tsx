import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppIcon } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import type { ReportDefinition, ReportFilters } from '@/reports/types';
import { useBranchStore } from '@/store/branchStore';
import { useLocaleStore } from '@/store/localeStore';
import { useReportFilterOptions } from '@/hooks/useReportFilterOptions';
import { calendarDateText } from '@/utils/format';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';

const STATUS_LABELS: Record<string, string> = {
  pending: 'قيد الانتظار',
  completed: 'مكتمل',
  cancelled: 'ملغي',
  active: 'نشط',
  overdue: 'متأخر',
  draft: 'مسودة',
  posted: 'مرحّل',
  in_transit: 'في الطريق',
  submitted: 'مقدم',
  approved: 'معتمد',
  rejected: 'مرفوض',
  fulfilled: 'منجز',
  confirmed: 'مؤكدة',
  success: 'ناجح',
  failed: 'فشل',
};
const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'نقدي',
  card: 'بطاقة',
  wallet: 'محفظة',
  electronic_wallet: 'محفظة إلكترونية',
  instapay: 'إنستا باي',
  credit: 'آجل',
  layaway: 'تقسيط',
  bank: 'تحويل بنكي',
  bank_transfer: 'تحويل بنكي',
};
const TYPE_LABELS: Record<string, string> = {
  addition: 'إضافة',
  subtraction: 'خصم',
  deposit: 'إيداع',
  withdrawal: 'سحب',
  sale_payment: 'دفع بيع',
  refund: 'استرداد',
  adjustment: 'تسوية',
};

function labelFor(options: { id: string; label: string }[], id: string): string {
  return options.find((option) => option.id === id)?.label ?? id;
}

export function ReportFilterChips({ definition, filters }: { definition: ReportDefinition; filters: ReportFilters }) {
  const c = useColors();
  const language = useLocaleStore((state) => state.language);
  const branches = useBranchStore((state) => state.branches);
  const options = useReportFilterOptions(definition.filters);
  const summaries: { label: string; icon: string }[] = [];

  if (definition.filters.includes('dateRange') && filters.from_date && filters.to_date) {
    const fromFormatted = calendarDateText(filters.from_date);
    const toFormatted = calendarDateText(filters.to_date);
    summaries.push({
      label:
        language === 'fr'
          ? `Du ${fromFormatted} au ${toFormatted}`
          : language === 'en'
            ? `${fromFormatted} → ${toFormatted}`
            : `من ${fromFormatted} إلى ${toFormatted}`,
      icon: 'date-range',
    });
  }
  if (definition.filters.includes('branch') && filters.branch_id) {
    const branchName = branches.find((branch) => branch.id === filters.branch_id)?.name ?? filters.branch_id;
    summaries.push({ label: `\u2068${branchName}\u2069`, icon: 'store' });
  }
  if (filters.warehouse_id) summaries.push({ label: labelFor(options.warehouses, filters.warehouse_id), icon: 'warehouse' });
  if (filters.category_id) summaries.push({ label: labelFor(options.categories, filters.category_id), icon: 'category' });
  if (filters.expense_category_id) summaries.push({ label: labelFor(options.expenseCategories, filters.expense_category_id), icon: 'category' });
  if (filters.shift_id) {
    summaries.push({
      label: `${language === 'fr' ? 'Service' : language === 'en' ? 'Shift' : 'وردية'}: \u2066${filters.shift_id}\u2069`,
      icon: 'schedule',
    });
  }
  if (filters.include_comparison) summaries.push({ label: 'مقارنة فترة سابقة', icon: 'compare-arrows' });
  if (filters.rollup) summaries.push({ label: 'تجميع الفروع', icon: 'account-tree' });
  if (definition.filters.includes('includeUnsold') && filters.include_unsold === false) summaries.push({ label: 'المباع فقط', icon: 'filter-alt' });
  if (definition.filters.includes('includeEmptyCategories') && filters.include_empty_categories === false) summaries.push({ label: 'تصنيفات ذات مبيعات فقط', icon: 'filter-alt' });
  if (filters.product_id) summaries.push({ label: labelFor(options.products, filters.product_id) || filters.product_id, icon: 'inventory-2' });
  if (filters.customer_id) summaries.push({ label: labelFor(options.customers, filters.customer_id), icon: 'person' });
  if (filters.supplier_id) summaries.push({ label: labelFor(options.suppliers, filters.supplier_id), icon: 'local-shipping' });
  if (filters.cashier_id) summaries.push({ label: labelFor(options.cashiers, filters.cashier_id), icon: 'badge' });
  if (filters.driver_id) summaries.push({ label: labelFor(options.drivers, filters.driver_id), icon: 'local-shipping' });
  if (filters.search) summaries.push({ label: filters.search, icon: 'search' });
  if (filters.coupon_code) summaries.push({ label: `\u2066${filters.coupon_code}\u2069`, icon: 'confirmation-number' });
  if (filters.status) summaries.push({ label: STATUS_LABELS[filters.status] ?? filters.status, icon: 'flag' });
  if (filters.payment_method) summaries.push({ label: PAYMENT_METHOD_LABELS[filters.payment_method] ?? filters.payment_method, icon: 'payments' });
  if (filters.type) summaries.push({ label: TYPE_LABELS[filters.type] ?? filters.type, icon: 'tune' });
  if (filters.expired_only) summaries.push({ label: 'منتهي فقط', icon: 'event-busy' });
  if (filters.near_expiry_only) summaries.push({ label: 'قريب الانتهاء', icon: 'schedule' });
  if (definition.paginated && filters.per_page) {
    summaries.push({
      label:
        language === 'fr'
          ? `${filters.per_page} / page`
          : language === 'en'
            ? `${filters.per_page} / page`
            : `\u2066${filters.per_page}\u2069 نتيجة / صفحة`,
      icon: 'view-list',
    });
  }
  if (!summaries.length) return null;

  return (
    <View style={styles.wrap}>
      {summaries.map((summary) => (
        <View
          key={`${summary.icon}-${summary.label}`}
          style={[styles.item, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}
        >
          <AppIcon name={summary.icon} size={14} color={c.accent} weight="duotone" />
          <AppText style={[styles.label, { color: c.text }]} numberOfLines={1}>
            {summary.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs + 2, paddingVertical: 2 },
  item: {
    ...flexRow,
    minHeight: 32,
    maxWidth: '100%',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  label: { ...textStart, flexShrink: 1, fontFamily: fonts.medium, fontSize: typography.caption },
});

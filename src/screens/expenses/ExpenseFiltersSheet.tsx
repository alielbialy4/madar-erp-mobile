import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppAmountInput, AppButton, AppSelect } from '@/components/ui';
import { ReportDateRangePicker } from '@/screens/reports/ReportDateRangePicker';
import type { Branch } from '@/types/api';
import type { ExpenseCategory } from '@/types/expenses';
import { spacing } from '@/constants/spacing';

export type ExpenseListFilters = {
  expense_category_id: string;
  branch_id: string;
  vault_id: string;
  shift_id: string;
  user_id: string;
  from_date: string;
  to_date: string;
  status: string;
  cash_source: string;
  min_amount: string;
  max_amount: string;
  sort_option: string;
};

export const EMPTY_EXPENSE_FILTERS: ExpenseListFilters = {
  expense_category_id: '',
  branch_id: '',
  vault_id: '',
  shift_id: '',
  user_id: '',
  from_date: '',
  to_date: '',
  status: '',
  cash_source: '',
  min_amount: '',
  max_amount: '',
  sort_option: 'expense_date:desc',
};

export function countExpenseFilters(filters: ExpenseListFilters): number {
  return Object.entries(filters).filter(([key, value]) =>
    key === 'sort_option' ? value !== '' && value !== 'expense_date:desc' : value !== '',
  ).length;
}

type Option = { label: string; value: string };

type Props = {
  visible: boolean;
  filters: ExpenseListFilters;
  categories: ExpenseCategory[];
  branches: Branch[];
  vaultOptions?: Option[];
  shiftOptions?: Option[];
  userOptions?: Option[];
  showBranch: boolean;
  onClose: () => void;
  onApply: (filters: ExpenseListFilters) => void;
};

const SORT_OPTIONS: Option[] = [
  { label: 'تاريخ المصروف (الأحدث)', value: 'expense_date:desc' },
  { label: 'تاريخ المصروف (الأقدم)', value: 'expense_date:asc' },
  { label: 'الأعلى مبلغاً', value: 'amount:desc' },
  { label: 'الأقل مبلغاً', value: 'amount:asc' },
  { label: 'تاريخ الإنشاء (الأحدث)', value: 'created_at:desc' },
];

export function ExpenseFiltersSheet({
  visible,
  filters,
  categories,
  branches,
  vaultOptions = [],
  shiftOptions = [],
  userOptions = [],
  showBranch,
  onClose,
  onApply,
}: Props) {
  const [draft, setDraft] = useState(filters);

  useEffect(() => {
    if (visible) setDraft(filters);
  }, [filters, visible]);

  const patch = (next: Partial<ExpenseListFilters>) => setDraft((current) => ({ ...current, ...next }));

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="تصفية المصروفات"
      subtitle="حدّد الفترة والتصنيف والحالة ومصدر الصرف"
      size="form"
      footer={(
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <AppButton
            title="مسح"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => setDraft({ ...EMPTY_EXPENSE_FILTERS })}
          />
          <AppButton
            title="تطبيق الفلاتر"
            style={{ flex: 2 }}
            onPress={() => {
              onApply(draft);
              onClose();
            }}
          />
        </View>
      )}
    >
      <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
        <ReportDateRangePicker
          fromDate={draft.from_date}
          toDate={draft.to_date}
          onChangeFrom={(from_date) => patch({ from_date })}
          onChangeTo={(to_date) => patch({ to_date })}
          onApplyRange={(from_date, to_date) => patch({ from_date, to_date })}
        />
        {showBranch ? (
          <AppSelect
            label="الفرع"
            value={draft.branch_id}
            options={[
              { label: 'كل الفروع والمصروفات العامة', value: '' },
              ...branches.map((branch) => ({ label: branch.name, value: branch.id })),
            ]}
            onChange={(branch_id) => patch({ branch_id })}
          />
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <View style={{ flex: 1, minWidth: 210 }}>
            <AppSelect
              label="التصنيف"
              value={draft.expense_category_id}
              options={[
                { label: 'كل التصنيفات', value: '' },
                ...categories.map((category) => ({ label: category.name, value: String(category.id) })),
              ]}
              onChange={(expense_category_id) => patch({ expense_category_id })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 210 }}>
            <AppSelect
              label="الحالة المالية"
              value={draft.status}
              options={[
                { label: 'كل الحالات', value: '' },
                { label: 'غير مدفوع', value: 'pending' },
                { label: 'مدفوع جزئياً', value: 'partially_paid' },
                { label: 'مدفوع', value: 'paid' },
                { label: 'ملغي', value: 'cancelled' },
              ]}
              onChange={(status) => patch({ status })}
            />
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <View style={{ flex: 1, minWidth: 210 }}>
            <AppSelect
              label="مصدر الصرف"
              value={draft.cash_source}
              options={[
                { label: 'كل المصادر', value: '' },
                { label: 'درج الوردية', value: 'drawer' },
                { label: 'حساب مالي / خزنة', value: 'vault' },
              ]}
              onChange={(cash_source) => patch({ cash_source })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 210 }}>
            <AppSelect
              label="الخزنة"
              value={draft.vault_id}
              options={[{ label: 'الكل', value: '' }, ...vaultOptions]}
              onChange={(vault_id) => patch({ vault_id })}
            />
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <View style={{ flex: 1, minWidth: 210 }}>
            <AppSelect
              label="الوردية"
              value={draft.shift_id}
              options={[{ label: 'الكل', value: '' }, ...shiftOptions]}
              onChange={(shift_id) => patch({ shift_id })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 210 }}>
            <AppSelect
              label="المستخدم"
              value={draft.user_id}
              options={[{ label: 'الكل', value: '' }, ...userOptions]}
              onChange={(user_id) => patch({ user_id })}
            />
          </View>
        </View>
        <AppSelect
          label="الترتيب"
          value={draft.sort_option || 'expense_date:desc'}
          options={SORT_OPTIONS}
          onChange={(sort_option) => patch({ sort_option: sort_option || 'expense_date:desc' })}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <AppAmountInput
              label="أقل مبلغ"
              value={draft.min_amount}
              onChangeText={(min_amount) => patch({ min_amount })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AppAmountInput
              label="أعلى مبلغ"
              value={draft.max_amount}
              onChangeText={(max_amount) => patch({ max_amount })}
            />
          </View>
        </View>
      </View>
    </AppBottomSheet>
  );
}

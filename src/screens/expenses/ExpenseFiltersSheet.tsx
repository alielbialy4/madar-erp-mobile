import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppAmountInput, AppButton, AppSelect } from '@/components/ui';
import { ReportDateRangePicker } from '@/screens/reports/ReportDateRangePicker';
import type { Branch } from '@/types/api';
import type { ExpenseCategory } from '@/types/expenses';
import {
  EMPTY_EXPENSE_FILTERS,
  type ExpenseListFilters,
} from '@/utils/expenseListFilters';
import { spacing } from '@/constants/spacing';

export type { ExpenseListFilters };
export { EMPTY_EXPENSE_FILTERS, countExpenseFilters } from '@/utils/expenseListFilters';

export type ExpenseFilterOption = { label: string; value: string };

type Props = {
  visible: boolean;
  filters: ExpenseListFilters;
  categories: ExpenseCategory[];
  branches: Branch[];
  vaults: ExpenseFilterOption[];
  shifts: ExpenseFilterOption[];
  users: ExpenseFilterOption[];
  showBranch: boolean;
  onClose: () => void;
  onApply: (filters: ExpenseListFilters) => void;
};

export function ExpenseFiltersSheet({
  visible,
  filters,
  categories,
  branches,
  vaults,
  shifts,
  users,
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
    <AppBottomSheet visible={visible} onClose={onClose} title="تصفية المصروفات" size="form">
      <View style={{ gap: spacing.lg, paddingBottom: spacing.md }}>
        <ReportDateRangePicker
          fromDate={draft.from_date}
          toDate={draft.to_date}
          onChangeFrom={(from_date) => patch({ from_date })}
          onChangeTo={(to_date) => patch({ to_date })}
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
        <AppSelect
          label="التصنيف"
          value={draft.expense_category_id}
          options={[
            { label: 'كل التصنيفات', value: '' },
            ...categories.map((category) => ({ label: category.name, value: String(category.id) })),
          ]}
          onChange={(expense_category_id) => patch({ expense_category_id })}
        />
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
        <AppSelect
          label="الخزنة"
          value={draft.vault_id}
          options={[{ label: 'كل الخزن', value: '' }, ...vaults]}
          onChange={(vault_id) => patch({ vault_id })}
        />
        <AppSelect
          label="الوردية"
          value={draft.shift_id}
          options={[{ label: 'كل الورديات', value: '' }, ...shifts]}
          onChange={(shift_id) => patch({ shift_id })}
        />
        <AppSelect
          label="المستخدم"
          value={draft.user_id}
          options={[{ label: 'كل المستخدمين', value: '' }, ...users]}
          onChange={(user_id) => patch({ user_id })}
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
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <AppButton
            title="تطبيق الفلاتر"
            style={{ flex: 1 }}
            onPress={() => {
              onApply(draft);
              onClose();
            }}
          />
          <AppButton
            title="مسح"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => setDraft({ ...EMPTY_EXPENSE_FILTERS })}
          />
        </View>
      </View>
    </AppBottomSheet>
  );
}

import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { SwitchRow } from '@/components/forms/FormSection';
import { AppButton, AppChip, AppSelect, AppText } from '@/components/ui';
import { ReportDateRangePicker } from '@/screens/reports/ReportDateRangePicker';
import { ReportBranchFilter } from '@/screens/reports/ReportBranchFilter';
import { dateDaysAgoLocal, todayLocalDateString } from '@/utils/dateLocal';
import { spacing } from '@/constants/spacing';
import { textStart } from '@/constants/layout';
import type { ShiftFilterUser } from '@/types/shifts';

export type ShiftListFilters = {
  from_date: string;
  to_date: string;
  status: 'all' | 'open' | 'closed';
  branch_id: string;
  user_id: string;
  mode: 'all' | 'legacy_shared_drawer' | 'multi_register';
  has_variance: boolean;
  sort_option: string;
};

export function createDefaultShiftFilters(): ShiftListFilters {
  return {
    from_date: dateDaysAgoLocal(30),
    to_date: todayLocalDateString(),
    status: 'all',
    branch_id: '',
    user_id: '',
    mode: 'all',
    has_variance: false,
    sort_option: 'opened_at:desc',
  };
}

export function countActiveShiftFilters(filters: ShiftListFilters, defaults: ShiftListFilters): number {
  let count = 0;
  if (filters.from_date !== defaults.from_date || filters.to_date !== defaults.to_date) count += 1;
  if (filters.status !== 'all') count += 1;
  if (filters.branch_id) count += 1;
  if (filters.user_id) count += 1;
  if (filters.mode !== 'all') count += 1;
  if (filters.has_variance) count += 1;
  if (filters.sort_option && filters.sort_option !== 'opened_at:desc') count += 1;
  return count;
}

type Props = {
  visible: boolean;
  filters: ShiftListFilters;
  filterUsers: ShiftFilterUser[];
  showBranchFilter: boolean;
  onClose: () => void;
  onApply: (filters: ShiftListFilters) => void;
};

const STATUS_OPTIONS: { value: ShiftListFilters['status']; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'open', label: 'مفتوحة' },
  { value: 'closed', label: 'مغلقة' },
];

const MODE_OPTIONS: { value: ShiftListFilters['mode']; label: string }[] = [
  { value: 'all', label: 'كل الأنماط' },
  { value: 'legacy_shared_drawer', label: 'درج مشترك' },
  { value: 'multi_register', label: 'أدراج متعددة' },
];

const SORT_OPTIONS = [
  { label: 'وقت الافتتاح (الأحدث)', value: 'opened_at:desc' },
  { label: 'وقت الافتتاح (الأقدم)', value: 'opened_at:asc' },
  { label: 'نقدية الافتتاح (الأعلى)', value: 'starting_cash:desc' },
  { label: 'نقدية الافتتاح (الأقل)', value: 'starting_cash:asc' },
];

export function ShiftFilterSheet({ visible, filters, filterUsers, showBranchFilter, onClose, onApply }: Props) {
  const [draft, setDraft] = useState(filters);

  useEffect(() => {
    if (visible) setDraft(filters);
  }, [visible, filters]);

  const patch = (partial: Partial<ShiftListFilters>) => setDraft((f) => ({ ...f, ...partial }));

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="تصفية الورديات"
      size="form"
      footer={(
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <AppButton
            title="إعادة"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => {
              const reset = createDefaultShiftFilters();
              setDraft(reset);
            }}
          />
          <AppButton title="تطبيق" style={{ flex: 2 }} onPress={() => { onApply(draft); onClose(); }} />
        </View>
      )}
    >
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xs }}>
        <ReportDateRangePicker
          fromDate={draft.from_date}
          toDate={draft.to_date}
          onChangeFrom={(v) => patch({ from_date: v })}
          onChangeTo={(v) => patch({ to_date: v })}
          onApplyRange={(from_date, to_date) => patch({ from_date, to_date })}
        />

        <View style={{ gap: spacing.sm }}>
          <AppText style={{ ...textStart, fontWeight: '700' }}>الحالة</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {STATUS_OPTIONS.map((opt) => (
              <AppChip
                key={opt.value}
                label={opt.label}
                active={draft.status === opt.value}
                onPress={() => patch({ status: opt.value })}
              />
            ))}
          </View>
        </View>

        <AppSelect
          label="نمط الدرج"
          value={draft.mode}
          options={MODE_OPTIONS}
          onChange={(v) => patch({ mode: (v as ShiftListFilters['mode']) || 'all' })}
        />

        <SwitchRow
          label="ورديات بها فروقات نقدية فقط"
          value={draft.has_variance}
          onValueChange={(has_variance) => patch({ has_variance })}
        />

        {showBranchFilter ? (
          <ReportBranchFilter branchId={draft.branch_id} onChange={(branch_id) => patch({ branch_id })} />
        ) : null}

        <AppSelect
          label="الكاشير"
          value={draft.user_id || null}
          options={[
            { label: 'جميع الكاشيرات', value: '' },
            ...filterUsers.map((u) => ({ label: u.name, value: String(u.id) })),
          ]}
          onChange={(v) => patch({ user_id: v ?? '' })}
        />

        <AppSelect
          label="الترتيب"
          value={draft.sort_option || 'opened_at:desc'}
          options={SORT_OPTIONS}
          onChange={(sort_option) => patch({ sort_option: sort_option || 'opened_at:desc' })}
        />
      </View>
    </AppBottomSheet>
  );
}

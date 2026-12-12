import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { CategoryListFilters, CategoryStatusFilter } from '@/constants/categoriesLayout';
import { AppChip, AppSelect } from '@/components/ui';
import { Text } from '@/components/ui/AppText';
import { numberText } from '@/utils/format';

type Props = {
  filters: CategoryListFilters;
  onChange: (next: CategoryListFilters) => void;
  resultCount: number;
  layout?: 'inline' | 'sidebar';
  showResultCount?: boolean;
};

const STATUS_PILLS: { key: CategoryStatusFilter; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'active', label: 'نشط' },
  { key: 'inactive', label: 'غير نشط' },
];

const SORT_OPTIONS = [
  { label: 'الترتيب المخصص (POS)', value: 'sort_order:asc' },
  { label: 'الاسم (أ - ي)', value: 'name:asc' },
  { label: 'الاسم (ي - أ)', value: 'name:desc' },
  { label: 'الأكثر منتجات', value: 'products_count:desc' },
  { label: 'الأقل منتجات', value: 'products_count:asc' },
];

export function CategoryFiltersPanel({
  filters,
  onChange,
  resultCount,
  showResultCount = true,
}: Props) {
  const c = useColors();

  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.group}>
        <Text style={[styles.groupLabel, { color: c.textSecondary }]}>حالة التصنيف</Text>
        <View style={styles.chipRow}>
          {STATUS_PILLS.map((p) => (
            <AppChip
              key={p.key}
              label={p.label}
              active={filters.status === p.key}
              onPress={() => onChange({ ...filters, status: p.key })}
            />
          ))}
        </View>
      </View>

      <AppSelect
        label="الترتيب"
        value={filters.sort_option ?? 'sort_order:asc'}
        options={SORT_OPTIONS}
        onChange={(sort_option) => onChange({ ...filters, sort_option: sort_option || 'sort_order:asc' })}
      />

      {showResultCount ? (
        <View
          style={[
            styles.countBanner,
            { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
          ]}
        >
          <Text style={[styles.countText, { color: c.primary }]}>
            {`عدد النتائج الحالية: ${numberText(resultCount)} تصنيف`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: spacing.xs,
  },
  groupLabel: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.small,
  },
  chipRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  countBanner: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  countText: {
    fontFamily: fonts.bold,
    fontSize: typography.small,
  },
});

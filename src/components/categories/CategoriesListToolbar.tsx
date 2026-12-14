import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppButton, AppChip, AppSearchField } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { numberText } from '@/utils/format';
import {
  EMPTY_CATEGORY_FILTERS,
  countActiveCategoryFilters,
  type CategoryListFilters,
} from '@/constants/categoriesLayout';

type Props = {
  query: string;
  onQueryChange: (value: string) => void;
  filters: CategoryListFilters;
  onFiltersChange: (next: CategoryListFilters) => void;
  onOpenFilters?: () => void;
  canManage?: boolean;
  onAdd?: () => void;
  searchPlaceholder?: string;
};

export function CategoriesListToolbar({
  query,
  onQueryChange,
  filters,
  onFiltersChange,
  onOpenFilters,
  searchPlaceholder = 'بحث باسم التصنيف...',
}: Props) {
  const { width } = useWindowDimensions();
  const tablet = width >= 900;
  const activeCount = countActiveCategoryFilters(filters);

  const clearAll = () => {
    onQueryChange('');
    onFiltersChange({ ...EMPTY_CATEGORY_FILTERS });
  };

  return (
    <MadarSurface style={styles.commandCard}>
      <View style={tablet ? styles.rowTablet : styles.rowPhone}>
        <View style={tablet ? styles.searchTablet : styles.searchPhone}>
          <AppSearchField value={query} onChangeText={onQueryChange} placeholder={searchPlaceholder} compact />
        </View>

        <View style={styles.chipsCluster}>
          <AppChip
            label="الكل"
            active={filters.status === 'all'}
            onPress={() => onFiltersChange({ ...filters, status: 'all' })}
          />
          <AppChip
            label="نشط"
            active={filters.status === 'active'}
            onPress={() => onFiltersChange({ ...filters, status: 'active' })}
          />
          <AppChip
            label="غير نشط"
            active={filters.status === 'inactive'}
            onPress={() => onFiltersChange({ ...filters, status: 'inactive' })}
          />
          {onOpenFilters ? (
            <AppButton
              title={activeCount > 0 ? `الترتيب والفلاتر (${numberText(activeCount)})` : 'الترتيب والفلاتر'}
              size="sm"
              leftIcon="filter-list"
              variant={activeCount > 0 ? 'primary' : 'secondary'}
              onPress={onOpenFilters}
            />
          ) : null}
          {activeCount > 0 || query.trim() ? (
            <AppButton title="مسح" size="sm" variant="ghost" onPress={clearAll} />
          ) : null}
        </View>
      </View>
    </MadarSurface>
  );
}

const styles = StyleSheet.create({
  commandCard: {
    gap: spacing.sm,
  },
  rowTablet: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowPhone: {
    gap: spacing.sm,
  },
  searchTablet: {
    flex: 1,
    minWidth: 220,
  },
  searchPhone: {
    width: '100%',
  },
  chipsCluster: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
});

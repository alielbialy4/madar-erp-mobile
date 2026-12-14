import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppButton, AppChip, AppIcon, AppSearchField } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { numberText } from '@/utils/format';
import type { ProductListFilters } from '@/components/lists/ListFiltersBar';
import {
  EMPTY_PRODUCT_FILTERS,
  countActiveProductFilters,
  getActiveProductFilterChips,
} from '@/constants/productsLayout';

type CategoryOption = { id: number; name: string };

type Props = {
  query: string;
  onQueryChange: (value: string) => void;
  filters: ProductListFilters;
  onFiltersChange: (next: ProductListFilters) => void;
  categories: CategoryOption[];
  onOpenFilters?: () => void;
  rawMaterialMode?: boolean;
  canManage?: boolean;
  onAdd?: () => void;
  searchPlaceholder?: string;
};

const RAW_ROLE_QUICK: { key: string | null; label: string }[] = [
  { key: null, label: 'كل الخامات' },
  { key: 'raw_material', label: 'خامات' },
  { key: 'packaging_material', label: 'تعبئة' },
  { key: 'semi_finished', label: 'نصف مُصنّع' },
];

export function ProductsListToolbar({
  query,
  onQueryChange,
  filters,
  onFiltersChange,
  categories,
  onOpenFilters,
  rawMaterialMode = false,
  searchPlaceholder = 'بحث بالاسم أو الباركود...',
}: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = width >= 900;
  const activeCount = countActiveProductFilters(filters, rawMaterialMode);
  const chips = useMemo(
    () => getActiveProductFilterChips(filters, categories, rawMaterialMode),
    [filters, categories, rawMaterialMode],
  );

  const clearAll = () => {
    onQueryChange('');
    onFiltersChange({ ...EMPTY_PRODUCT_FILTERS });
  };

  return (
    <MadarSurface style={styles.commandCard}>
      <View style={tablet ? styles.topRowTablet : styles.topRowPhone}>
        <View style={tablet ? styles.searchSlotTablet : styles.searchSlotPhone}>
          <AppSearchField value={query} onChangeText={onQueryChange} placeholder={searchPlaceholder} compact />
        </View>

        <View style={styles.quickCluster}>
          {rawMaterialMode ? (
            <>
              <AppChip
                label="منخفض"
                active={filters.raw_status === 'low'}
                onPress={() =>
                  onFiltersChange({
                    ...filters,
                    raw_status: filters.raw_status === 'low' ? null : 'low',
                  })
                }
              />
              <AppChip
                label="صلاحية/دفعات"
                active={filters.raw_status === 'expiry'}
                onPress={() =>
                  onFiltersChange({
                    ...filters,
                    raw_status: filters.raw_status === 'expiry' ? null : 'expiry',
                  })
                }
              />
            </>
          ) : (
            <>
              <AppChip
                label="كل المخزون"
                active={!filters.stock_status}
                onPress={() => onFiltersChange({ ...filters, stock_status: null })}
              />
              <AppChip
                label="منخفض"
                active={filters.stock_status === 'low'}
                onPress={() =>
                  onFiltersChange({
                    ...filters,
                    stock_status: filters.stock_status === 'low' ? null : 'low',
                  })
                }
              />
              <AppChip
                label="نفد"
                active={filters.stock_status === 'out'}
                onPress={() =>
                  onFiltersChange({
                    ...filters,
                    stock_status: filters.stock_status === 'out' ? null : 'out',
                  })
                }
              />
            </>
          )}

          {onOpenFilters ? (
            <AppButton
              title={activeCount > 0 ? `الفلاتر (${numberText(activeCount)})` : 'الفلاتر'}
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

      {rawMaterialMode ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scopeRow}>
          {RAW_ROLE_QUICK.map((role) => {
            const active = (role.key == null && !filters.product_role) || filters.product_role === role.key;
            return (
              <AppChip
                key={role.label}
                label={role.label}
                active={active}
                onPress={() => onFiltersChange({ ...filters, product_role: role.key })}
              />
            );
          })}
        </ScrollView>
      ) : categories.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scopeRow}>
          <AppChip
            label="كل التصنيفات"
            active={!filters.category_id}
            onPress={() => onFiltersChange({ ...filters, category_id: null })}
          />
          {categories.map((cat) => {
            const active = filters.category_id === String(cat.id);
            return (
              <AppChip
                key={cat.id}
                label={cat.name}
                active={active}
                onPress={() => onFiltersChange({ ...filters, category_id: active ? null : String(cat.id) })}
              />
            );
          })}
        </ScrollView>
      ) : null}

      {chips.length > 0 ? (
        <View style={[styles.activeStrip, { borderTopColor: c.borderSubtle }]}>
          {chips.map((chip) => (
            <AppChip
              key={chip.key}
              label={chip.label}
              active
              onPress={() => onFiltersChange(chip.clear(filters))}
              icon={<AppIcon name="close" size={13} color={c.primaryForeground} weight="bold" />}
            />
          ))}
        </View>
      ) : null}
    </MadarSurface>
  );
}

const styles = StyleSheet.create({
  commandCard: {
    gap: spacing.sm,
  },
  topRowTablet: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  topRowPhone: {
    gap: spacing.sm,
  },
  searchSlotTablet: {
    flex: 1,
    minWidth: 240,
  },
  searchSlotPhone: {
    width: '100%',
  },
  quickCluster: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  scopeRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs,
  },
  activeStrip: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

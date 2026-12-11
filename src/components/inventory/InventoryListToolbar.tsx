import React, { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppSearchField, AppChip, AppIcon } from '@/components/ui';
import { flexRow } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import {
  countActiveInventoryFilters,
  getActiveInventoryFilterChips,
  type InventoryListFilters,
} from '@/constants/inventoryLayout';
import type { InventoryListSurface } from '@/components/inventory/inventoryListPresets';

type Props = {
  surface: InventoryListSurface;
  query: string;
  onQueryChange: (value: string) => void;
  filters: InventoryListFilters;
  onFiltersChange: (next: InventoryListFilters) => void;
  onOpenFilters?: () => void;
  canManage?: boolean;
  onAdd?: () => void;
  searchPlaceholder?: string;
  searchEnabled?: boolean;
  warehouseName?: string;
};

export function InventoryListToolbar({
  surface,
  query,
  onQueryChange,
  filters,
  onFiltersChange,
  onOpenFilters,
  canManage,
  onAdd,
  searchPlaceholder = 'بحث...',
  searchEnabled = true,
  warehouseName,
}: Props) {
  const c = useColors();
  const activeCount = countActiveInventoryFilters(surface, filters);
  const chips = useMemo(
    () => getActiveInventoryFilterChips(surface, filters, warehouseName),
    [surface, filters, warehouseName],
  );

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm }}>
        {searchEnabled ? (
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppSearchField value={query} onChangeText={onQueryChange} placeholder={searchPlaceholder} compact />
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {onOpenFilters ? (
          <Pressable
            onPress={onOpenFilters}
            style={{
              ...flexRow,
              alignItems: 'center',
              gap: spacing.xs,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.xl,
              borderWidth: 1,
              borderColor: activeCount > 0 ? c.accentBorder : c.borderSubtle,
              backgroundColor: activeCount > 0 ? c.softPrimary : c.surface,
              minHeight: 44,
            }}
            accessibilityRole="button"
            accessibilityLabel="فتح الفلاتر"
          >
            <AppIcon name="tune" size={20} color={activeCount > 0 ? c.accent : c.textMuted} />
            {activeCount > 0 ? (
              <View
                style={{
                  minWidth: 18,
                  height: 18,
                  borderRadius: 9,
                  backgroundColor: c.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 4,
                }}
              >
                <AppIcon name="filter-list" size={12} color={c.primaryForeground} weight="bold" />
              </View>
            ) : null}
          </Pressable>
        ) : null}
        {canManage && onAdd ? (
          <Pressable
            onPress={onAdd}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.xl,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.primary,
            }}
            accessibilityRole="button"
            accessibilityLabel="إضافة"
          >
            <AppIcon name="add" size={22} color={c.primaryForeground} weight="bold" />
          </Pressable>
        ) : null}
      </View>
      {chips.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {chips.map((chip) => (
            <AppChip
              key={chip.key}
              label={chip.label}
              active
              onPress={() => onFiltersChange(chip.clear(filters))}
              icon={<AppIcon name="close" size={13} color={c.accent} weight="bold" />}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

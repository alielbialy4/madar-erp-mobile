import React, { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppSearchField, AppChip, AppIcon } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSurface } from '@/components/madar';
import { flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import {
  countActiveInventoryFilters,
  getActiveInventoryFilterChips,
  type InventoryListFilters,
} from '@/constants/inventoryLayout';
import type { InventoryFilterKey, InventoryListSurface } from '@/components/inventory/inventoryListPresets';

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
  supportedFilters?: InventoryFilterKey[];
  resultCount?: number;
};

type QuickChipItem = {
  key: string;
  label: string;
  active: boolean;
  apply: (current: InventoryListFilters) => InventoryListFilters;
};

function buildQuickChips(
  surface: InventoryListSurface,
  filters: InventoryListFilters,
  supported: InventoryFilterKey[],
): QuickChipItem[] {
  const has = (k: InventoryFilterKey) => supported.includes(k);

  if (surface === 'products' && has('stock_status')) {
    const cur = filters.stock_status ?? '';
    return [
      { key: 'all', label: 'كل الحالات', active: cur === '', apply: (f) => ({ ...f, stock_status: null }) },
      { key: 'in', label: 'متوفر', active: cur === 'in', apply: (f) => ({ ...f, stock_status: cur === 'in' ? null : 'in' }) },
      { key: 'low', label: 'منخفض', active: cur === 'low', apply: (f) => ({ ...f, stock_status: cur === 'low' ? null : 'low' }) },
      { key: 'out', label: 'نفد', active: cur === 'out', apply: (f) => ({ ...f, stock_status: cur === 'out' ? null : 'out' }) },
    ];
  }

  if (surface === 'balances') {
    const cur = filters.stock_status ?? '';
    const chips: QuickChipItem[] = [
      {
        key: 'all',
        label: 'كل الأرصدة',
        active: !filters.low_stock_only && cur === '',
        apply: (f) => ({ ...f, low_stock_only: false, stock_status: null }),
      },
    ];
    if (has('low_stock_only')) {
      chips.push({
        key: 'low',
        label: 'مخزون منخفض',
        active: Boolean(filters.low_stock_only),
        apply: (f) => ({ ...f, low_stock_only: !f.low_stock_only }),
      });
    }
    if (has('stock_status')) {
      chips.push(
        {
          key: 'near_expiry',
          label: 'قريب الانتهاء',
          active: cur === 'near_expiry',
          apply: (f) => ({ ...f, stock_status: cur === 'near_expiry' ? null : 'near_expiry' }),
        },
        {
          key: 'expired',
          label: 'منتهي الصلاحية',
          active: cur === 'expired',
          apply: (f) => ({ ...f, stock_status: cur === 'expired' ? null : 'expired' }),
        },
      );
    }
    return chips;
  }

  if (surface === 'movements' && has('direction')) {
    const cur = filters.direction ?? '';
    return [
      { key: 'all', label: 'كل الحركات', active: cur === '', apply: (f) => ({ ...f, direction: null }) },
      { key: 'in', label: 'إدخال', active: cur === 'in', apply: (f) => ({ ...f, direction: cur === 'in' ? null : 'in' }) },
      { key: 'out', label: 'إخراج', active: cur === 'out', apply: (f) => ({ ...f, direction: cur === 'out' ? null : 'out' }) },
    ];
  }

  if (surface === 'expiry') {
    return [
      {
        key: 'all',
        label: 'كل التنبيهات',
        active: !filters.near_expiry_only && !filters.expired_only,
        apply: (f) => ({ ...f, near_expiry_only: false, expired_only: false }),
      },
      {
        key: 'near',
        label: 'قريب الانتهاء',
        active: Boolean(filters.near_expiry_only),
        apply: (f) => ({ ...f, near_expiry_only: !f.near_expiry_only, expired_only: false }),
      },
      {
        key: 'exp',
        label: 'منتهي الصلاحية',
        active: Boolean(filters.expired_only),
        apply: (f) => ({ ...f, expired_only: !f.expired_only, near_expiry_only: false }),
      },
    ];
  }

  if (surface === 'warehouses' && has('status')) {
    const cur = filters.status ?? '';
    return [
      { key: 'all', label: 'الكل', active: cur === '' || cur === 'all', apply: (f) => ({ ...f, status: null }) },
      { key: 'active', label: 'نشط', active: cur === 'active', apply: (f) => ({ ...f, status: cur === 'active' ? null : 'active' }) },
      { key: 'inactive', label: 'غير نشط', active: cur === 'inactive', apply: (f) => ({ ...f, status: cur === 'inactive' ? null : 'inactive' }) },
    ];
  }

  if (surface === 'adjustments' && has('status')) {
    const cur = filters.status ?? '';
    return [
      { key: 'all', label: 'كل الحالات', active: cur === '', apply: (f) => ({ ...f, status: null }) },
      { key: 'draft', label: 'مسودة', active: cur === 'draft', apply: (f) => ({ ...f, status: cur === 'draft' ? null : 'draft' }) },
      { key: 'posted', label: 'مُرحّل', active: cur === 'posted', apply: (f) => ({ ...f, status: cur === 'posted' ? null : 'posted' }) },
    ];
  }

  if (surface === 'transfers' && has('status')) {
    const cur = filters.status ?? '';
    return [
      { key: 'all', label: 'كل الحالات', active: cur === '', apply: (f) => ({ ...f, status: null }) },
      { key: 'pending', label: 'معلّق', active: cur === 'pending', apply: (f) => ({ ...f, status: cur === 'pending' ? null : 'pending' }) },
      { key: 'in_transit', label: 'قيد النقل', active: cur === 'in_transit', apply: (f) => ({ ...f, status: cur === 'in_transit' ? null : 'in_transit' }) },
      { key: 'completed', label: 'مكتمل', active: cur === 'completed', apply: (f) => ({ ...f, status: cur === 'completed' ? null : 'completed' }) },
      { key: 'rejected', label: 'مرفوض', active: cur === 'rejected', apply: (f) => ({ ...f, status: cur === 'rejected' ? null : 'rejected' }) },
    ];
  }

  if (surface === 'stockCounts' && has('status')) {
    const cur = filters.status ?? '';
    return [
      { key: 'all', label: 'كل الحالات', active: cur === '', apply: (f) => ({ ...f, status: null }) },
      { key: 'draft', label: 'مسودة', active: cur === 'draft', apply: (f) => ({ ...f, status: cur === 'draft' ? null : 'draft' }) },
      { key: 'posted', label: 'مُرحّل', active: cur === 'posted', apply: (f) => ({ ...f, status: cur === 'posted' ? null : 'posted' }) },
      { key: 'cancelled', label: 'ملغى', active: cur === 'cancelled', apply: (f) => ({ ...f, status: cur === 'cancelled' ? null : 'cancelled' }) },
    ];
  }

  if (surface === 'reorderRules') {
    const cur = filters.is_active ?? '';
    return [
      { key: 'all', label: 'كل القواعد', active: cur === '' && !filters.low_stock_only, apply: (f) => ({ ...f, is_active: null, low_stock_only: false }) },
      { key: '1', label: 'النشطة', active: cur === '1', apply: (f) => ({ ...f, is_active: cur === '1' ? null : '1' }) },
      { key: '0', label: 'المتوقفة', active: cur === '0', apply: (f) => ({ ...f, is_active: cur === '0' ? null : '0' }) },
      { key: 'low', label: 'تحت الحد', active: Boolean(filters.low_stock_only), apply: (f) => ({ ...f, low_stock_only: !f.low_stock_only }) },
    ];
  }

  if (surface === 'requisitions' && has('status')) {
    const cur = filters.status ?? '';
    return [
      { key: 'all', label: 'كل الطلبات', active: cur === '', apply: (f) => ({ ...f, status: null }) },
      { key: 'draft', label: 'مسودة', active: cur === 'draft', apply: (f) => ({ ...f, status: cur === 'draft' ? null : 'draft' }) },
      { key: 'submitted', label: 'مُرسَل', active: cur === 'submitted', apply: (f) => ({ ...f, status: cur === 'submitted' ? null : 'submitted' }) },
      { key: 'approved', label: 'موافق عليه', active: cur === 'approved', apply: (f) => ({ ...f, status: cur === 'approved' ? null : 'approved' }) },
      { key: 'fulfilled', label: 'منفّذ', active: cur === 'fulfilled', apply: (f) => ({ ...f, status: cur === 'fulfilled' ? null : 'fulfilled' }) },
    ];
  }

  return [];
}

export function InventoryListToolbar({
  surface,
  query,
  onQueryChange,
  filters,
  onFiltersChange,
  onOpenFilters,
  searchPlaceholder = 'بحث...',
  searchEnabled = true,
  warehouseName,
  supportedFilters = [],
  resultCount,
}: Props) {
  const c = useColors();
  const activeCount = countActiveInventoryFilters(surface, filters);
  const chips = useMemo(
    () => getActiveInventoryFilterChips(surface, filters, warehouseName),
    [surface, filters, warehouseName],
  );
  const quickChips = useMemo(
    () => buildQuickChips(surface, filters, supportedFilters),
    [surface, filters, supportedFilters],
  );

  return (
    <MadarSurface style={{ gap: spacing.sm }}>
      <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm }}>
        {searchEnabled ? (
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppSearchField value={query} onChangeText={onQueryChange} placeholder={searchPlaceholder} compact />
          </View>
        ) : (
          <View style={{ flex: 1, minWidth: 0, justifyContent: 'center' }}>
            <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.small, color: c.textMuted }}>
              {resultCount != null ? `النتائج المعروضة (${resultCount})` : 'تصفية السجلات'}
            </Text>
          </View>
        )}
        {onOpenFilters ? (
          <Pressable
            onPress={onOpenFilters}
            style={{
              ...flexRow,
              alignItems: 'center',
              gap: spacing.xs,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs + 2,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: activeCount > 0 ? c.accentBorder : c.borderSubtle,
              backgroundColor: activeCount > 0 ? c.softPrimary : c.surfaceMuted,
              minHeight: 40,
            }}
            accessibilityRole="button"
            accessibilityLabel="فتح الفلاتر"
          >
            <AppIcon name="tune" size={18} color={activeCount > 0 ? c.accent : c.text} />
            <Text
              style={{
                fontFamily: fonts.bold,
                fontSize: typography.small,
                color: activeCount > 0 ? c.accent : c.text,
              }}
            >
              الفلاتر
            </Text>
            {activeCount > 0 ? (
              <View
                style={{
                  minWidth: 20,
                  height: 20,
                  borderRadius: 10,
                  backgroundColor: c.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 5,
                }}
              >
                <Text numeric style={{ fontFamily: fonts.bold, fontSize: 11, color: c.primaryForeground }}>
                  {activeCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
      </View>

      {quickChips.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs + 2 }}>
          {quickChips.map((q) => (
            <AppChip
              key={q.key}
              label={q.label}
              active={q.active}
              onPress={() => onFiltersChange(q.apply(filters))}
            />
          ))}
        </ScrollView>
      ) : null}

      {chips.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs + 2 }}>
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
    </MadarSurface>
  );
}

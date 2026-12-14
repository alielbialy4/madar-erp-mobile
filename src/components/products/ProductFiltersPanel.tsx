import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { ProductListFilters } from '@/components/lists/ListFiltersBar';
import { Text } from '@/components/ui/AppText';
import { AppChip, AppSelect } from '@/components/ui';
import { numberText } from '@/utils/format';

type CategoryOption = { id: number; name: string };

type Props = {
  categories: CategoryOption[];
  filters: ProductListFilters;
  onChange: (next: ProductListFilters) => void;
  resultCount: number;
  layout?: 'inline' | 'sidebar';
  rawMaterialMode?: boolean;
  showResultCount?: boolean;
};

const RAW_ROLE_PILLS: { key: string | null; label: string }[] = [
  { key: null, label: 'كل الخامات' },
  { key: 'raw_material', label: 'خامات' },
  { key: 'packaging_material', label: 'تعبئة' },
  { key: 'semi_finished', label: 'نصف مُصنّع' },
];

const RAW_STATUS_PILLS: { key: ProductListFilters['raw_status'] | 'all'; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'low', label: 'منخفض' },
  { key: 'expiry', label: 'صلاحية/دفعات' },
  { key: 'inactive', label: 'غير نشط' },
];

export function ProductFiltersPanel({
  categories,
  filters,
  onChange,
  resultCount,
  rawMaterialMode = false,
  showResultCount = true,
}: Props) {
  const c = useColors();

  const stockPills: { key: ProductListFilters['stock_status'] | 'all'; label: string }[] = [
    { key: 'all', label: 'كل المخزون' },
    { key: 'low', label: 'منخفض' },
    { key: 'out', label: 'نفد' },
  ];

  const featuredPills: { key: ProductListFilters['featured'] | 'all'; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: '1', label: 'مميز' },
    { key: '0', label: 'عادي' },
  ];
  const activePills: { key: ProductListFilters['active'] | 'all'; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: '1', label: 'نشط' },
    { key: '0', label: 'غير نشط' },
  ];
  const sortOptions = rawMaterialMode
    ? [
        { value: '', label: 'الترتيب الافتراضي' },
        { value: 'name', label: 'الاسم' },
        { value: 'product_role', label: 'نوع الخامة' },
        { value: 'stock_quantity', label: 'الكمية المتاحة' },
        { value: 'avg_cost', label: 'متوسط التكلفة' },
        { value: 'min_stock_alert', label: 'حد تنبيه المخزون' },
        { value: 'active', label: 'الحالة' },
      ]
    : [
        { value: '', label: 'الترتيب الافتراضي' },
        { value: 'name', label: 'الاسم' },
        { value: 'barcode', label: 'الباركود' },
        { value: 'category', label: 'التصنيف' },
        { value: 'cost_price', label: 'سعر التكلفة' },
        { value: 'selling_price', label: 'سعر البيع' },
        { value: 'stock_quantity', label: 'الكمية المتاحة' },
        { value: 'inventory_mode', label: 'نوع المخزون' },
        { value: 'active', label: 'الحالة' },
        { value: 'featured', label: 'التمييز' },
      ];

  return (
    <View style={{ gap: spacing.md }}>
      {rawMaterialMode ? (
        <>
          <View style={styles.group}>
            <Text style={[styles.groupLabel, { color: c.textSecondary }]}>نوع الخامة</Text>
            <View style={styles.chipGrid}>
              {RAW_ROLE_PILLS.map((p) => {
                const active = (p.key == null && !filters.product_role) || filters.product_role === p.key;
                return (
                  <AppChip
                    key={p.label}
                    label={p.label}
                    active={active}
                    onPress={() => onChange({ ...filters, product_role: p.key })}
                  />
                );
              })}
            </View>
          </View>
          <View style={styles.group}>
            <Text style={[styles.groupLabel, { color: c.textSecondary }]}>الحالة والتتبع</Text>
            <View style={styles.chipGrid}>
              {RAW_STATUS_PILLS.map((p) => {
                const active = (p.key === 'all' && !filters.raw_status) || filters.raw_status === p.key;
                return (
                  <AppChip
                    key={p.label}
                    label={p.label}
                    active={active}
                    onPress={() => onChange({ ...filters, raw_status: p.key === 'all' ? null : p.key })}
                  />
                );
              })}
            </View>
          </View>
        </>
      ) : (
        <>
          {categories.length > 0 ? (
            <View style={styles.group}>
              <Text style={[styles.groupLabel, { color: c.textSecondary }]}>التصنيفات</Text>
              <View style={styles.chipGrid}>
                <AppChip
                  label="كل التصنيفات"
                  active={!filters.category_id}
                  onPress={() => onChange({ ...filters, category_id: null })}
                />
                {categories.map((cat) => {
                  const active = filters.category_id === String(cat.id);
                  return (
                    <AppChip
                      key={cat.id}
                      label={cat.name}
                      active={active}
                      onPress={() => onChange({ ...filters, category_id: active ? null : String(cat.id) })}
                    />
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={styles.group}>
            <Text style={[styles.groupLabel, { color: c.textSecondary }]}>حالة المخزون</Text>
            <View style={styles.chipGrid}>
              {stockPills.map((p) => {
                const active = (p.key === 'all' && !filters.stock_status) || filters.stock_status === p.key;
                return (
                  <AppChip
                    key={p.label}
                    label={p.label}
                    active={active}
                    onPress={() => onChange({ ...filters, stock_status: p.key === 'all' ? null : p.key })}
                  />
                );
              })}
            </View>
          </View>

          <View style={styles.twoColGroups}>
            <View style={[styles.group, { flex: 1 }]}>
              <Text style={[styles.groupLabel, { color: c.textSecondary }]}>الحالة</Text>
              <View style={styles.chipGrid}>
                {activePills.map((p) => {
                  const active = (p.key === 'all' && !filters.active) || filters.active === p.key;
                  return (
                    <AppChip
                      key={p.label}
                      label={p.label}
                      active={active}
                      onPress={() => onChange({ ...filters, active: p.key === 'all' ? null : p.key })}
                    />
                  );
                })}
              </View>
            </View>

            <View style={[styles.group, { flex: 1 }]}>
              <Text style={[styles.groupLabel, { color: c.textSecondary }]}>التمييز</Text>
              <View style={styles.chipGrid}>
                {featuredPills.map((p) => {
                  const active = (p.key === 'all' && !filters.featured) || filters.featured === p.key;
                  return (
                    <AppChip
                      key={p.label}
                      label={p.label}
                      active={active}
                      onPress={() => onChange({ ...filters, featured: p.key === 'all' ? null : p.key })}
                    />
                  );
                })}
              </View>
            </View>
          </View>

          <View style={styles.group}>
            <Text style={[styles.groupLabel, { color: c.textSecondary }]}>نطاق الكتالوج</Text>
            <View style={styles.chipGrid}>
              <AppChip
                label="تضمين الخامات والمواد"
                active={Boolean(filters.include_raw_materials)}
                onPress={() => onChange({ ...filters, include_raw_materials: !filters.include_raw_materials })}
              />
            </View>
          </View>
        </>
      )}

      <View style={styles.twoColGroups}>
        <View style={{ flex: 1, minWidth: 180 }}>
          <AppSelect
            label="ترتيب حسب"
            value={filters.sort_by ?? null}
            options={sortOptions}
            onChange={(sort_by) =>
              onChange({
                ...filters,
                sort_by: (sort_by || null) as ProductListFilters['sort_by'],
                sort_dir: sort_by ? filters.sort_dir ?? 'asc' : 'asc',
              })
            }
          />
        </View>
        {filters.sort_by ? (
          <View style={{ flex: 1, minWidth: 140 }}>
            <AppSelect
              label="اتجاه الترتيب"
              value={filters.sort_dir ?? 'asc'}
              options={[
                { value: 'asc', label: 'تصاعدي' },
                { value: 'desc', label: 'تنازلي' },
              ]}
              onChange={(sort_dir) => onChange({ ...filters, sort_dir: sort_dir as ProductListFilters['sort_dir'] })}
            />
          </View>
        ) : null}
      </View>

      {showResultCount ? (
        <View
          style={[
            styles.countBanner,
            { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
          ]}
        >
          <Text style={[styles.countText, { color: c.primary }]}>
            {`عدد النتائج الحالية: ${numberText(resultCount)} ${rawMaterialMode ? 'خامة' : 'منتج'}`}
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
  chipGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  twoColGroups: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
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

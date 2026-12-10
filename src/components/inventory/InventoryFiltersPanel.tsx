import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { createCategoryStyles } from '@/components/categories/categoryStyles';
import { useColors } from '@/hooks/useColors';
import { createInventoryUiStyles } from '@/components/inventory/inventoryUiStyles';
import { AppSelect, AppDateRangePicker } from '@/components/ui';
import type { SelectOption } from '@/components/ui/AppSelect';
import { warehousesAPI } from '@/api/inventory';
import { extractArray } from '@/utils/data';
import { spacing } from '@/constants/spacing';
import type { InventoryListFilters, WarehouseStatusFilter } from '@/constants/inventoryLayout';
import type { InventoryFilterKey, InventoryListSurface } from '@/components/inventory/inventoryListPresets';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import { useBranchStore } from '@/store/branchStore';
import { Text } from '@/components/ui/AppText';

type Props = {
  surface: InventoryListSurface;
  filters: InventoryListFilters;
  onChange: (next: InventoryListFilters) => void;
  resultCount: number;
  supportedFilters: InventoryFilterKey[];
  layout?: 'inline' | 'sidebar';
  showResultCount?: boolean;
  lockedWarehouseId?: string;
};

const WAREHOUSE_STATUS_PILLS: { key: WarehouseStatusFilter; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'active', label: 'نشط' },
  { key: 'inactive', label: 'غير نشط' },
];

const REQUISITION_STATUS_OPTIONS: SelectOption[] = [
  { label: 'كل الحالات', value: '' },
  { label: 'مسودة', value: 'draft' },
  { label: 'مُرسَل', value: 'submitted' },
  { label: 'موافق عليه', value: 'approved' },
  { label: 'مرفوض', value: 'rejected' },
  { label: 'منفّذ', value: 'fulfilled' },
];

const TRANSFER_STATUS_OPTIONS: SelectOption[] = [
  { label: 'كل الحالات', value: '' },
  { label: 'معلّق', value: 'pending' },
  { label: 'قيد النقل', value: 'in_transit' },
  { label: 'مكتمل', value: 'completed' },
  { label: 'مرفوض', value: 'rejected' },
];

const ADJUSTMENT_STATUS_OPTIONS: SelectOption[] = [
  { label: 'كل الحالات', value: '' },
  { label: 'مسودة', value: 'draft' },
  { label: 'مُرحّل', value: 'posted' },
];

const COUNT_STATUS_OPTIONS: SelectOption[] = [
  { label: 'كل الحالات', value: '' },
  { label: 'مسودة', value: 'draft' },
  { label: 'مُرحّل', value: 'posted' },
  { label: 'ملغى', value: 'cancelled' },
];

const GENERIC_DOC_STATUS_OPTIONS: SelectOption[] = [
  { label: 'كل الحالات', value: '' },
  { label: 'مسودة', value: 'draft' },
  { label: 'معلّق', value: 'pending' },
  { label: 'مكتمل', value: 'completed' },
  { label: 'ملغى', value: 'cancelled' },
  { label: 'قيد النقل', value: 'in_transit' },
  { label: 'مُرحّل', value: 'posted' },
];

function getStatusOptionsForSurface(surface: InventoryListSurface): SelectOption[] {
  if (surface === 'requisitions') return REQUISITION_STATUS_OPTIONS;
  if (surface === 'transfers') return TRANSFER_STATUS_OPTIONS;
  if (surface === 'adjustments') return ADJUSTMENT_STATUS_OPTIONS;
  if (surface === 'stockCounts') return COUNT_STATUS_OPTIONS;
  return GENERIC_DOC_STATUS_OPTIONS;
}

const MOVEMENT_TYPES: SelectOption[] = [
  { label: 'كل الأنواع', value: '' },
  { label: 'بيع', value: 'sale' },
  { label: 'مرتجع بيع', value: 'refund' },
  { label: 'شراء', value: 'purchase' },
  { label: 'مرتجع شراء', value: 'purchase_return' },
  { label: 'تحويل مخزني', value: 'stock_transfer' },
  { label: 'تسوية مخزون', value: 'adjustment' },
  { label: 'جرد مخزني', value: 'stock_count' },
  { label: 'إنتاج تام', value: 'production_output' },
  { label: 'استهلاك تصنيع', value: 'production_consumption' },
  { label: 'استهلاك وصفة', value: 'recipe_consumption' },
  { label: 'إدخال يدوي', value: 'manual_in' },
  { label: 'إخراج يدوي', value: 'manual_out' },
  { label: 'تالف', value: 'damage' },
];

const DIRECTION_OPTIONS: SelectOption[] = [
  { label: 'كل الاتجاهات', value: '' },
  { label: 'إدخال', value: 'in' },
  { label: 'إخراج', value: 'out' },
];

const ADJUSTMENT_TYPE_OPTIONS: SelectOption[] = [
  { label: 'كل الأنواع', value: '' },
  { label: 'إضافة', value: 'addition' },
  { label: 'خصم', value: 'subtraction' },
];

const ADJUSTMENT_REASON_OPTIONS: SelectOption[] = [
  { label: 'كل الأسباب', value: '' },
  { label: 'تالف', value: 'damage' },
  { label: 'فقدان', value: 'loss' },
  { label: 'عثر عليه', value: 'found' },
  { label: 'جرد', value: 'count' },
  { label: 'أخرى', value: 'other' },
];

const ACTIVE_RULE_OPTIONS: SelectOption[] = [
  { label: 'كل القواعد', value: '' },
  { label: 'النشطة فقط', value: '1' },
  { label: 'المتوقفة فقط', value: '0' },
];

const STOCK_STATUS_OPTIONS: SelectOption[] = [
  { label: 'كل الحالات', value: '' },
  { label: 'متوفر', value: 'in' },
  { label: 'منخفض', value: 'low' },
  { label: 'نفد', value: 'out' },
];

const BALANCE_STOCK_STATUS_OPTIONS: SelectOption[] = [
  { label: 'كل الحالات', value: '' },
  { label: 'قريب الانتهاء', value: 'near_expiry' },
  { label: 'منتهي الصلاحية', value: 'expired' },
];

function getSortOptionsForSurface(surface: InventoryListSurface): SelectOption[] {
  if (surface === 'movements') {
    return [
      { label: 'الأحدث أولاً', value: '' },
      { label: 'الأقدم أولاً', value: 'occurred_at:asc' },
      { label: 'الأعلى تغيراً', value: 'delta:desc' },
      { label: 'الأقل تغيراً', value: 'delta:asc' },
    ];
  }
  if (surface === 'balances') {
    return [
      { label: 'الترتيب الافتراضي', value: '' },
      { label: 'الكمية (الأعلى)', value: 'quantity:desc' },
      { label: 'الكمية (الأقل)', value: 'quantity:asc' },
      { label: 'تاريخ الصلاحية (الأقرب)', value: 'expiry_date:asc' },
    ];
  }
  if (surface === 'warehouses') {
    return [
      { label: 'الترتيب الافتراضي', value: '' },
      { label: 'الاسم (أ - ي)', value: 'name:asc' },
      { label: 'الاسم (ي - أ)', value: 'name:desc' },
    ];
  }
  return [
    { label: 'الأحدث أولاً', value: '' },
    { label: 'الأقدم أولاً', value: 'created_at:asc' },
    { label: 'رقم المرجع', value: 'reference_no:asc' },
  ];
}

export function InventoryFiltersPanel({
  surface,
  filters,
  onChange,
  resultCount,
  supportedFilters,
  layout = 'inline',
  showResultCount = true,
  lockedWarehouseId,
}: Props) {
  const c = useColors();
  const cs = useMemo(() => createCategoryStyles(c), [c]);
  const ui = useMemo(() => createInventoryUiStyles(c), [c]);
  const { isGlobalView, effectiveBranchId } = useInventoryScope();
  const branches = useBranchStore((s) => s.branches);
  const isSidebar = layout === 'sidebar';
  const [warehouses, setWarehouses] = useState<SelectOption[]>([]);

  const has = (key: InventoryFilterKey) => supportedFilters.includes(key);
  const supportsWarehouse =
    supportedFilters.includes('warehouse_id') ||
    supportedFilters.includes('from_warehouse_id') ||
    supportedFilters.includes('to_warehouse_id');

  useEffect(() => {
    if (!supportsWarehouse) return;
    const params: Record<string, unknown> = { per_page: 100, status: 'active' };
    if (!isGlobalView && effectiveBranchId && surface !== 'transfers') params.branch_id = effectiveBranchId;
    else if (isGlobalView && filters.branch_id && surface !== 'transfers') params.branch_id = filters.branch_id;
    void warehousesAPI.list(params).then((res) => {
      const list = extractArray<Record<string, unknown>>(res);
      setWarehouses([
        { label: 'كل المخازن', value: '' },
        ...list.map((w) => ({ label: String(w.name), value: String(w.id) })),
      ]);
    });
  }, [isGlobalView, effectiveBranchId, filters.branch_id, supportsWarehouse, surface]);

  const warehouseValue = lockedWarehouseId ?? filters.warehouse_id ?? '';
  const branchOptions = useMemo<SelectOption[]>(
    () => [
      { label: 'كل الفروع', value: '' },
      ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
    ],
    [branches],
  );

  return (
    <View style={{ gap: spacing.md, ...(isSidebar ? { flex: 1 } : {}) }}>
      {has('branch_id') && isGlobalView && branchOptions.length > 1 ? (
        <AppSelect
          label={surface === 'transfers' ? 'الفرع المرسل' : 'الفرع'}
          value={filters.branch_id ?? ''}
          options={branchOptions}
          onChange={(v) => onChange({ ...filters, branch_id: v || null })}
        />
      ) : null}

      {has('status') && surface === 'warehouses' ? (
        <View style={{ gap: spacing.sm }}>
          {isSidebar ? <Text style={[cs.sectionLabel, { fontSize: 14 }]}>الحالة</Text> : null}
          <View style={isSidebar ? { gap: spacing.sm } : ui.chipsWrap}>
            {WAREHOUSE_STATUS_PILLS.map((p) => {
              const active = (filters.status ?? 'all') === p.key;
              return (
                <Pressable
                  key={p.key}
                  onPress={() => onChange({ ...filters, status: p.key === 'all' ? null : p.key })}
                  style={[cs.filterPill, active && cs.filterPillActive]}
                >
                  <Text style={[cs.filterText, active && cs.filterTextActive]}>{p.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {has('status') && surface !== 'warehouses' ? (
        <AppSelect
          label="الحالة"
          value={filters.status ?? ''}
          options={getStatusOptionsForSurface(surface)}
          onChange={(v) => onChange({ ...filters, status: v || null })}
        />
      ) : null}

      {has('warehouse_id') && warehouses.length > 0 ? (
        <AppSelect
          label="المخزن"
          value={warehouseValue || null}
          options={warehouses}
          onChange={(v) => {
            if (lockedWarehouseId) return;
            onChange({ ...filters, warehouse_id: v || null });
          }}
        />
      ) : null}

      {has('from_warehouse_id') && warehouses.length > 0 ? (
        <AppSelect
          label="من المخزن"
          value={filters.from_warehouse_id ?? ''}
          options={warehouses}
          onChange={(v) => onChange({ ...filters, from_warehouse_id: v || null })}
        />
      ) : null}

      {has('to_warehouse_id') && warehouses.length > 0 ? (
        <AppSelect
          label="إلى المخزن"
          value={filters.to_warehouse_id ?? ''}
          options={warehouses}
          onChange={(v) => onChange({ ...filters, to_warehouse_id: v || null })}
        />
      ) : null}

      {has('movement_type') ? (
        <AppSelect
          label="نوع الحركة"
          value={filters.movement_type ?? ''}
          options={MOVEMENT_TYPES}
          onChange={(v) => onChange({ ...filters, movement_type: v || null })}
        />
      ) : null}

      {has('direction') ? (
        <AppSelect
          label="الاتجاه"
          value={filters.direction ?? ''}
          options={DIRECTION_OPTIONS}
          onChange={(v) => onChange({ ...filters, direction: v || null })}
        />
      ) : null}

      {has('adjustment_type') ? (
        <AppSelect
          label="نوع التسوية"
          value={filters.adjustment_type ?? ''}
          options={ADJUSTMENT_TYPE_OPTIONS}
          onChange={(v) => onChange({ ...filters, adjustment_type: v || null })}
        />
      ) : null}

      {has('adjustment_reason') ? (
        <AppSelect
          label="سبب التسوية"
          value={filters.adjustment_reason ?? ''}
          options={ADJUSTMENT_REASON_OPTIONS}
          onChange={(v) => onChange({ ...filters, adjustment_reason: v || null })}
        />
      ) : null}

      {has('is_active') ? (
        <AppSelect
          label="حالة القاعدة"
          value={filters.is_active ?? ''}
          options={ACTIVE_RULE_OPTIONS}
          onChange={(v) => onChange({ ...filters, is_active: v || null })}
        />
      ) : null}

      {has('low_stock_only') ? (
        <Pressable
          onPress={() => onChange({ ...filters, low_stock_only: !filters.low_stock_only })}
          style={[cs.filterPill, filters.low_stock_only && cs.filterPillActive]}
        >
          <Text style={[cs.filterText, filters.low_stock_only && cs.filterTextActive]}>مخزون منخفض فقط</Text>
        </Pressable>
      ) : null}

      {has('near_expiry_only') ? (
        <Pressable
          onPress={() => onChange({ ...filters, near_expiry_only: !filters.near_expiry_only, expired_only: false })}
          style={[cs.filterPill, filters.near_expiry_only && cs.filterPillActive]}
        >
          <Text style={[cs.filterText, filters.near_expiry_only && cs.filterTextActive]}>قريب الانتهاء</Text>
        </Pressable>
      ) : null}

      {has('expired_only') ? (
        <Pressable
          onPress={() => onChange({ ...filters, expired_only: !filters.expired_only, near_expiry_only: false })}
          style={[cs.filterPill, filters.expired_only && cs.filterPillActive]}
        >
          <Text style={[cs.filterText, filters.expired_only && cs.filterTextActive]}>منتهي الصلاحية</Text>
        </Pressable>
      ) : null}

      {has('stock_status') ? (
        <AppSelect
          label="حالة المخزون"
          value={filters.stock_status ?? ''}
          options={surface === 'balances' ? BALANCE_STOCK_STATUS_OPTIONS : STOCK_STATUS_OPTIONS}
          onChange={(v) => onChange({ ...filters, stock_status: v || null })}
        />
      ) : null}

      {has('date_from') || has('date_to') ? (
        <AppDateRangePicker
          title="الفترة"
          fromDate={filters.date_from ?? ''}
          toDate={filters.date_to ?? ''}
          onChangeFrom={(v) => onChange({ ...filters, date_from: v || null })}
          onChangeTo={(v) => onChange({ ...filters, date_to: v || null })}
          onApplyRange={(from, to) =>
            onChange({ ...filters, date_from: from || null, date_to: to || null })
          }
        />
      ) : null}

      {has('sort_option') ? (
        <AppSelect
          label="الترتيب"
          value={filters.sort_option ?? ''}
          options={getSortOptionsForSurface(surface)}
          onChange={(v) => onChange({ ...filters, sort_option: v || null })}
        />
      ) : null}

      {showResultCount ? (
        <View
          style={{
            marginTop: spacing.sm,
            padding: spacing.md,
            borderRadius: 12,
            backgroundColor: c.softPrimary,
            borderWidth: 1,
            borderColor: c.primarySoftBorder,
          }}
        >
          <Text style={[cs.sectionLabel, { color: c.primary, textAlign: 'center' }]}>
            {resultCount} نتيجة
          </Text>
        </View>
      ) : null}
    </View>
  );
}

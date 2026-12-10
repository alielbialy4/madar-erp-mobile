import type { InventoryListSurface } from '@/components/inventory/inventoryListPresets';
import { inventoryMovementTypeLabel } from '@/components/inventory/inventoryRowUtils';

export const INVENTORY_FILTER_SIDEBAR_WIDTH = 272;

export type WarehouseStatusFilter = 'all' | 'active' | 'inactive';

export function warehouseFiltersToApi(
  status: string | null,
): { status?: string } {
  if (!status || status === 'all') return {};
  return { status };
}

export type InventoryListFilters = {
  status: string | null;
  warehouse_id: string | null;
  from_warehouse_id: string | null;
  to_warehouse_id: string | null;
  product_id: string | null;
  movement_type: string | null;
  direction: string | null;
  adjustment_type: string | null;
  adjustment_reason: string | null;
  is_active: string | null;
  date_from: string | null;
  date_to: string | null;
  near_expiry_only: boolean;
  expired_only: boolean;
  low_stock_only: boolean;
  branch_id: string | null;
  stock_status: string | null;
  sort_option: string | null;
};

export const EMPTY_INVENTORY_FILTERS: InventoryListFilters = {
  status: null,
  warehouse_id: null,
  from_warehouse_id: null,
  to_warehouse_id: null,
  product_id: null,
  movement_type: null,
  direction: null,
  adjustment_type: null,
  adjustment_reason: null,
  is_active: null,
  date_from: null,
  date_to: null,
  near_expiry_only: false,
  expired_only: false,
  low_stock_only: false,
  branch_id: null,
  stock_status: null,
  sort_option: null,
};

export type InventoryScopeContext = {
  isGlobalView: boolean;
  effectiveBranchId?: string | null;
};

export function getInventoryGridColumns(width: number, height: number): number {
  const isTablet = width >= 900;
  const isLandscape = width > height;
  if (!isTablet) return isLandscape && width >= 600 ? 2 : 1;
  return isLandscape ? 3 : 2;
}

export function warehouseStatusToApi(status: WarehouseStatusFilter): { status?: string } {
  if (status === 'active') return { status: 'active' };
  if (status === 'inactive') return { status: 'inactive' };
  return {};
}

export function countActiveInventoryFilters(
  surface: InventoryListSurface,
  filters: InventoryListFilters,
): number {
  let count = 0;
  if (filters.status) count += 1;
  if (filters.warehouse_id) count += 1;
  if (filters.from_warehouse_id) count += 1;
  if (filters.to_warehouse_id) count += 1;
  if (filters.product_id) count += 1;
  if (filters.movement_type) count += 1;
  if (filters.direction) count += 1;
  if (filters.adjustment_type) count += 1;
  if (filters.adjustment_reason) count += 1;
  if (filters.is_active) count += 1;
  if (filters.date_from || filters.date_to) count += 1;
  if (filters.branch_id) count += 1;
  if (filters.low_stock_only && (surface === 'balances' || surface === 'reorderRules')) count += 1;
  if (filters.near_expiry_only && surface === 'expiry') count += 1;
  if (filters.expired_only && surface === 'expiry') count += 1;
  if (filters.stock_status && (surface === 'products' || surface === 'balances')) count += 1;
  if (filters.sort_option) count += 1;
  return count;
}

export type ActiveInventoryFilterChip = {
  key: string;
  label: string;
  clear: (prev: InventoryListFilters) => InventoryListFilters;
};

const STATUS_LABELS: Record<string, string> = {
  draft: 'مسودة',
  pending: 'معلّق',
  submitted: 'مُرسَل',
  approved: 'موافق عليه',
  rejected: 'مرفوض',
  fulfilled: 'منفّذ',
  completed: 'مكتمل',
  cancelled: 'ملغى',
  in_transit: 'قيد النقل',
  posted: 'مُرحّل',
  active: 'نشط',
  inactive: 'غير نشط',
};

export function getActiveInventoryFilterChips(
  surface: InventoryListSurface,
  filters: InventoryListFilters,
  warehouseName?: string,
): ActiveInventoryFilterChip[] {
  const chips: ActiveInventoryFilterChip[] = [];
  if (filters.status) {
    chips.push({
      key: 'status',
      label: STATUS_LABELS[filters.status] ?? filters.status,
      clear: (prev) => ({ ...prev, status: null }),
    });
  }
  if (filters.warehouse_id) {
    chips.push({
      key: 'warehouse',
      label: warehouseName ?? 'مخزن',
      clear: (prev) => ({ ...prev, warehouse_id: null }),
    });
  }
  if (filters.from_warehouse_id) {
    chips.push({
      key: 'from_warehouse',
      label: 'من مخزن',
      clear: (prev) => ({ ...prev, from_warehouse_id: null }),
    });
  }
  if (filters.to_warehouse_id) {
    chips.push({
      key: 'to_warehouse',
      label: 'إلى مخزن',
      clear: (prev) => ({ ...prev, to_warehouse_id: null }),
    });
  }
  if (filters.branch_id) {
    chips.push({
      key: 'branch_id',
      label: 'فرع محدد',
      clear: (prev) => ({ ...prev, branch_id: null }),
    });
  }
  if (filters.product_id) {
    chips.push({
      key: 'product',
      label: `منتج #${filters.product_id}`,
      clear: (prev) => ({ ...prev, product_id: null }),
    });
  }
  if (filters.movement_type) {
    chips.push({
      key: 'movement_type',
      label: inventoryMovementTypeLabel(filters.movement_type),
      clear: (prev) => ({ ...prev, movement_type: null }),
    });
  }
  if (filters.direction) {
    chips.push({
      key: 'direction',
      label: filters.direction === 'in' ? 'إدخال' : 'إخراج',
      clear: (prev) => ({ ...prev, direction: null }),
    });
  }
  if (filters.adjustment_type) {
    chips.push({
      key: 'adjustment_type',
      label: filters.adjustment_type === 'addition' ? 'إضافة' : 'خصم',
      clear: (prev) => ({ ...prev, adjustment_type: null }),
    });
  }
  if (filters.adjustment_reason) {
    const reasonLabels: Record<string, string> = {
      damage: 'تالف',
      loss: 'فقدان',
      found: 'عثر عليه',
      count: 'جرد',
      other: 'أخرى',
    };
    chips.push({
      key: 'adjustment_reason',
      label: reasonLabels[filters.adjustment_reason] ?? filters.adjustment_reason,
      clear: (prev) => ({ ...prev, adjustment_reason: null }),
    });
  }
  if (filters.is_active) {
    chips.push({
      key: 'is_active',
      label: filters.is_active === '1' ? 'نشطة' : 'متوقفة',
      clear: (prev) => ({ ...prev, is_active: null }),
    });
  }
  if (filters.low_stock_only && (surface === 'balances' || surface === 'reorderRules')) {
    chips.push({
      key: 'low_stock',
      label: 'مخزون منخفض',
      clear: (prev) => ({ ...prev, low_stock_only: false }),
    });
  }
  if (filters.stock_status && (surface === 'products' || surface === 'balances')) {
    const stockLabels: Record<string, string> = {
      low: 'مخزون منخفض',
      near_expiry: 'قريب الانتهاء',
      expired: 'منتهي الصلاحية',
      in: 'متوفر',
      out: 'نفد',
    };
    chips.push({
      key: 'stock_status',
      label: stockLabels[filters.stock_status] ?? filters.stock_status,
      clear: (prev) => ({ ...prev, stock_status: null }),
    });
  }
  if (filters.near_expiry_only && surface === 'expiry') {
    chips.push({
      key: 'near_expiry',
      label: 'قريب الانتهاء',
      clear: (prev) => ({ ...prev, near_expiry_only: false }),
    });
  }
  if (filters.expired_only && surface === 'expiry') {
    chips.push({
      key: 'expired',
      label: 'منتهي',
      clear: (prev) => ({ ...prev, expired_only: false }),
    });
  }
  if (filters.sort_option) {
    chips.push({
      key: 'sort_option',
      label: 'ترتيب مخصص',
      clear: (prev) => ({ ...prev, sort_option: null }),
    });
  }
  return chips;
}

export function inventoryFiltersToApiParams(
  surface: InventoryListSurface,
  filters: InventoryListFilters,
  scope: InventoryScopeContext,
): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  if (filters.status) params.status = filters.status;
  if (filters.warehouse_id && surface !== 'transfers') params.warehouse_id = filters.warehouse_id;
  if (filters.from_warehouse_id) params.from_warehouse_id = filters.from_warehouse_id;
  if (filters.to_warehouse_id) params.to_warehouse_id = filters.to_warehouse_id;
  if (filters.product_id) params.product_id = Number(filters.product_id);
  if (filters.movement_type) params.movement_type = filters.movement_type;
  if (filters.direction) params.direction = filters.direction;
  if (filters.adjustment_type) params.type = filters.adjustment_type;
  if (filters.adjustment_reason) params.reason = filters.adjustment_reason;
  if (filters.is_active != null && filters.is_active !== '') params.is_active = Number(filters.is_active);
  if (filters.date_from) {
    if (surface === 'movements') params.from = filters.date_from;
    else if (surface === 'requisitions') params.from_date = filters.date_from;
    else params.date_from = filters.date_from;
  }
  if (filters.date_to) {
    if (surface === 'movements') params.to = filters.date_to;
    else if (surface === 'requisitions') params.to_date = filters.date_to;
    else params.date_to = filters.date_to;
  }
  if (filters.low_stock_only && (surface === 'balances' || surface === 'reorderRules')) params.low_stock_only = 1;
  if (filters.stock_status && surface === 'balances') {
    if (filters.stock_status === 'low') params.low_stock_only = 1;
    if (filters.stock_status === 'near_expiry') params.near_expiry_only = 1;
    if (filters.stock_status === 'expired') params.expired_only = 1;
  }
  if (surface === 'expiry') {
    if (filters.expired_only) params.expired_only = 1;
    else if (filters.near_expiry_only) params.near_expiry_only = 1;
    else params.near_expiry_only = 1;
  }
  if (filters.stock_status && surface === 'products') {
    if (filters.stock_status === 'low') params.status = 'low_stock';
    else if (filters.stock_status === 'out') params.status = 'out_of_stock';
    else if (filters.stock_status === 'in') params.status = 'in_stock';
    else params.status = filters.stock_status;
  }
  if (filters.branch_id && scope.isGlobalView) {
    if (surface === 'transfers') params.from_branch_id = filters.branch_id;
    else params.branch_id = filters.branch_id;
  } else if (
    !scope.isGlobalView &&
    scope.effectiveBranchId &&
    (surface === 'requisitions' || surface === 'reorderRules')
  ) {
    params.branch_id = scope.effectiveBranchId;
  }
  if (filters.sort_option) {
    const [sortBy, sortDir] = filters.sort_option.split(':');
    if (sortBy) {
      params.sort_by = sortBy;
      params.sort_dir = sortDir || 'desc';
    }
  }
  return params;
}

export function warehouseListStats(items: { status?: string; products_count?: number | string | null }[]) {
  const active = items.filter((w) => w.status !== 'inactive').length;
  const productsTotal = items.reduce((sum, w) => sum + Number(w.products_count ?? 0), 0);
  return { total: items.length, active, inactive: Math.max(0, items.length - active), productsTotal };
}

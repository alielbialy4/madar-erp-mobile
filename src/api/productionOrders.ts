import { get, post, put } from './client';
import type { ListParams } from '@/types/api';

export interface ProductionOrderItem {
  id: string | number;
  ingredient_product_id?: number;
  ingredient?: { id: number; name?: string; unit?: string | null };
  unit?: { id: number; name?: string; factor_to_base?: number | string };
  required_base_quantity?: number | string;
  raw_material_id?: number;
  raw_material?: { id: number; name?: string; name_ar?: string };
  quantity?: number | string;
  unit_cost?: number | string;
  total_cost?: number | string;
}

export interface ProductionOrderRecord {
  id: string;
  reference_no?: string;
  reference_number?: string;
  status?: 'draft' | 'posted' | 'cancelled' | string;
  status_label_ar?: string;
  product?: { id: number; name?: string; name_ar?: string; unit?: string; sku?: string };
  warehouse?: { id: string; name?: string };
  target_warehouse?: { id: string; name?: string };
  quantity?: number | string;
  unit_cost?: number | string;
  total_cost?: number | string;
  batch_number?: string | null;
  manufacturing_date?: string | null;
  expiry_date?: string | null;
  notes?: string | null;
  created_at?: string;
  posted_at?: string;
  items?: ProductionOrderItem[];
}

export interface BomUnitOption {
  id: number;
  product_id?: number;
  name: string;
  factor_to_base: number | string;
  is_base?: boolean;
}

export interface BomProductSummary {
  product_id: number;
  name: string;
  unit?: string | null;
  product_role?: string | null;
  yield_quantity: string;
  has_bom: boolean;
  is_bom_active: boolean;
  active_components_count: number;
  total_components_count: number;
  estimated_batch_cost: string;
  estimated_unit_cost: string;
  items: Array<{
    id?: number | null;
    ingredient_product_id: number;
    ingredient_name?: string | null;
    ingredient_units?: BomUnitOption[];
    unit_id: number;
    unit_name?: string | null;
    quantity: string;
    waste_percentage?: string;
    is_active: boolean;
  }>;
}

export const productionOrdersAPI = {
  list: (params?: ListParams & { status?: string; search?: string }) =>
    get<Record<string, unknown>[]>('/production-orders', params),
  getById: (id: string) => get<ProductionOrderRecord>(`/production-orders/${id}`),
  create: (payload: {
    product_id: number;
    warehouse_id: string;
    target_warehouse_id?: string;
    quantity: number;
    batch_number?: string;
    manufacturing_date?: string;
    expiry_date?: string;
    notes?: string;
    branch_id?: string;
  }) => post<ProductionOrderRecord>('/production-orders', payload),
  postOrder: (id: string) => post<ProductionOrderRecord>(`/production-orders/${id}/post`),
  cancelOrder: (id: string) => post<ProductionOrderRecord>(`/production-orders/${id}/cancel`),
  listBoms: (params?: { search?: string; only_configured?: boolean }) =>
    get<BomProductSummary[]>('/production-orders/boms', params),
  saveBom: (
    productId: number,
    payload: {
      yield_quantity: number;
      is_active?: boolean;
      items: Array<{
        id?: number | null;
        ingredient_product_id: number;
        unit_id: number;
        quantity: number;
        waste_percentage?: number;
        is_active?: boolean;
      }>;
    },
  ) => put<BomProductSummary>(`/production-orders/boms/${productId}`, payload),
};

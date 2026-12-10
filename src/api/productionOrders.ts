import type { ApiEnvelope, ListParams } from '@/types/api';
import { get, post } from './client';

export type ProductionOrderStatus = 'draft' | 'posted' | 'cancelled';

export type ProductionOrderItem = {
  id: number;
  production_order_id: string;
  ingredient_product_id: number;
  unit_id?: number | null;
  required_base_quantity: number | string;
  unit_cost: number | string;
  total_cost: number | string;
  ingredient?: {
    id: number;
    name: string;
    unit?: string | null;
    avg_cost?: number | string | null;
    cost_price?: number | string | null;
  } | null;
  unit?: {
    id: number;
    name: string;
    factor_to_base?: number | string;
  } | null;
};

export type ProductionOrder = {
  id: string;
  branch_id: string;
  warehouse_id: string;
  target_warehouse_id?: string | null;
  product_id: number;
  variant_id?: string | null;
  quantity: number | string;
  total_cost: number | string;
  unit_cost: number | string;
  batch_number?: string | null;
  manufacturing_date?: string | null;
  expiry_date?: string | null;
  reference_no: string;
  status: ProductionOrderStatus;
  notes?: string | null;
  posted_at?: string | null;
  created_at?: string;
  items_count?: number;
  product?: {
    id: number;
    name: string;
    unit?: string | null;
    product_role?: string;
    track_expiry?: boolean;
  } | null;
  warehouse?: { id: string; name: string } | null;
  target_warehouse?: { id: string; name: string } | null;
  branch?: { id: string; name: string } | null;
  creator?: { id: number; name: string } | null;
  items?: ProductionOrderItem[];
};

export type ProductionOrderSummary = {
  total: number;
  draft: number;
  posted: number;
  cancelled: number;
};

export type CreateProductionOrderPayload = {
  warehouse_id: string;
  target_warehouse_id?: string | null;
  product_id: number;
  variant_id?: string | null;
  quantity: number;
  batch_number?: string | null;
  manufacturing_date?: string | null;
  expiry_date?: string | null;
  notes?: string | null;
  branch_id?: string | null;
};

export type ProductionOrderListEnvelope = ApiEnvelope<ProductionOrder[]> & {
  summary?: ProductionOrderSummary;
};

export const productionOrdersAPI = {
  list: (params?: ListParams) => get<ProductionOrder[]>('/production-orders', params) as Promise<ProductionOrderListEnvelope>,
  get: (id: string) => get<ProductionOrder>(`/production-orders/${id}`),
  create: (payload: CreateProductionOrderPayload) => {
    const { branch_id, ...body } = payload;
    return post<ProductionOrder>(
      '/production-orders',
      branch_id ? { ...body, branch_id } : body,
      branch_id ? { 'X-Branch-Id': String(branch_id) } : undefined,
    );
  },
  post: (id: string) => post<ProductionOrder>(`/production-orders/${id}/post`),
  cancel: (id: string) => post<ProductionOrder>(`/production-orders/${id}/cancel`),
};

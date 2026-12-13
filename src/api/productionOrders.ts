import { get, post } from './client';
import type { ListParams } from '@/types/api';

export interface ProductionOrderItem {
  id: string;
  raw_material_id?: number;
  raw_material?: { id: number; name?: string; name_ar?: string };
  quantity?: number;
  unit_cost?: number;
}

export interface ProductionOrderRecord {
  id: string;
  reference_number?: string;
  status?: 'draft' | 'posted' | 'cancelled' | string;
  status_label_ar?: string;
  product?: { id: number; name?: string; name_ar?: string; sku?: string };
  warehouse?: { id: string; name?: string };
  quantity?: number;
  unit_cost?: number;
  total_cost?: number;
  notes?: string;
  created_at?: string;
  posted_at?: string;
  items?: ProductionOrderItem[];
}

export const productionOrdersAPI = {
  list: (params?: ListParams & { status?: string; search?: string }) =>
    get<Record<string, unknown>[]>('/production-orders', params),
  getById: (id: string) => get<ProductionOrderRecord>(`/production-orders/${id}`),
  create: (payload: {
    product_id: number;
    warehouse_id: string;
    quantity: number;
    notes?: string;
  }) => post<ProductionOrderRecord>('/production-orders', payload),
  postOrder: (id: string) => post<ProductionOrderRecord>(`/production-orders/${id}/post`),
  cancelOrder: (id: string) => post<ProductionOrderRecord>(`/production-orders/${id}/cancel`),
};

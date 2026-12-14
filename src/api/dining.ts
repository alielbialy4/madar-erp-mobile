import type { DiningHall, DiningTable, SalePayload } from '@/types/api';
import { del, get, patch, post, put } from './client';

export interface TableOrderDraftItem {
  product_id: number;
  quantity: number;
  unit_id?: number | null;
  unit_price: number;
  discount?: number;
  variant_id?: string | null;
  selected_options?: { product_option_group_id: number; option_ids: number[] }[];
  notes?: string | null;
  client_cart_line_id?: string | null;
  kitchen_route_type?: 'screen' | 'printer' | 'none' | null;
  kitchen_station_id?: string | null;
  kitchen_printer_id?: string | null;
  kitchen_printed_quantity?: number;
  kitchen_printed_at?: string | null;
}

export interface TableOrderDraftPayload {
  price_defining_options_version?: number;
  /** Idempotency key for offline/retry drafts (optional). */
  client_op_id?: string | null;
  expected_sale_updated_at?: string | null;
  expected_cart_revision?: number | null;
  expected_order_id?: number | string | null;
  expected_table_generation?: number | null;
  items: TableOrderDraftItem[];
  subtotal?: number;
  tax?: number;
  discount?: number;
  promotion_discount?: number;
  coupon_id?: string | null;
  coupon_discount?: number;
  service_charge?: number;
  total?: number;
  customer_id?: number | null;
  notes?: string | null;
}

export const diningAPI = {
  listHalls: (branchId: string) => get<DiningHall[]>(`/branches/${branchId}/dining-halls`, undefined, { 'X-Branch-Id': branchId }),
  listHallsForPos: (branchId: string) => get<DiningHall[]>('/pos/dining-halls', undefined, { 'X-Branch-Id': branchId }),
  getHall: (id: string) => get<DiningHall>(`/dining-halls/${id}`),
  listTablesForHall: (hallId: string) => get<DiningTable[]>(`/dining-halls/${hallId}/tables`),
  listTablesForBranch: (branchId: string, status?: string) => get<{ tables: DiningTable[]; status_counts?: Record<string, number> }>('/pos/tables', status ? { status } : undefined, { 'X-Branch-Id': branchId }),
  getTable: (tableId: string) => get(`/tables/${tableId}`),
  getActiveOrder: (tableId: string) => get(`/pos/tables/${tableId}/order`),
  syncOrderDraft: (tableId: string, payload: TableOrderDraftPayload) => put(`/pos/tables/${tableId}/order/draft`, payload),
  settleOrder: (tableId: string, payload: Partial<SalePayload> & { client_op_id?: string }) => post(`/pos/tables/${tableId}/order/settle`, payload),
  dispatchKitchen: (tableId: string, payload: { client_op_id?: string | null } = {}) =>
    post(`/pos/tables/${tableId}/order/kitchen`, payload),
  reprintKitchen: (
    tableId: string,
    payload: { client_op_id?: string | null; sale_item_ids?: number[] } = {},
  ) => post(`/pos/tables/${tableId}/order/kitchen/reprint`, payload),
  transferOrder: (sourceTableId: string, targetTableId: string) => post(`/pos/tables/${sourceTableId}/transfer`, { target_table_id: targetTableId }),
  mergeOrder: (sourceTableId: string, targetTableId: string) => post(`/pos/tables/${sourceTableId}/merge`, { target_table_id: targetTableId }),
  unmergeOrder: (targetTableId: string, sourceTableId: string) =>
    post(`/pos/tables/${targetTableId}/unmerge`, { source_table_id: sourceTableId }),
  releaseForPos: (tableId: string) => post(`/pos/tables/${tableId}/release`),
  updateTableStatus: (tableId: string, status: string) => patch(`/tables/${tableId}/status`, { status }),
  createTable: (hallId: string, payload: Record<string, unknown>) =>
    post<DiningTable>(`/dining-halls/${hallId}/tables`, payload),
  updateTable: (tableId: string, payload: Record<string, unknown>) =>
    put<DiningTable>(`/tables/${tableId}`, payload),
  releaseTable: (tableId: string) => post(`/tables/${tableId}/release`),
  deleteTable: (tableId: string) => del(`/tables/${tableId}`),
  createHall: (branchId: string, payload: Record<string, unknown>) =>
    post(`/branches/${branchId}/dining-halls`, payload, { 'X-Branch-Id': branchId }),
  updateHall: (id: string, payload: Record<string, unknown>) => put(`/dining-halls/${id}`, payload),
  deleteHall: (id: string) => del(`/dining-halls/${id}`),
};

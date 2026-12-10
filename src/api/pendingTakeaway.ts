import { del, get, post, put } from './client';
import type { Customer, Sale } from '@/types/api';

export type PendingTakeawayDraftItem = {
  product_id: number;
  quantity: number;
  unit_id?: number | null;
  unit_price: number;
  discount?: number;
  variant_id?: string | null;
  selected_options?: { product_option_group_id: number; option_ids: number[] }[];
  client_cart_line_id?: string | null;
  kitchen_route_type?: 'screen' | 'printer' | 'none' | null;
  kitchen_station_id?: string | null;
  kitchen_printer_id?: string | null;
  kitchen_printed_quantity?: number;
  kitchen_printed_at?: string | null;
  notes?: string | null;
};

export type PendingTakeawayDraftPayload = {
  client_uuid?: string;
  client_op_id?: string | null;
  expected_sale_updated_at?: string | null;
  expected_cart_revision?: number | null;
  price_defining_options_version?: number;
  items: PendingTakeawayDraftItem[];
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
  pos_register_id?: string | null;
  register_session_id?: string | null;
  shift_id?: string | null;
  sale_date?: string;
};

export type PendingTakeawaySale = Record<string, unknown> & {
  id?: number;
  client_uuid?: string;
  invoice_number?: string | null;
  print_sequence?: number | string | null;
  status?: string | null;
  paid?: number | string | null;
  total?: number | string | null;
  subtotal?: number | string | null;
  tax?: number | string | null;
  discount?: number | string | null;
  promotion_discount?: number | string | null;
  coupon_discount?: number | string | null;
  coupon_id?: string | null;
  service_charge?: number | string | null;
  notes?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  cart_revision?: number | null;
  kitchen_status?: string | null;
  kitchen_sent_at?: string | null;
  customer_id?: number | null;
  customer?: Customer | null;
  items?: Record<string, unknown>[];
  branch_id?: string | null;
};

export type PendingKitchenDispatchResult = {
  sale_id?: number;
  mode?: string;
  action?: string;
  jobs_created?: number;
  watermark_advanced?: boolean;
  unprinted_quantity?: number;
  cart_revision?: number;
  code?: string;
};

export const pendingTakeawayAPI = {
  list: () => get<PendingTakeawaySale[]>('/pos/takeaway/pending'),
  get: (id: number) => get<PendingTakeawaySale>(`/pos/takeaway/pending/${id}`),
  create: (payload: PendingTakeawayDraftPayload) => post<PendingTakeawaySale>('/pos/takeaway/pending', payload),
  update: (id: number, payload: PendingTakeawayDraftPayload) =>
    put<PendingTakeawaySale>(`/pos/takeaway/pending/${id}`, payload),
  dispatchKitchen: (id: number, payload: { client_op_id?: string | null } = {}) =>
    post<PendingKitchenDispatchResult>(`/pos/takeaway/pending/${id}/kitchen`, payload),
  reprintKitchen: (
    id: number,
    payload: { client_op_id?: string | null; sale_item_ids?: number[] } = {},
  ) => post<PendingKitchenDispatchResult>(`/pos/takeaway/pending/${id}/kitchen/reprint`, payload),
  settle: (id: number, payload: Record<string, unknown>) =>
    post<Sale>(`/pos/takeaway/pending/${id}/settle`, payload),
  cancel: (
    id: number,
    payload: { client_op_id?: string | null; expected_cart_revision?: number | null } = {},
  ) => post<PendingTakeawaySale>(`/pos/takeaway/pending/${id}/cancel`, payload),
  removeLegacyHold: (id: number) => del(`/pos/hold-cart/${id}`),
};

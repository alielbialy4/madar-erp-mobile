import { get, post, put } from './client';
import { registerMoneyContextFields, type RegisterMoneyContextOverride } from '@/services/storage/registerSessionContext';
import { extractArray, extractData } from '@/utils/data';

export type PendingTakeawayDraftItem = {
  product_id: number;
  quantity: number;
  unit_id?: number | null;
  unit_price: number;
  discount?: number;
  variant_id?: string | null;
  selected_options?: Array<{ product_option_group_id: number; option_ids: number[] }>;
  notes?: string | null;
  client_cart_line_id?: string | null;
  kitchen_route_type?: 'screen' | 'printer' | 'none' | null;
  kitchen_printer_id?: string | null;
  kitchen_station_id?: string | null;
  kitchen_printed_quantity?: number;
  kitchen_printed_at?: string | null;
};

export type PendingTakeawayDraftPayload = {
  client_uuid?: string;
  client_op_id?: string | null;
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
};

export type PendingTakeawaySale = Record<string, unknown> & {
  id?: number;
  client_uuid?: string;
  invoice_number?: string | null;
  status?: string | null;
  paid?: number | string | null;
  total?: number | string | null;
  notes?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  cart_revision?: number | null;
  kitchen_status?: string | null;
  items?: unknown[];
  customer?: { id?: number; name?: string; phone?: string | null } | null;
};

export const pendingTakeawayAPI = {
  list: async (): Promise<PendingTakeawaySale[]> => {
    const res = await get<PendingTakeawaySale[]>('/pos/takeaway/pending');
    return extractArray<PendingTakeawaySale>(res);
  },

  get: async (id: number): Promise<PendingTakeawaySale> => {
    const res = await get<PendingTakeawaySale>(`/pos/takeaway/pending/${id}`);
    const data = extractData<PendingTakeawaySale>(res);
    if (!data) throw new Error('تعذر تحميل طلب التيك أواي المعلق');
    return data;
  },

  create: async (payload: PendingTakeawayDraftPayload): Promise<PendingTakeawaySale> => {
    const registerCtx = await registerMoneyContextFields(payload as RegisterMoneyContextOverride);
    const res = await post<PendingTakeawaySale>('/pos/takeaway/pending', { ...registerCtx, ...payload });
    const data = extractData<PendingTakeawaySale>(res);
    if (!data) throw new Error('تعذر إنشاء طلب التيك أواي المعلق');
    return data;
  },

  update: async (id: number, payload: PendingTakeawayDraftPayload): Promise<PendingTakeawaySale> => {
    const res = await put<PendingTakeawaySale>(`/pos/takeaway/pending/${id}`, payload);
    const data = extractData<PendingTakeawaySale>(res);
    if (!data) throw new Error('تعذر تحديث طلب التيك أواي المعلق');
    return data;
  },

  settle: async (id: number, payload: Record<string, unknown>): Promise<PendingTakeawaySale> => {
    const registerCtx = await registerMoneyContextFields(payload as RegisterMoneyContextOverride);
    const res = await post<PendingTakeawaySale>(`/pos/takeaway/pending/${id}/settle`, {
      ...registerCtx,
      ...payload,
    });
    const data = extractData<PendingTakeawaySale>(res);
    if (!data) throw new Error('تعذر تسوية طلب التيك أواي المعلق');
    return data;
  },

  cancel: async (
    id: number,
    payload: { client_op_id?: string | null; expected_cart_revision?: number | null } = {},
  ): Promise<PendingTakeawaySale> => {
    const res = await post<PendingTakeawaySale>(`/pos/takeaway/pending/${id}/cancel`, payload);
    const data = extractData<PendingTakeawaySale>(res);
    if (!data) throw new Error('تعذر إلغاء طلب التيك أواي المعلق');
    return data;
  },

  dispatchKitchen: async (id: number, payload: { client_op_id?: string | null } = {}) => {
    const res = await post<Record<string, unknown>>(`/pos/takeaway/pending/${id}/kitchen`, payload);
    return extractData<Record<string, unknown>>(res) ?? {};
  },

  reprintKitchen: async (
    id: number,
    payload: { client_op_id?: string | null; sale_item_ids?: number[] } = {},
  ) => {
    const res = await post<Record<string, unknown>>(`/pos/takeaway/pending/${id}/kitchen/reprint`, payload);
    return extractData<Record<string, unknown>>(res) ?? {};
  },

  offlineSync: async (payload: Record<string, unknown>) => {
    const res = await post<Record<string, unknown>>('/pos/takeaway/pending/offline-sync', payload);
    return extractData<Record<string, unknown>>(res) ?? (res as unknown as Record<string, unknown>);
  },
};

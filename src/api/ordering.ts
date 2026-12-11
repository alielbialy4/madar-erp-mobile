import { apiClient } from './client';
import { appendPickedImage } from './formData';
import { registerMoneyContextFields } from '@/services/storage/registerSessionContext';
import type { PickedImage } from '@/types/api';

export type StaffOrderingRequestItem = {
  product_name: string;
  quantity: number;
  unit_price: number;
  options_price: number;
  line_total: number;
  notes?: string | null;
};

export type StaffOrderingRequest = {
  id: string;
  public_id: string;
  status: string;
  fulfillment_status?: string | null;
  channel?: string;
  customer_name: string | null;
  customer_phone?: string | null;
  customer_notes: string | null;
  pickup_at?: string | null;
  delivery_address?: string | null;
  delivery_zone_id?: string | null;
  payment_method?: string | null;
  quoted_subtotal: number;
  quoted_tax: number;
  quoted_service_charge?: number;
  quoted_delivery_fee?: number;
  quoted_total: number;
  currency: string;
  table_was_occupied_at_submit: boolean;
  table: { name?: string | null; number?: string | number | null } | null;
  items: StaffOrderingRequestItem[];
  created_at?: string | null;
  reject_reason?: string | null;
  sale_id?: number | null;
  sale_paid?: number | null;
  sale_status?: string | null;
  awaiting_pos_settle?: boolean;
  awaiting_driver_cod?: boolean;
  awaiting_driver_settlement?: boolean;
  accept_error?: string | null;
  kitchen_dispatch_status?: string | null;
  kitchen_print_confirmed?: boolean;
};

export type StaffOrderingRequestPage = {
  data: StaffOrderingRequest[];
  meta: { next_cursor: string | null; has_more: boolean };
};

export type OrderingSettings = {
  id?: string;
  display_name_ar?: string | null;
  display_name_en?: string | null;
  slogan?: string | null;
  logo_url?: string | null;
  cover_url?: string | null;
  primary_color?: string | null;
  is_published?: boolean;
  dine_in_enabled?: boolean;
  pickup_enabled?: boolean;
  pickup_prep_minutes?: number;
  pickup_hours?: Record<string, unknown> | null;
  delivery_enabled?: boolean;
  delivery_prep_minutes?: number;
  delivery_min_order?: number;
  delivery_hours?: Record<string, unknown> | null;
  menu_category_order?: string[] | null;
};

export type OrderingQrToken = {
  id: string;
  channel?: string;
  dining_table_id: string | null;
  label: string | null;
  status: string;
  plain_token?: string;
  ordering_path?: string;
  dining_table?: {
    id: string;
    name: string | null;
    number: string | number | null;
    status: string;
  } | null;
};

export type OrderingAcceptResult = {
  request: StaffOrderingRequest;
  sale_id: number;
  kitchen_dispatched: boolean;
  kitchen_print_confirmed: boolean;
  warning: string | null;
};

function branchHeader(branchId?: string | null) {
  return branchId ? { headers: { 'X-Branch-Id': branchId } } : undefined;
}

export const orderingAPI = {
  async listRequests(params?: { status?: string; table_id?: string; channel?: string; cursor?: string }): Promise<StaffOrderingRequestPage> {
    const res = await apiClient.get('/ordering/requests', { params });
    const rows = Array.isArray(res.data?.data) ? (res.data.data as StaffOrderingRequest[]) : [];
    return {
      data: rows,
      meta: {
        next_cursor: (res.data?.meta?.next_cursor as string | null | undefined) ?? null,
        has_more: res.data?.meta?.has_more === true,
      },
    };
  },

  async getRequest(id: string): Promise<StaffOrderingRequest> {
    const res = await apiClient.get(`/ordering/requests/${id}`);
    return res.data.data as StaffOrderingRequest;
  },

  async markSeen(id: string): Promise<StaffOrderingRequest> {
    const res = await apiClient.post(`/ordering/requests/${id}/seen`);
    return res.data.data as StaffOrderingRequest;
  },

  async reject(id: string, reason?: string): Promise<StaffOrderingRequest> {
    const res = await apiClient.post(`/ordering/requests/${id}/reject`, reason ? { reason } : {});
    return res.data.data as StaffOrderingRequest;
  },

  async accept(
    id: string,
    expectedQuotedTotal: number,
    options?: { acknowledgePriceDecrease?: boolean },
  ): Promise<OrderingAcceptResult> {
    const moneyCtx = await registerMoneyContextFields();
    const res = await apiClient.post(`/ordering/requests/${id}/accept`, {
      expected_quoted_total: expectedQuotedTotal,
      acknowledge_price_decrease: options?.acknowledgePriceDecrease === true,
      ...moneyCtx,
    });
    return res.data.data as OrderingAcceptResult;
  },

  async markPreparing(id: string): Promise<StaffOrderingRequest> {
    return (await apiClient.post(`/ordering/requests/${id}/preparing`)).data.data as StaffOrderingRequest;
  },

  async markReady(id: string): Promise<StaffOrderingRequest> {
    return (await apiClient.post(`/ordering/requests/${id}/ready`)).data.data as StaffOrderingRequest;
  },

  async markCollected(id: string): Promise<StaffOrderingRequest> {
    return (await apiClient.post(`/ordering/requests/${id}/collected`)).data.data as StaffOrderingRequest;
  },

  async markOutForDelivery(id: string): Promise<StaffOrderingRequest> {
    return (await apiClient.post(`/ordering/requests/${id}/out-for-delivery`)).data.data as StaffOrderingRequest;
  },

  async syncDelivery(id: string): Promise<StaffOrderingRequest> {
    return (await apiClient.post(`/ordering/requests/${id}/sync-delivery`)).data.data as StaffOrderingRequest;
  },

  async getSettings(branchId?: string | null): Promise<{ data: OrderingSettings; meta: { feature_enabled?: boolean; branch_id?: string | null; public_origin?: string | null } }> {
    const res = await apiClient.get('/ordering/settings', branchHeader(branchId));
    return {
      data: (res.data?.data ?? {}) as OrderingSettings,
      meta: (res.data?.meta ?? {}) as { feature_enabled?: boolean; branch_id?: string | null; public_origin?: string | null },
    };
  },

  async previewMenu(branchId?: string | null): Promise<Record<string, unknown>> {
    const res = await apiClient.get('/ordering/settings/preview-menu', branchHeader(branchId));
    return (res.data?.data ?? res.data ?? {}) as Record<string, unknown>;
  },

  async updateSettings(
    payload: Partial<OrderingSettings> & { scope?: 'tenant' | 'branch'; preview_branch_id?: string | null },
    branchId?: string | null,
  ): Promise<OrderingSettings> {
    const res = await apiClient.put('/ordering/settings', payload, branchHeader(branchId));
    return res.data.data as OrderingSettings;
  },

  async uploadLogo(
    image: PickedImage,
    scope: 'tenant' | 'branch',
    branchId?: string | null,
  ): Promise<{ data: OrderingSettings; meta?: { logo_url?: string | null } }> {
    const fd = new FormData();
    appendPickedImage(fd, 'logo', image);
    fd.append('scope', scope);
    if (branchId) fd.append('preview_branch_id', branchId);
    const res = await apiClient.post('/ordering/settings/logo', fd, {
      headers: {
        'Content-Type': 'multipart/form-data',
        ...(branchId ? { 'X-Branch-Id': branchId } : {}),
      },
    });
    return {
      data: (res.data?.data ?? {}) as OrderingSettings,
      meta: res.data?.meta as { logo_url?: string | null } | undefined,
    };
  },

  async uploadCover(
    image: PickedImage,
    scope: 'tenant' | 'branch',
    branchId?: string | null,
  ): Promise<{ data: OrderingSettings; meta?: { cover_url?: string | null } }> {
    const fd = new FormData();
    appendPickedImage(fd, 'cover', image);
    fd.append('scope', scope);
    if (branchId) fd.append('preview_branch_id', branchId);
    const res = await apiClient.post('/ordering/settings/cover', fd, {
      headers: {
        'Content-Type': 'multipart/form-data',
        ...(branchId ? { 'X-Branch-Id': branchId } : {}),
      },
    });
    return {
      data: (res.data?.data ?? {}) as OrderingSettings,
      meta: res.data?.meta as { cover_url?: string | null } | undefined,
    };
  },

  async listQrTokens(branchId?: string | null): Promise<OrderingQrToken[]> {
    const res = await apiClient.get('/ordering/qr-tokens', branchHeader(branchId));
    return Array.isArray(res.data?.data) ? (res.data.data as OrderingQrToken[]) : [];
  },

  async createQrToken(
    payload: { channel: 'dine_in' | 'pickup' | 'delivery'; dining_table_id?: string; label?: string },
    branchId?: string | null,
  ): Promise<OrderingQrToken> {
    const res = await apiClient.post('/ordering/qr-tokens', payload, branchHeader(branchId));
    return res.data.data as OrderingQrToken;
  },

  async revokeQrToken(id: string, branchId?: string | null): Promise<OrderingQrToken> {
    const res = await apiClient.post(`/ordering/qr-tokens/${id}/revoke`, {}, branchHeader(branchId));
    return res.data.data as OrderingQrToken;
  },

  async regenerateQrToken(id: string, branchId?: string | null): Promise<OrderingQrToken> {
    const res = await apiClient.post(`/ordering/qr-tokens/${id}/regenerate`, {}, branchHeader(branchId));
    return res.data.data as OrderingQrToken;
  },
};

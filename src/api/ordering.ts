import { get, post, put } from './client';

export interface StaffOrderingRequestItem {
  id?: string;
  product_id: number;
  product_name?: string;
  quantity: number;
  unit_price?: number;
  line_total?: number;
  notes?: string;
}

export interface StaffOrderingRequest {
  id: string;
  request_number?: string;
  channel?: 'qr_table' | 'takeaway' | 'delivery' | string;
  status: string;
  dining_table_id?: string | null;
  dining_table?: { id: string; table_number?: string; name?: string } | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  quoted_total?: number;
  notes?: string | null;
  items?: StaffOrderingRequestItem[];
  created_at?: string;
}

export interface OrderingSettingsRecord {
  enabled?: boolean;
  accept_dine_in?: boolean;
  accept_takeaway?: boolean;
  accept_delivery?: boolean;
  require_phone?: boolean;
  auto_mark_seen?: boolean;
  public_slug?: string | null;
  welcome_message?: string | null;
}

export const orderingAPI = {
  listRequests: (params?: { status?: string; channel?: string; cursor?: string }) =>
    get<StaffOrderingRequest[]>('/ordering/requests', params),
  markSeen: (id: string) => post<StaffOrderingRequest>(`/ordering/requests/${id}/seen`),
  accept: (id: string, expectedQuotedTotal: number) =>
    post<{ request: StaffOrderingRequest; sale_id: number }>(`/ordering/requests/${id}/accept`, {
      expected_quoted_total: expectedQuotedTotal,
    }),
  reject: (id: string, reason?: string) =>
    post<StaffOrderingRequest>(`/ordering/requests/${id}/reject`, { reason }),
  getSettings: () => get<OrderingSettingsRecord>('/ordering/settings'),
  updateSettings: (payload: Partial<OrderingSettingsRecord>) =>
    put<OrderingSettingsRecord>('/ordering/settings', payload),
};

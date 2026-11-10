import { get, patch, post } from './client';

export type WaiterOrderItem = {
  product_id: number;
  quantity: number;
  unit_price?: number;
  notes?: string;
  variant_id?: string;
  unit_id?: number;
  unit_factor?: number;
  option_ids?: number[];
  selected_options?: {
    product_option_group_id: number;
    option_ids: number[];
  }[];
};

export type WaiterPaymentType =
  | 'cash'
  | 'card'
  | 'credit'
  | 'layaway'
  | 'split'
  | 'wallet'
  | 'electronic_wallet'
  | 'instapay'
  | 'bank_transfer'
  | 'payment_gateway'
  | string;

export type WaiterSettlePayload = {
  payment_type: WaiterPaymentType;
  paid: number;
  cash_tendered?: number;
  notes?: string;
  customer_id?: number;
  price_defining_options_version?: number;
  pos_register_id?: string;
  register_session_id?: string;
  payment_lines?: Array<{
    financial_account_id: string;
    vault_id?: string | null;
    amount: number;
    payment_method: string;
    reference?: string;
    client_line_id?: string;
  }>;
};

export const waiterAPI = {
  getTables: () => get<Record<string, unknown>[]>('/waiter/tables'),
  showOrder: (orderId: number) => get<Record<string, unknown>>(`/waiter/orders/${orderId}`),
  createOrder: (data: {
    table_id: string;
    items: WaiterOrderItem[];
    price_defining_options_version?: number;
    customer_id?: number;
    order_type: 'dine_in' | 'takeaway' | 'delivery';
  }) => post('/waiter/orders', data),
  addToOrder: (orderId: number, items: WaiterOrderItem[], priceDefiningOptionsVersion = 1) => post(`/waiter/orders/${orderId}/items`, { items, price_defining_options_version: priceDefiningOptionsVersion }),
  updateOrderStatus: (orderId: number, status: string) => patch(`/waiter/orders/${orderId}/status`, { status }),
  settleOrder: (orderId: number, data: WaiterSettlePayload) => post(`/waiter/orders/${orderId}/settle`, data),
};

import type { Customer, CustomerAddress, ListParams } from '@/types/api';
import { del, get, post, put } from './client';

export type CustomerPayload = {
  name: string;
  phone: string;
  email?: string;
  notes?: string;
  branch_id?: string | null;
  credit_limit?: number | null;
  additional_phones?: { phone: string; label?: string; notes?: string }[];
};

export type CustomerOpenDebts = {
  layaway_plans: { id: string; invoice_number?: string | null; remaining: number; next_due_date?: string | null }[];
  credit_sales: { id: number; invoice_number?: string | null; remaining: number; sale_date?: string | null }[];
};

export type CustomerPhoneLookupCustomer = Pick<Customer, 'id' | 'name'> & {
  phone?: string | null;
};

export type CustomerPhoneLookupData = {
  exists: boolean;
  exact_match: boolean;
  customers: CustomerPhoneLookupCustomer[];
  duplicate_phone_warning: string | null;
};

export type CustomerBalanceAdjustment = {
  amount: number;
  type: 'credit' | 'debit';
  notes: string;
};

export type CustomerPhoneRow = {
  id: string;
  phone: string;
  label?: string | null;
  notes?: string | null;
  is_primary?: boolean;
};

export type CustomerPhonePayload = {
  phone: string;
  label?: string | null;
  notes?: string | null;
  is_primary?: boolean;
};

export const customersAPI = {
  getAll: (params?: ListParams) => get<Customer[]>('/customers', params),
  getById: (id: number) => get<Customer>(`/customers/${id}`),
  create: (data: CustomerPayload) => post<Customer>('/customers', data),
  update: (id: number, data: Partial<CustomerPayload>) => put<Customer>(`/customers/${id}`, data),
  delete: (id: number) => del(`/customers/${id}`),
  getSales: (id: number, params?: ListParams) => get(`/customers/${id}/sales`, params),
  getDeliveries: (id: number, params?: ListParams) => get(`/customers/${id}/deliveries`, params),
  getPaymentHistory: (id: number) => get<{
    id: number;
    amount: number;
    type: string;
    entry_type: string;
    payment_method?: string | null;
    payment_date?: string | null;
    notes?: string | null;
    sale_id?: number | null;
    invoice_number?: string | null;
    vault_name?: string | null;
    created_at?: string | null;
  }[]>(`/customers/${id}/history`),
  addBalance: (id: number, payload: CustomerBalanceAdjustment) => post<Customer>(`/customers/${id}/balance`, payload),
  getLoyaltyTransactions: (id: number, params?: ListParams) => get(`/customers/${id}/loyalty-transactions`, params),
  adjustLoyalty: (id: number, payload: { points_delta: number; description?: string }) =>
    post(`/customers/${id}/loyalty/adjust`, payload),
  getAddresses: (id: number) => get<CustomerAddress[]>(`/customers/${id}/addresses`),
  addAddress: (id: number, payload: Partial<CustomerAddress>) => post(`/customers/${id}/addresses`, payload),
  updateAddress: (id: number, addressId: string, payload: Partial<CustomerAddress>) => put(`/customers/${id}/addresses/${addressId}`, payload),
  deleteAddress: (id: number, addressId: string) => del(`/customers/${id}/addresses/${addressId}`),
  setDefaultAddress: (id: number, addressId: string) => post(`/customers/${id}/addresses/${addressId}/default`),
  getPhones: (id: number) => get<CustomerPhoneRow[]>(`/customers/${id}/phones`),
  addPhone: (id: number, payload: CustomerPhonePayload) => post(`/customers/${id}/phones`, payload),
  updatePhone: (id: number, phoneId: string, payload: Partial<CustomerPhonePayload>) =>
    put(`/customers/${id}/phones/${phoneId}`, payload),
  deletePhone: (id: number, phoneId: string) => del(`/customers/${id}/phones/${phoneId}`),
  setDefaultPhone: (id: number, phoneId: string) => post(`/customers/${id}/phones/${phoneId}/default`),
  lookupForPos: (phone: string) => get<CustomerPhoneLookupData>('/pos/customers/lookup', { phone }),
  quickCreateForPos: (payload: CustomerPayload & { address?: Record<string, unknown> }) => post('/pos/customers/quick-create', payload),
  getOpenDebts: (id: number) => get<CustomerOpenDebts>(`/customers/${id}/open-debts`),
  recordDebtPayment: (
    id: number,
    payload: {
      amount: number;
      payment_method: string;
      financial_account_id?: string | null;
      vault_id?: string | null;
      sale_id?: number | null;
      notes?: string;
      idempotency_key?: string;
      pos_register_id?: string;
      register_session_id?: string;
    },
    branchId?: string | null,
  ) => post(`/customers/${id}/debt-payments`, payload, branchId ? { 'X-Branch-Id': branchId } : undefined),
};

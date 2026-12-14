import type { ApiEnvelope, FinancialAccount, FinancialAccountTransaction, ListParams } from '@/types/api';
import { get, post, put } from './client';

export type PaymentSource = FinancialAccount & {
  simple_type?: string | null;
  simple_type_label?: string | null;
  branch_id?: string | null;
  branch_name?: string | null;
  balance?: number | string | null;
  linked_vault_id?: string | null;
  is_available?: boolean;
  unavailable_reason?: string | null;
  selection_key?: string;
  is_cash?: boolean;
};

export type FinancialAccountTransactionPage = {
  data: FinancialAccountTransaction[];
  current_page?: number;
  last_page?: number;
  total?: number;
  per_page?: number;
};

export type ExternalMovementPayload = {
  branch_id?: string | null;
  amount: number | string;
  classification?: string;
  reference?: string;
  notes?: string;
  occurred_at?: string;
  idempotency_key: string;
};

export type SimpleCashAccountPayload = {
  name: string;
  branch_id?: string | null;
  opening_balance?: number | string | null;
  use_as_pos_drawer?: boolean;
  is_default?: boolean;
  is_active?: boolean;
  notes?: string | null;
};

export type SimplePaymentAccountPayload = {
  name: string;
  simple_payment_method: 'card' | 'instapay' | 'electronic_wallet' | 'bank_transfer' | 'payment_gateway';
  available_for_all_branches?: boolean;
  is_unlinked_main_account?: boolean;
  branch_ids?: string[];
  opening_balance?: number | string | null;
  is_default?: boolean;
  is_active?: boolean;
  notes?: string | null;
};

export type FinancialAccountUpdatePayload = {
  name: string;
  account_type: string;
  payment_method: string;
  provider_name?: string | null;
  identifier_type?: string | null;
  identifier_value?: string | null;
  currency: string;
  branch_scope: 'selected_branches' | 'all_branches';
  branch_ids?: string[];
  default_branch_ids?: string[];
  is_active?: boolean;
  is_default_global?: boolean;
  allow_negative?: boolean;
  allow_sales?: boolean;
  allow_refunds?: boolean;
  allow_expenses?: boolean;
  allow_payroll?: boolean;
  allow_supplier_payments?: boolean;
  allow_purchase_payments?: boolean;
  allow_deposits?: boolean;
  allow_withdrawals?: boolean;
  allow_transfers?: boolean;
  allow_manual_adjustments?: boolean;
  notes?: string | null;
};

export type CardSettlement = {
  id: string;
  branch_id: string;
  clearing_financial_account_id: string;
  bank_financial_account_id: string;
  fee_financial_account_id?: string | null;
  gross_amount: number | string;
  fee_amount?: number | string | null;
  difference_amount?: number | string | null;
  net_bank_amount: number | string;
  settlement_reference: string;
  settlement_date: string;
  notes?: string | null;
  status?: string | null;
  reversed_at?: string | null;
  reversal_reason?: string | null;
  clearing_account?: { id: string; name?: string | null } | null;
  bank_account?: { id: string; name?: string | null } | null;
  branch?: { id: string; name?: string | null } | null;
  creator?: { id: number; name?: string | null } | null;
  created_at?: string | null;
};

export type CardSettlementPayload = {
  branch_id: string;
  clearing_financial_account_id: string;
  bank_financial_account_id: string;
  fee_financial_account_id?: string | null;
  gross_amount: number | string;
  fee_amount?: number | string | null;
  difference_amount?: number | string | null;
  net_bank_amount?: number | string | null;
  settlement_reference: string;
  settlement_date: string;
  notes?: string | null;
  idempotency_key: string;
};

export const financialAccountsAPI = {
  list: (params?: ListParams) => get<FinancialAccount[]>('/financial-accounts', params),
  get: (id: string) => get<FinancialAccount>(`/financial-accounts/${id}`),
  createSimpleCash: (payload: SimpleCashAccountPayload) =>
    post<FinancialAccount>('/financial-accounts/simple-cash', payload),
  createSimplePayment: (payload: SimplePaymentAccountPayload) =>
    post<FinancialAccount>('/financial-accounts/simple-payment', payload),
  update: (id: string, payload: FinancialAccountUpdatePayload) =>
    put<FinancialAccount>(`/financial-accounts/${id}`, payload),
  activate: (id: string) => post<FinancialAccount>(`/financial-accounts/${id}/activate`),
  deactivate: (id: string) => post<FinancialAccount>(`/financial-accounts/${id}/deactivate`),
  available: (params: { branch_id: string; payment_method?: string; capability?: string }) =>
    get<FinancialAccount[]>('/financial-accounts/available', params),
  paymentSources: (params: {
    operation: string;
    branch_id?: string;
    amount?: number | string;
    original_financial_account_id?: string | null;
    include_unavailable?: boolean;
  }): Promise<ApiEnvelope<PaymentSource[]>> => get<PaymentSource[]>('/financial-accounts/payment-sources', params),
  transactions: (id: string, params?: ListParams) =>
    get<FinancialAccountTransactionPage>(`/financial-accounts/${id}/transactions`, params),
  revealIdentifier: (id: string) =>
    post<{ id: string; identifier_type?: string | null; identifier_value?: string | null; masked_identifier?: string | null }>(`/financial-accounts/${id}/reveal-identifier`),
  deposit: (id: string, payload: ExternalMovementPayload) =>
    post<FinancialAccountTransaction>(`/financial-accounts/${id}/deposit`, payload),
  withdraw: (id: string, payload: ExternalMovementPayload) =>
    post<FinancialAccountTransaction>(`/financial-accounts/${id}/withdraw`, payload),
  adjust: (id: string, payload: { branch_id: string; direction: 'in' | 'out'; amount: number | string; reason: string; idempotency_key: string }) =>
    post<FinancialAccountTransaction>(`/financial-accounts/${id}/adjust`, payload),
  transfer: (payload: { from_financial_account_id: string; to_financial_account_id: string; branch_id: string; amount: number | string; reference?: string; idempotency_key: string }) =>
    post<FinancialAccountTransaction>('/financial-accounts-transfer', payload),
  cardSettlements: (params?: { branch_id?: string }) =>
    get<CardSettlement[]>('/card-settlements', params),
  createCardSettlement: (payload: CardSettlementPayload) =>
    post<CardSettlement>('/card-settlements', payload),
  reverseCardSettlement: (id: string, reason: string) =>
    post<CardSettlement>(`/card-settlements/${id}/reverse`, { reason }),
};

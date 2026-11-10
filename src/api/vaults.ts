import type { ListParams, Vault } from '@/types/api';
import { del, get, post, put } from './client';

export type VaultTransaction = Record<string, unknown> & {
  id?: string | number;
  type?: string | null;
  amount?: string | number | null;
  description?: string | null;
  reference?: string | null;
  reference_no?: string | null;
  transaction_date?: string | null;
  created_at?: string | null;
  vault?: { name?: string | null } | null;
};

export type VaultDepositClassification =
  | 'customer_collection'
  | 'other_income'
  | 'refund_recovery'
  | 'other_external_source';

export type VaultWithdrawClassification = 'operating_expense' | 'other_external_use';

export type VaultDepositPayload = {
  amount: number;
  classification: VaultDepositClassification;
  branch_id?: string;
  date?: string;
  reference?: string;
  notes?: string;
  idempotency_key: string;
};

export type VaultWithdrawPayload = {
  amount: number;
  classification: VaultWithdrawClassification;
  branch_id?: string;
  date?: string;
  reference?: string;
  notes?: string;
  idempotency_key: string;
};

export type VaultTransferPayload = {
  from_vault_id: string;
  to_vault_id: string;
  amount: number;
  branch_id?: string;
  date?: string;
  reference?: string;
  notes?: string;
  idempotency_key: string;
};

export const vaultsAPI = {
  list: (params?: ListParams) => get<Vault[]>('/vaults', params),
  get: (id: string) => get<Vault>(`/vaults/${id}`),
  create: (payload: Record<string, unknown>) => post<Vault>('/vaults', payload),
  update: (id: string, payload: Record<string, unknown>) => put<Vault>(`/vaults/${id}`, payload),
  delete: (id: string) => del(`/vaults/${id}`),
  transactions: (vaultId: string, params?: ListParams) => get<VaultTransaction[]>(`/vaults/${vaultId}/transactions`, params),
  transactionsAll: (params?: ListParams) => get<VaultTransaction[]>('/vault-transactions', params),
  transactionById: (id: string) => get<VaultTransaction>(`/vault-transactions/${id}`),
  deposit: (vaultId: string, payload: VaultDepositPayload) =>
    post<VaultTransaction>(`/vaults/${vaultId}/deposit`, payload),
  withdraw: (vaultId: string, payload: VaultWithdrawPayload) =>
    post<VaultTransaction>(`/vaults/${vaultId}/withdraw`, payload),
  transfer: (payload: VaultTransferPayload) => post<VaultTransaction>('/vaults/transfer', payload),
};

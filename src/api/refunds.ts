import { get, post } from './client';

export const refundsAPI = {
  getAll: (params?: Record<string, unknown>) =>
    get<Record<string, unknown>[]>(
      '/refunds',
      params,
      params?.branch_id ? { 'X-Branch-Id': String(params.branch_id) } : undefined,
    ),
  getById: (id: number, branchId?: string | null) =>
    get<Record<string, unknown>>(`/refunds/${id}`, undefined, branchId ? { 'X-Branch-Id': branchId } : undefined),
  cancel: (id: number, branchId?: string | null) =>
    post<Record<string, unknown>>(`/refunds/${id}/cancel`, {}, branchId ? { 'X-Branch-Id': branchId } : undefined),
};

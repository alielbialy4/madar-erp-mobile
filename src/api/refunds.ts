import { get, post } from './client';

export const refundsAPI = {
  getAll: (params?: Record<string, unknown>) => get<Record<string, unknown>[]>('/refunds', params),
  getById: (id: number) => get<Record<string, unknown>>(`/refunds/${id}`),
  cancel: (id: number) => post<Record<string, unknown>>(`/refunds/${id}/cancel`, {}),
};

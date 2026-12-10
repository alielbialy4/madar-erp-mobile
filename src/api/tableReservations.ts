import { get, post, put } from './client';
import type { Customer, DiningTable } from '@/types/api';

export type TableReservationStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';

export type TableReservation = {
  id: string;
  branch_id: string;
  dining_table_id: string;
  customer_id?: number | null;
  reserved_from: string;
  reserved_to?: string | null;
  status: TableReservationStatus;
  notes?: string | null;
  dining_table?: DiningTable & { dining_hall?: { id: string; name: string } | null };
  customer?: Customer | null;
};

export type TableReservationListParams = {
  status?: string;
  table_id?: string;
  from?: string;
  to?: string;
  per_page?: number;
};

export const tableReservationsAPI = {
  list: (branchId: string, params?: TableReservationListParams) =>
    get<{ reservations: TableReservation[]; pagination?: Record<string, unknown> }>(
      `/branches/${branchId}/table-reservations`,
      params,
      { 'X-Branch-Id': branchId },
    ),
  create: (
    branchId: string,
    payload: {
      dining_table_id: string;
      customer_id?: number | null;
      reserved_from: string;
      reserved_to?: string | null;
      status?: TableReservationStatus;
      notes?: string | null;
    },
  ) =>
    post<TableReservation>(`/branches/${branchId}/table-reservations`, payload, {
      'X-Branch-Id': branchId,
    }),
  update: (
    id: string,
    payload: {
      customer_id?: number | null;
      reserved_from?: string;
      reserved_to?: string | null;
      status?: TableReservationStatus;
      notes?: string | null;
    },
  ) => put<TableReservation>(`/table-reservations/${id}`, payload),
  cancel: (id: string) => post<TableReservation>(`/table-reservations/${id}/cancel`, {}),
};

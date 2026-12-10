import type { ListParams } from '@/types/api';
import { del, get, post, put } from './client';

export type DriverCompensationType =
  | 'delivery_fee_only'
  | 'delivery_fee_percentage'
  | 'fixed_amount_per_order'
  | 'fixed_salary'
  | 'fixed_salary_plus_delivery_fee'
  | 'fixed_salary_plus_delivery_percentage'
  | 'fixed_salary_plus_fixed_per_order'
  | 'manual';

export type DriverPayload = {
  name: string;
  phone: string;
  branch_id?: string;
  vehicle_info?: string | null;
  vehicle_plate?: string | null;
  status?: 'available' | 'busy' | 'offline' | string;
  is_active?: boolean;
  compensation_type?: DriverCompensationType;
  fixed_salary_amount?: number | null;
  fixed_salary_period?: 'daily' | 'weekly' | 'monthly' | null;
  delivery_fee_percentage?: number | null;
  fixed_amount_per_order?: number | null;
  compensation_notes?: string | null;
};

export const driversAPI = {
  getAll: (params?: ListParams) => get('/drivers', params),
  getActive: (params?: ListParams) => get('/drivers/all', params),
  getById: (id: string) => get(`/drivers/${id}`),
  create: (data: DriverPayload) => post('/drivers', data),
  update: (id: string, data: DriverPayload) => put(`/drivers/${id}`, data),
  toggleStatus: (id: string) => post(`/drivers/${id}/toggle`),
  delete: (id: string) => del(`/drivers/${id}`),
};

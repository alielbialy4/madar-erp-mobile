import type { ListParams } from '@/types/api';
import { get, post, put } from './client';

export type Employee = {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
  employee_type?: 'commission' | 'salary' | 'hybrid' | string | null;
  base_salary?: string | number | null;
  commission?: string | number | null;
  bank_transfer?: string | number | null;
  employment_status?: string | null;
  job_title?: string | null;
  department?: string | null;
  shift_start?: string | null;
  shift_end?: string | null;
  late_grace_minutes?: number | null;
  late_deduction_per_minute?: string | number | null;
  absence_deduction_amount?: string | number | null;
  branch_ids?: string[];
  can_login?: boolean;
  is_active?: number | string | boolean;
  approved?: number | string | boolean;
};

/** Staff HR employees — matches web `api/employees` → `/mcp/employees`. */
export const employeesAPI = {
  getAll: (params?: ListParams & Record<string, unknown>) => get<Employee[]>('/mcp/employees', params),
  getById: (id: number) => get<Employee>(`/mcp/employees/${id}`),
  create: (data: Record<string, unknown>) => post<Employee>('/mcp/employees', data),
  update: (id: number, data: Record<string, unknown>) => put<Employee>(`/mcp/employees/${id}`, data),
  updatePassword: (data: { employee_id: number; password: string }) =>
    put('/mcp/employees/update-password', data),
  block: (id: number) => post(`/mcp/employees/block/${id}`),
};

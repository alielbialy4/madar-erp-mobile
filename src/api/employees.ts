import { get, post, put } from './client';
import { extractData } from '@/utils/data';

export type McpEmployee = {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
  user_type?: string | null;
  approved?: number | boolean;
  is_active?: number | boolean;
  can_login?: boolean;
  employee_type?: 'salary' | 'commission' | 'hybrid' | string | null;
  base_salary?: number | string | null;
  commission?: number | string | null;
  commission_rate?: number | string | null;
  bank_transfer?: number | string | null;
  employment_status?: 'active' | 'on_leave' | 'suspended' | 'terminated' | string | null;
  hire_date?: string | null;
  termination_date?: string | null;
  job_title?: string | null;
  department?: string | null;
  work_days?: string[] | null;
  shift_start?: string | null;
  shift_end?: string | null;
  late_grace_minutes?: number | null;
  late_deduction_per_minute?: number | string | null;
  absence_deduction_amount?: number | string | null;
  branch_ids?: string[];
  roles?: string[];
  has_profile?: boolean;
};

export const employeesAPI = {
  list: (params?: Record<string, unknown>) =>
    get<McpEmployee[]>('/mcp/employees', { with_profile_only: false, ...params }),
  get: async (id: number): Promise<McpEmployee | null> => {
    const response = await get<unknown>(`/mcp/employees/${id}`);
    const raw = response as { result?: { data?: McpEmployee }; data?: McpEmployee };
    return raw?.result?.data ?? extractData<McpEmployee>(response as never) ?? null;
  },
  create: (data: Record<string, unknown>) => post<McpEmployee>('/mcp/employees', data),
  update: (id: number, data: Record<string, unknown>) => put<McpEmployee>(`/mcp/employees/${id}`, data),
  updatePassword: (payload: { employee_id: number; password: string }) =>
    put('/mcp/employees/update-password', payload),
  block: (id: number) => post(`/mcp/employees/block/${id}`, {}),
};

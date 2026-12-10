import { del, get, post } from './client';
import type { ListParams } from '@/types/api';

export type ClientDiagnosticRow = {
  id: string;
  branch_id?: string | null;
  branch?: { id: string; name: string } | null;
  user_id?: number | null;
  support_code?: string | null;
  session_id?: string | null;
  device_id?: string | null;
  client_version?: string | null;
  source?: string | null;
  severity?: 'warning' | 'error' | 'critical' | string | null;
  category?: string | null;
  code?: string | null;
  message?: string | null;
  stack?: string | null;
  route?: string | null;
  online?: boolean | null;
  client_uuid?: string | null;
  metadata?: Record<string, unknown> | null;
  occurred_at?: string | null;
  created_at?: string | null;
};

export type ClientDiagnosticSummary = {
  total: number;
  critical: number;
  affected_devices: number;
  top_codes: { code: string; count: number }[];
};

export const clientDiagnosticsAPI = {
  list: (params?: ListParams & { severity?: string; category?: string; search?: string }) =>
    get<ClientDiagnosticRow[]>('/client-diagnostics', params) as Promise<{
      status: string;
      data: ClientDiagnosticRow[];
      summary?: ClientDiagnosticSummary;
      pagination?: { total?: number; per_page?: number; current_page?: number; last_page?: number };
    }>,
  show: (id: string) =>
    get<ClientDiagnosticRow>(`/client-diagnostics/${id}`) as Promise<{
      status: string;
      data: ClientDiagnosticRow;
      timeline?: ClientDiagnosticRow[];
    }>,
  destroy: (id: string) => del(`/client-diagnostics/${id}`),
  purge: (
    payload: Record<string, unknown> & {
      mode: 'selected' | 'filtered' | 'unimportant';
      confirm: true;
      ids?: string[];
    },
  ) => post<{ deleted?: number }>('/client-diagnostics/purge', payload),
};

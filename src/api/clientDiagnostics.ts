import { del, get, post } from './client';

export type ClientDiagnosticRow = {
  id: string;
  code?: string;
  severity?: string;
  message?: string;
  device_name?: string;
  device_id?: string;
  app_version?: string;
  platform?: string;
  branch?: { id: string; name: string } | null;
  created_at?: string;
  updated_at?: string;
  context?: Record<string, unknown>;
  [key: string]: unknown;
};

export type ClientDiagnosticListResponse = {
  status: 'success';
  data: ClientDiagnosticRow[];
  summary: {
    total: number;
    critical: number;
    affected_devices: number;
    top_codes: Array<{ code: string; count: number }>;
  };
  pagination: {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
  };
};

export type ClientDiagnosticPurgePayload = {
  mode: 'selected' | 'filtered' | 'unimportant';
  confirm: true;
  ids?: string[];
} & Record<string, unknown>;

export const clientDiagnosticsAPI = {
  list: async (params?: Record<string, unknown>): Promise<ClientDiagnosticListResponse> => {
    const response = await get<ClientDiagnosticRow[]>('/client-diagnostics', params);
    return response as unknown as ClientDiagnosticListResponse;
  },
  show: async (id: string) => {
    const response = await get<ClientDiagnosticRow>(`/client-diagnostics/${id}`);
    return response as unknown as {
      status: 'success';
      data: ClientDiagnosticRow;
      timeline?: ClientDiagnosticRow[];
    };
  },
  destroy: async (id: string) => del(`/client-diagnostics/${id}`),
  purge: async (payload: ClientDiagnosticPurgePayload) => post('/client-diagnostics/purge', payload),
};

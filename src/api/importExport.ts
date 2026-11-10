import { apiClient, get, post } from './client';

export type ImportExportOperation = {
  id: string;
  type: 'import' | 'export';
  module_key: string;
  status: string;
  mode?: string;
  commit_policy?: string;
  format?: string;
  filename?: string;
  processed: number;
  total: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  next: boolean;
  already_processing?: boolean;
  error_message?: string | null;
  preview_sample?: Array<Record<string, unknown>>;
  summary?: Record<string, number>;
  download_ready?: boolean;
};

export type ImportExportModuleInfo = {
  key: string;
  risk_class: string;
  commit_policy: string;
  supports_import: boolean;
  supports_export: boolean;
  sheets: string[];
  columns: Array<{ key: string; type: string; required: boolean; export_only: boolean }>;
};

const base = '/import-export';

export const importExportAPI = {
  modules: () => get<{ modules?: ImportExportModuleInfo[] } | ImportExportModuleInfo[]>(`${base}/modules`),
  jobs: (params?: Record<string, string>) => get(`${base}/jobs`, params),
  job: (id: string) => get<ImportExportOperation>(`${base}/jobs/${id}`),
  startExport: (
    moduleKey: string,
    body: {
      format: 'csv' | 'xlsx';
      scope: 'current_view' | 'selected' | 'all';
      filters?: Record<string, unknown>;
      selected_ids?: Array<string | number>;
    },
  ) => post<ImportExportOperation>(`${base}/modules/${moduleKey}/export`, body),
  processNextChunk: (id: string) => post<ImportExportOperation>(`${base}/jobs/${id}/process-next-chunk`),
  processPreviewChunk: (id: string) => post<ImportExportOperation>(`${base}/jobs/${id}/process-preview-chunk`),
  confirm: (id: string) => post<ImportExportOperation>(`${base}/jobs/${id}/confirm`),
  upload: async (moduleKey: string, formData: FormData) => {
    const response = await apiClient.post(`${base}/modules/${moduleKey}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  downloadResultBlob: async (id: string) => {
    const response = await apiClient.get(`${base}/jobs/${id}/download`, {
      responseType: 'blob',
      headers: { Accept: '*/*' },
    });
    return response.data as Blob;
  },
  downloadErrorsBlob: async (id: string) => {
    const response = await apiClient.get(`${base}/jobs/${id}/errors`, {
      responseType: 'blob',
      headers: { Accept: '*/*' },
    });
    return response.data as Blob;
  },
  downloadTemplateBlob: async (moduleKey: string, format: 'csv' | 'xlsx' = 'csv') => {
    const response = await apiClient.get(`${base}/modules/${moduleKey}/template`, {
      params: { format },
      responseType: 'blob',
      headers: { Accept: '*/*' },
    });
    return response.data as Blob;
  },
};

/** Sequential chunk loop — never parallel. Safe to resume after interruption. */
export async function runImportExportChunkLoop(
  start: ImportExportOperation,
  process: (id: string) => Promise<ImportExportOperation>,
  onProgress?: (op: ImportExportOperation) => void,
  maxRetries = 3,
): Promise<ImportExportOperation> {
  let op = start;
  while (op.next) {
    let attempt = 0;
    let lastErr: unknown;
    while (attempt < maxRetries) {
      try {
        op = await process(op.id);
        onProgress?.(op);
        if (op.already_processing) {
          await new Promise((r) => setTimeout(r, 800));
        }
        lastErr = undefined;
        break;
      } catch (e) {
        lastErr = e;
        attempt += 1;
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
    }
    if (lastErr) throw lastErr;
    if (!op.next) break;
  }
  return op;
}

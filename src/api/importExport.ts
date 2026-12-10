import { apiClient } from './client';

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
  modules: () =>
    apiClient.get<{ data: ImportExportModuleInfo[] }>(`${base}/modules`).then((r) => r.data),
  jobs: (params?: Record<string, string>) =>
    apiClient.get<{ data: ImportExportOperation[] }>(`${base}/jobs`, { params }).then((r) => r.data),
  job: (id: string) =>
    apiClient.get<{ data: ImportExportOperation }>(`${base}/jobs/${id}`).then((r) => r.data),
  downloadTemplate: (moduleKey: string, format: 'csv' | 'xlsx' = 'csv') =>
    apiClient.get<Blob>(`${base}/modules/${moduleKey}/template`, {
      params: { format },
      responseType: 'blob',
    }),
  uploadWebFile: (moduleKey: string, file: File, mode: string) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('mode', mode);
    return apiClient
      .post<{ data: ImportExportOperation }>(`${base}/modules/${moduleKey}/upload`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  processPreviewChunk: (id: string) =>
    apiClient
      .post<{ data: ImportExportOperation }>(`${base}/jobs/${id}/process-preview-chunk`)
      .then((r) => r.data),
  confirm: (id: string) =>
    apiClient.post<{ data: ImportExportOperation }>(`${base}/jobs/${id}/confirm`).then((r) => r.data),
  processNextChunk: (id: string) =>
    apiClient
      .post<{ data: ImportExportOperation }>(`${base}/jobs/${id}/process-next-chunk`)
      .then((r) => r.data),
  startExport: (
    moduleKey: string,
    body: {
      format: 'csv' | 'xlsx';
      scope: 'current_view' | 'selected' | 'all';
      filters?: Record<string, unknown>;
      selected_ids?: Array<string | number>;
    },
  ) =>
    apiClient
      .post<{ data: ImportExportOperation }>(`${base}/modules/${moduleKey}/export`, body)
      .then((r) => r.data),
  downloadResult: (id: string) =>
    apiClient.get<Blob>(`${base}/jobs/${id}/download`, { responseType: 'blob' }),
  downloadErrors: (id: string) =>
    apiClient.get<Blob>(`${base}/jobs/${id}/errors`, { responseType: 'blob' }),
};

export async function runImportExportChunkLoop(
  start: ImportExportOperation,
  process: (id: string) => Promise<{ data: ImportExportOperation }>,
  onProgress?: (op: ImportExportOperation) => void,
  maxRetries = 3,
): Promise<ImportExportOperation> {
  let op = start;
  while (op.next) {
    let attempt = 0;
    let lastErr: unknown;
    while (attempt < maxRetries) {
      try {
        const res = await process(op.id);
        op = res.data;
        onProgress?.(op);
        if (op.already_processing) {
          await new Promise((r) => setTimeout(r, 800));
        }
        lastErr = undefined;
        break;
      } catch (e) {
        lastErr = e;
        const delayMs = 500 * (attempt + 1);
        attempt += 1;
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
    if (lastErr) throw lastErr;
    if (!op.next) break;
  }
  return op;
}

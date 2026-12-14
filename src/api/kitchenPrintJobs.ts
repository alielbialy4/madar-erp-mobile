import { get, post } from './client';

export type KitchenPrintJobStatus = 'pending' | 'processing' | 'printed' | 'failed' | 'cancelled';

export type KitchenPrintHealthStatus = 'healthy' | 'warning' | 'critical';

export type KitchenPrintHealthAlert = {
  id: string;
  type: string;
  severity: 'medium' | 'high' | string;
  title: string;
  message: string;
  action?: { label?: string; kind?: string; station_id?: string | null } | null;
};

export type KitchenPrintHealthStation = {
  station: { id: string | null; name: string; code?: string | null; color?: string | null; branch_id?: string | null };
  printer_name: string | null;
  auto_print_enabled: boolean;
  status: KitchenPrintHealthStatus;
  pending_count: number;
  processing_count: number;
  failed_count: number;
  stuck_count: number;
  last_success_at: string | null;
  last_error: string | null;
};

export type KitchenPrintWorker = {
  id: string;
  branch_id: string | null;
  device_id: string;
  device_name: string | null;
  platform: string | null;
  app_version: string | null;
  current_printer_name: string | null;
  status: 'online' | 'offline' | 'degraded' | string;
  last_seen_at: string | null;
  last_seen_seconds_ago: number | null;
  last_job_id: string | null;
  last_job_at: string | null;
  last_error: string | null;
};

export type KitchenPrintHealthReport = {
  summary: {
    status: KitchenPrintHealthStatus;
    pending_count: number;
    processing_count: number;
    failed_count: number;
    cancelled_count: number;
    stuck_count: number;
    printed_today: number;
    last_success_at: string | null;
    online_workers: number;
    offline_workers: number;
    recent_failed_count: number;
    queue_enabled: boolean;
  };
  stations: KitchenPrintHealthStation[];
  workers: KitchenPrintWorker[];
  alerts: KitchenPrintHealthAlert[];
};

export const kitchenPrintJobsAPI = {
  list: (params?: {
    status?: KitchenPrintJobStatus | 'all';
    station_id?: string;
    branch_id?: string;
    only_stuck?: boolean;
    per_page?: number;
    page?: number;
  }) => get('/kitchen-print-jobs', params),
  retry: (id: string) => post(`/kitchen-print-jobs/${id}/retry`),
  cancel: (id: string, payload?: { reason?: string }) => post(`/kitchen-print-jobs/${id}/cancel`, payload ?? {}),
  retryFailedBulk: () => post('/kitchen-print-jobs/retry-failed-bulk'),
  requeueStuckBulk: () => post('/kitchen-print-jobs/requeue-stuck'),
  health: (params?: { branch_id?: string }) => get<KitchenPrintHealthReport>('/kitchen-print-jobs/health', params),
  reprintOrder: (saleId: number, payload?: { sale_item_ids?: number[] }) =>
    post(`/kitchen/orders/${saleId}/reprint`, payload ?? {}),
};

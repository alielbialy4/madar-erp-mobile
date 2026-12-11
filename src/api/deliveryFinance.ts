import type { ListParams } from '@/types/api';
import { get } from './client';
import { downloadApiFileToDevice, type SavedFileResult } from '@/utils/fileTransfer';

export type DeliveryFinanceDriverDetail = Record<string, unknown> & {
  driver?: {
    id?: string | number;
    name?: string | null;
    phone?: string | null;
    branch_name?: string | null;
    is_active?: boolean | null;
  } | null;
  outstanding?: Record<string, unknown> | null;
  performance?: Record<string, unknown> | null;
  settlement_delay?: Record<string, unknown> | null;
  outstanding_deliveries?: Record<string, unknown>[];
  recent_settlements?: Record<string, unknown>[];
  alerts?: Record<string, unknown>[];
  risk_level?: string | null;
};

export const DELIVERY_FINANCE_RISK_LABELS: Record<string, string> = {
  none: 'بدون مخاطرة',
  low: 'منخفضة',
  medium: 'متوسطة',
  high: 'مرتفعة',
};

export const DELIVERY_FINANCE_RISK_REASON_LABELS: Record<string, string> = {
  overdue_more_than_48h: 'عهدة متأخرة أكثر من 48 ساعة',
  overdue_more_than_24h: 'عهدة متأخرة أكثر من 24 ساعة',
  too_many_unsettled: 'عدد كبير من الطلبات غير المسوّاة (5+)',
  multiple_unsettled: 'عدة طلبات غير مسوّاة (3+)',
  too_many_failed_cod: 'تكرار فشل تحصيل COD (3+)',
  has_failed_cod: 'فشل تحصيل COD',
  has_outstanding_within_24h: 'عهدة قائمة خلال 24 ساعة',
};

export const DELIVERY_FINANCE_SEVERITY_LABELS: Record<string, string> = {
  high: 'عالي',
  medium: 'متوسط',
  low: 'منخفض',
};

export const DELIVERY_FINANCE_ALERT_TYPE_LABELS: Record<string, string> = {
  overdue_driver_collection: 'تحصيل متأخر من مندوب',
  high_driver_liability: 'عهدة مرتفعة على مندوب',
  settlement_difference: 'فرق في تسوية مندوب',
  repeated_failed_cod: 'فشل تحصيل متكرر',
  branch_high_exposure: 'مديونية مرتفعة على الفرع',
  no_recent_settlement: 'لا توجد تسوية حديثة',
};

export const deliveryFinanceAPI = {
  dashboard: (params?: ListParams) => get('/delivery-finance/dashboard', params),
  liabilities: (params?: ListParams) => get('/delivery-finance/liabilities', params),
  settlements: (params?: ListParams) => get('/delivery-finance/settlements', params),
  alerts: (params?: ListParams) => get('/delivery-finance/alerts', params),
  driverDetail: (driverId: string, params?: ListParams) =>
    get<DeliveryFinanceDriverDetail>(`/delivery-finance/drivers/${driverId}`, params),
  downloadLiabilitiesCsvToDevice: (params?: ListParams): Promise<SavedFileResult> =>
    downloadApiFileToDevice(
      '/delivery-finance/export/liabilities',
      `driver_liabilities_${new Date().toISOString().slice(0, 10)}.csv`,
      { params },
    ),
  downloadSettlementsCsvToDevice: (params?: ListParams): Promise<SavedFileResult> =>
    downloadApiFileToDevice(
      '/delivery-finance/export/settlements',
      `driver_settlements_${new Date().toISOString().slice(0, 10)}.csv`,
      { params },
    ),
  downloadAlertsCsvToDevice: (params?: ListParams): Promise<SavedFileResult> =>
    downloadApiFileToDevice(
      '/delivery-finance/export/alerts',
      `delivery_finance_alerts_${new Date().toISOString().slice(0, 10)}.csv`,
      { params },
    ),
};

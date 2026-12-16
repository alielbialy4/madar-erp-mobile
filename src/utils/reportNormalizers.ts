import { extractArray, extractData, extractPagination } from '@/utils/data';
import { paymentTypeLabel } from '@/utils/paymentLabels';
import { inventoryStatusLabel } from '@/utils/inventoryLabels';
import type { PaginationMeta } from '@/types/api';

export const REPORT_FALLBACK = {
  unspecified: 'غير محدد',
  deletedProduct: 'منتج محذوف',
  unspecifiedCustomer: 'عميل غير محدد',
  unspecifiedSupplier: 'مورد غير محدد',
  unspecifiedCashier: 'كاشير غير محدد',
  unspecifiedDriver: 'سائق غير محدد',
  unspecifiedWaiter: 'نادل غير محدد',
} as const;

const NAME_KEYS = [
  'name',
  'product_name',
  'customer_name',
  'supplier_name',
  'cashier_name',
  'waiter_name',
  'driver_name',
  'warehouse_name',
  'branch_name',
  'category_name',
  'title',
  'label',
];

export function reportName(value: unknown, fallback: string = REPORT_FALLBACK.unspecified): string {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value);
}

export function reportAmount(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : 0;
  return Number.isFinite(n) ? n : 0;
}

export function reportRows(payload: unknown, keys: string[]): Record<string, unknown>[] {
  if (!payload) return [];
  const data = extractData<Record<string, unknown>>(payload as never);
  const root = (data ?? payload) as Record<string, unknown>;
  if (!root || typeof root !== 'object') return [];
  for (const key of keys) {
    const candidate = root[key];
    if (Array.isArray(candidate)) return normalizeReportRows(candidate as Record<string, unknown>[]);
  }
  const direct = extractArray<Record<string, unknown>>(payload);
  if (direct.length) return normalizeReportRows(direct);
  if (Array.isArray(root)) return normalizeReportRows(root as Record<string, unknown>[]);
  return [];
}

export function extractArrayFromEnvelope(payload: unknown): Record<string, unknown>[] {
  if (!payload) return [];
  const data = extractData<unknown>(payload as never) ?? (payload as { data?: unknown }).data;
  if (Array.isArray(data)) return normalizeReportRows(data as Record<string, unknown>[]);
  return [];
}

export function reportSummary(payload: unknown): Record<string, unknown> {
  if (!payload) return {};
  const data = extractData<Record<string, unknown>>(payload as never);
  const root = (data ?? payload) as Record<string, unknown>;
  if (!root || typeof root !== 'object') return {};
  if (root.summary && typeof root.summary === 'object') {
    return normalizeMetrics(root.summary as Record<string, unknown>);
  }
  return normalizeMetrics(root);
}

export function reportPagination(payload: unknown): PaginationMeta | undefined {
  return extractPagination(payload);
}

export function normalizeMetrics(summary: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...summary };
  for (const [key, value] of Object.entries(out)) {
    if (value === null || value === undefined) {
      if (key.includes('count') || key.includes('quantity') || key.includes('Plans')) out[key] = 0;
      else if (typeof summary[key] === 'number' || key.includes('total') || key.includes('amount') || key.includes('revenue') || key.includes('debt') || key.includes('balance') || key.includes('discrepancy')) {
        out[key] = 0;
      } else out[key] = value;
    }
  }
  return out;
}

export function normalizeReportRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((row) => {
    const next = { ...row };
    for (const key of NAME_KEYS) {
      if (key in next) next[key] = reportName(next[key], fallbackForNameKey(key));
    }
    if ('product_name' in next && !next.product_name) next.product_name = REPORT_FALLBACK.deletedProduct;
    return next;
  });
}

function fallbackForNameKey(key: string): (typeof REPORT_FALLBACK)[keyof typeof REPORT_FALLBACK] {
  if (key.includes('customer')) return REPORT_FALLBACK.unspecifiedCustomer;
  if (key.includes('supplier')) return REPORT_FALLBACK.unspecifiedSupplier;
  if (key.includes('cashier')) return REPORT_FALLBACK.unspecifiedCashier;
  if (key.includes('driver')) return REPORT_FALLBACK.unspecifiedDriver;
  if (key.includes('waiter')) return REPORT_FALLBACK.unspecifiedWaiter;
  return REPORT_FALLBACK.unspecified;
}

function resolvePath(obj: Record<string, unknown>, path: string): unknown {
  if (path in obj && obj[path] !== null && obj[path] !== undefined) return obj[path];
  if (!path.includes('.')) return undefined;
  let cur: unknown = obj;
  for (const part of path.split('.')) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

export function metricValue(summary: Record<string, unknown>, key: string): unknown {
  const camel = key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
  const direct = resolvePath(summary, key);
  if (direct !== null && direct !== undefined) return direct;
  const camelDirect = resolvePath(summary, camel);
  if (camelDirect !== null && camelDirect !== undefined) return camelDirect;
  const nested = summary.summary;
  if (nested && typeof nested === 'object') {
    const n = nested as Record<string, unknown>;
    const nestedVal = resolvePath(n, key) ?? resolvePath(n, camel);
    if (nestedVal !== null && nestedVal !== undefined) return nestedVal;
  }
  return 0;
}

export function pickRowTitle(row: Record<string, unknown>, keys: string[], fallback: string): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== null && v !== undefined && v !== '') return String(v);
  }
  return fallback;
}

export function formatRowField(
  row: Record<string, unknown>,
  field: { key: string; format?: string },
  formatters: { money: (v: unknown) => string; number: (v: unknown) => string; date: (v?: string | null) => string; text: (v: unknown, f?: string) => string },
): string {
  const raw = resolvePath(row, field.key) ?? row[field.key];
  switch (field.format) {
    case 'money':
      return formatters.money(raw);
    case 'number':
      return formatters.number(raw);
    case 'date':
      return formatters.date(raw as string | null | undefined);
    case 'badge':
      return localizeReportBadge(typeof raw === 'boolean' ? String(raw) : formatters.text(raw, '—'));
    default:
      return formatters.text(raw, REPORT_FALLBACK.unspecified);
  }
}

const REPORT_BADGE_EXTRA_AR: Record<string, string> = {
  current: 'حالي',
  '1_30': '١-٣٠ يوم',
  '31_60': '٣١-٦٠ يوم',
  '61_90': '٦١-٩٠ يوم',
  '90_plus': '+٩٠ يوم',
  days_1_30: '١-٣٠ يوم',
  days_31_60: '٣١-٦٠ يوم',
  days_61_90: '٦١-٩٠ يوم',
  days_90_plus: '+٩٠ يوم',
  true: 'نشط',
  false: 'غير نشط',
  paid: 'مدفوع',
  partial: 'مدفوع جزئياً',
  unpaid: 'غير مدفوع',
  partially_refunded: 'مرتجع جزئياً',
  partially_returned: 'مرتجع جزئياً',
  partially_used: 'مستخدمة جزئياً',
  used: 'مستخدمة بالكامل',
  refunded: 'مرتجع',
  reversed: 'ملغى',
  adjusted: 'معدّل',
  open: 'مفتوح',
  closed: 'مغلق',
  delivered: 'تم التوصيل',
  settled: 'تمت التسوية',
  fixed_discount: 'خصم ثابت',
  percentage_discount: 'نسبة مئوية',
  percentage: 'نسبة مئوية',
  bogo: 'اشترِ واحصل',
  buy_x_get_y: 'اشترِ واحصل',
  expired: 'منتهي الصلاحية',
  near_expiry: 'قريب الانتهاء',
  valid: 'صالح',
  unbatched: 'بدون دفعة',
  raw_material: 'خامة',
  packaging_material: 'مواد تغليف',
  semi_finished: 'نصف مُصنّع',
  sellable_product: 'منتج للبيع',
  service: 'خدمة',
  transfer: 'تحويل',
  adjustment: 'تسوية',
  addition: 'إضافة مخزنية',
  subtraction: 'خصم مخزني',
  damage: 'تلف',
  theft: 'فقد / عجز',
  count: 'جرد',
  other: 'أخرى',
  sale: 'فاتورة بيع',
  sale_payment: 'دفع من المحفظة',
  deposit: 'إيداع',
  withdrawal: 'سحب',
  refund: 'مرتجع',
  cash_sale: 'بيع نقدي',
  expense_from_drawer: 'مصروف من الدرج',
  layaway_collection: 'تحصيل تقسيط',
  customer_debt_collection: 'تحصيل دين عميل',
  customer_wallet_deposit: 'إيداع محفظة عميل',
  cash_refund: 'مرتجع نقدي',
  delivery_collection: 'تحصيل توصيل',
  opening_cash: 'رصيد افتتاحي',
  closing_count: 'جرد الإغلاق',
  cash_in: 'إيداع نقدي',
  cash_out: 'سحب نقدي',
  in: 'وارد',
  out: 'صادر',
  expense: 'مصروف',
  customer_debt: 'دين عميل',
  customer_wallet: 'محفظة عميل',
  driver_settlement: 'تسوية سائق',
  register_session_open: 'فتح درج',
  register_session_close: 'إغلاق درج',
  drawer: 'الدرج',
  close_shift: 'إغلاق وردية',
  retained_in_drawer: 'مُحتجز بالدرج',
  owner: 'المالك',
  admin: 'مدير النظام',
  cashier: 'كاشير',
  branch_manager: 'مدير فرع',
  manager: 'مدير',
  partner: 'شريك',
  accountant: 'محاسب',
  inventory_manager: 'مدير مخزون',
  inventory_user: 'مسؤول مخزون',
  purchase_supplier_user: 'مسؤول مشتريات',
  reports_only: 'عرض التقارير',
  success: 'ناجح',
  failed: 'فاشل',
  blocked: 'يتطلب مراجعة',
  ready: 'جاهز',
  low: 'منخفض',
  medium: 'متوسط',
  high: 'مرتفع',
  multi_register: 'أدراج متعددة',
  shared_drawer: 'درج مشترك',
  piece: 'قطعة',
  kg: 'كجم',
  g: 'جم',
  gram: 'جم',
  liter: 'لتر',
  litre: 'لتر',
  ml: 'مل',
  box: 'صندوق',
  pack: 'عبوة',
  bottle: 'زجاجة',
  can: 'علبة',
  bag: 'كيس',
  tray: 'صينية',
};

const NON_PAYMENT_BADGE_KEYS = new Set(Object.keys(REPORT_BADGE_EXTRA_AR));

export function localizeReportBadge(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value).trim();
  if (!raw || raw === '—') return '—';
  const normalized = raw.toLowerCase();
  if (normalized === 'current_schema' || raw === 'CURRENT') return 'محدّث';
  if (REPORT_BADGE_EXTRA_AR[normalized]) return REPORT_BADGE_EXTRA_AR[normalized];
  const invLabel = inventoryStatusLabel(raw, '');
  if (invLabel && invLabel !== raw) return invLabel;
  if (!NON_PAYMENT_BADGE_KEYS.has(normalized)) {
    const payLabel = paymentTypeLabel(raw);
    if (payLabel && payLabel !== raw) return payLabel;
  }
  return raw;
}

export function unitLabel(value: unknown, fallback = '—'): string {
  const raw = value === null || value === undefined ? '' : String(value).trim();
  if (!raw) return fallback;
  return REPORT_BADGE_EXTRA_AR[raw.toLowerCase()] ?? raw;
}

export function formatSupplierEventReference(row: Record<string, unknown>): string {
  const explicit = String(row.event_id ?? '').trim();
  if (explicit.startsWith('purchase_payment:')) {
    return `دفعة شراء #${explicit.slice('purchase_payment:'.length)}`;
  }
  if (explicit.startsWith('supplier_payment:')) {
    const rawId = explicit.slice('supplier_payment:'.length);
    return `سند مورد #${rawId.includes('-') ? rawId.slice(0, 8) : rawId}`;
  }
  return explicit || REPORT_FALLBACK.unspecified;
}

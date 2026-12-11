import { extractArray, extractData, extractPagination } from '@/utils/data';
import { i18n } from '@/i18n';
import { tu } from '@/i18n/tu';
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
  'account',
  'product_name',
  'customer_name',
  'supplier_name',
  'cashier_name',
  'waiter_name',
  'driver_name',
  'warehouse_name',
  'branch_name',
  'category_name',
  'group',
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
  const sumNum = (vals: unknown[]) =>
    vals.reduce<number>((acc, v) => acc + (Number.isFinite(Number(v)) ? Number(v) : 0), 0);
  if (Array.isArray(root)) {
    const rows = root as Record<string, unknown>[];
    return {
      total_balance: sumNum(
        rows.map(
          (r) =>
            r.current_balance ??
            r.closing_balance ??
            r.net_collections ??
            r.collected ??
            r.refunded ??
            r.amount ??
            0,
        ),
      ),
      total_inflows: sumNum(rows.map((r) => r.total_in ?? r.sales_received ?? r.collected ?? 0)),
      total_outflows: sumNum(
        rows.map((r) => r.total_out ?? r.refunds ?? r.refunded ?? r.total_paid ?? 0),
      ),
      net_cash_flow: sumNum(
        rows.map(
          (r) =>
            r.period_net ??
            r.net_collections ??
            r.collected ??
            (r.refunded ? -Number(r.refunded) : 0),
        ),
      ),
    };
  }
  if (Array.isArray(root.groups)) {
    const groups = root.groups as Record<string, unknown>[];
    const netFlow = Number(
      root.global_liquidity_change_excluding_internal_transfers ??
        sumNum(groups.map((g) => g.net_amount)),
    );
    return {
      total_balance: netFlow,
      total_inflows: sumNum(groups.map((g) => (Number(g.net_amount ?? 0) > 0 ? Number(g.net_amount) : 0))),
      total_outflows: sumNum(
        groups.map((g) => (Number(g.net_amount ?? 0) < 0 ? Math.abs(Number(g.net_amount)) : 0)),
      ),
      net_cash_flow: netFlow,
    };
  }
  if (root.summary && typeof root.summary === 'object') {
    const normalized = normalizeMetrics(root.summary as Record<string, unknown>);
    const pagination = extractPagination(payload);
    if (
      normalized.total_payments === undefined &&
      (Array.isArray(root.payments) || pagination?.total !== undefined)
    ) {
      normalized.total_payments = Number(
        pagination?.total ?? (Array.isArray(root.payments) ? root.payments.length : 0),
      );
    }
    return normalized;
  }
  return normalizeMetrics(root);
}

export function reportPagination(payload: unknown): PaginationMeta | undefined {
  return extractPagination(payload);
}

const NULLABLE_PROFIT_KEYS = new Set([
  'cogs',
  'total_cogs',
  'cogs_computed_raw',
  'cogs_status',
  'profitability_status',
  'cost',
  'profit',
  'net',
  'net_operating_result',
  'gross_profit',
  'gross_margin_pct',
  'prime_cost',
  'prime_cost_pct',
  'net_profit',
  'net_margin_pct',
  'profit_margin',
]);

export function normalizeMetrics(summary: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...summary };
  const cogsUnavailable = summary.cogs_status === 'unavailable';
  for (const [key, value] of Object.entries(out)) {
    if (value === null || value === undefined) {
      if (NULLABLE_PROFIT_KEYS.has(key) && (cogsUnavailable || value === null)) {
        out[key] = null;
      } else if (key.includes('count') || key.includes('quantity') || key.includes('Plans')) {
        out[key] = 0;
      } else if (
        typeof summary[key] === 'number' ||
        key.includes('total') ||
        key.includes('amount') ||
        key.includes('revenue') ||
        key.includes('debt') ||
        key.includes('balance') ||
        key.includes('discrepancy')
      ) {
        out[key] = 0;
      } else {
        out[key] = value;
      }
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

function resolveDottedPath(source: Record<string, unknown>, dottedKey: string): { found: boolean; value: unknown } {
  if (!dottedKey.includes('.')) return { found: false, value: undefined };
  const parts = dottedKey.split('.');
  let current: unknown = source;
  for (const part of parts) {
    if (!current || typeof current !== 'object' || !(part in (current as Record<string, unknown>))) {
      return { found: false, value: undefined };
    }
    current = (current as Record<string, unknown>)[part];
  }
  return { found: true, value: current };
}

export function metricValue(summary: Record<string, unknown>, key: string): unknown {
  if (key.includes('.')) {
    const dotted = resolveDottedPath(summary, key);
    if (dotted.found) {
      const leaf = key.split('.').pop() ?? key;
      if (dotted.value === null && NULLABLE_PROFIT_KEYS.has(leaf)) return null;
      return dotted.value ?? 0;
    }
  }
  const camel = key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
  if (key in summary && summary[key] === null && NULLABLE_PROFIT_KEYS.has(key)) return null;
  if (camel in summary && summary[camel] === null && NULLABLE_PROFIT_KEYS.has(key)) return null;
  if (key in summary && summary[key] !== null && summary[key] !== undefined) return summary[key];
  if (camel in summary && summary[camel] !== null && summary[camel] !== undefined) return summary[camel];
  if (key === 'count' && 'total_count' in summary && summary.total_count != null) return summary.total_count;
  if (key === 'average' && 'average_refund' in summary && summary.average_refund != null) return summary.average_refund;
  const nested = summary.summary;
  if (nested && typeof nested === 'object') {
    const n = nested as Record<string, unknown>;
    if (key.includes('.')) {
      const dottedNested = resolveDottedPath(n, key);
      if (dottedNested.found) return dottedNested.value ?? 0;
    }
    if (key in n && n[key] === null && NULLABLE_PROFIT_KEYS.has(key)) return null;
    if (key in n) return n[key] ?? 0;
    if (camel in n) return n[camel] ?? 0;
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

const REPORT_CODE_LABELS_AR: Record<string, string> = {
  cash_sale: 'بيع نقدي',
  sale_payment: 'تحصيل مبيعات',
  sale: 'بيع',
  refund: 'مرتجع',
  refund_payment: 'رد مرتجع',
  expense: 'مصروف',
  expense_payment: 'سداد مصروف',
  supplier_payment: 'دفعة مورد',
  driver_settlement: 'تسوية سائق',
  delivery_collection: 'تحصيل توصيل',
  opening_float: 'عهدة افتتاح',
  shift_open: 'افتتاح وردية',
  shift_close: 'إغلاق وردية',
  manual_in: 'إيداع يدوي',
  manual_out: 'سحب يدوي',
  cash_in: 'إيداع نقدي',
  cash_out: 'سحب نقدي',
  in: 'وارد',
  out: 'صادر',
  success: 'ناجح',
  completed: 'مكتمل',
  complete: 'مكتمل',
  refunded: 'مسترد كلياً',
  partially_refunded: 'مسترد جزئياً',
  preparing: 'قيد التحضير',
  served: 'تم التقديم',
  pending: 'قيد الانتظار',
  failed: 'فشل',
  cancelled: 'ملغي',
  open: 'مفتوحة',
  closed: 'مغلقة',
  active: 'نشط',
  inactive: 'غير نشط',
  expired: 'منتهي',
  healthy: 'سليم',
  ok: 'سليم',
  low: 'منخفض',
  medium: 'متوسط',
  high: 'مرتفع',
  multi_register: 'متعدد الأدراج',
  legacy_shared_drawer: 'درج مشترك',
  cash: 'نقدي',
  card: 'بطاقة',
  bank_transfer: 'تحويل بنكي',
  electronic_wallet: 'محفظة إلكترونية',
  wallet: 'محفظة العميل',
  instapay: 'إنستا باي',
  payment_gateway: 'بوابة دفع',
  vodafone_cash: 'فودافون كاش',
  credit: 'آجل',
  layaway: 'تقسيط',
  posted: 'مرحّل',
  draft: 'مسودة',
  in_transit: 'في الطريق',
  submitted: 'مقدم',
  approved: 'معتمد',
  rejected: 'مرفوض',
  fulfilled: 'منجز',
  confirmed: 'مؤكد',
  force_closed: 'إغلاق قسري',
  partially_used: 'مستخدم جزئياً',
  used: 'مستخدم بالكامل',
  overdue: 'متأخر',
  paid: 'مدفوع',
  unpaid: 'غير مدفوع',
  partial: 'مدفوع جزئياً',
  addition: 'إضافة مخزنية',
  subtraction: 'خصم مخزني',
  transfer: 'تحويل مخزني',
  adjustment: 'تسوية مخزنية',
  deposit: 'إيداع',
  withdrawal: 'سحب',
  current: 'جاري (0-30 يوم)',
  days_30: '30 يوماً',
  days_60: '60 يوماً',
  days_90_plus: '90+ يوم',
  '0-30': '0 - 30 يوم',
  '31-60': '31 - 60 يوم',
  '61-90': '61 - 90 يوم',
  '90+': 'أكثر من 90 يوم',
  warning: 'تنبيه',
  critical: 'حرج',
  ready: 'جاهز',
  blocked: 'محظور',
  action_required: 'يتطلب إجراء',
  true: 'نعم',
  false: 'لا',
  percentage: 'نسبة مئوية',
  fixed: 'مبلغ ثابت',
  buy_x_get_y: 'اشتر X واحصل على Y',
  bundle: 'عرض حزمة',
  dine_in: 'صالة',
  takeaway: 'تيك أواي',
  delivery: 'توصيل',
  expired_batch: 'منتهي الصلاحية',
  near_expiry: 'قريب الانتهاء',
  valid: 'صالح',
  reconciled: 'مطابق',
  cache_mismatch: 'فرق رصيد',
  operating_sales: 'تحصيلات المبيعات',
  operating_expenses: 'مصروفات التشغيل',
  supplier_payments: 'مدفوعات الموردين',
  payroll: 'مدفوعات الرواتب',
  capital_owner: 'حركات رأس المال والملاك',
  loans: 'القروض والتمويل',
  internal_transfers: 'تحويلات داخلية',
  other_inflows: 'مقبوضات أخرى',
  other_outflows: 'مدفوعات أخرى',
  refund_earn_reversal: 'عكس نقاط مرتجع',
  earn: 'اكتساب نقاط',
  redeem: 'استبدال نقاط',
  points_redeem: 'استبدال نقاط',
  manual_adjustment: 'تعديل يدوي',
  settled: 'مسوّاة',
  partially_settled: 'مسوّاة جزئياً',
  unsettled: 'غير مسوّاة',
  cash_payment: 'دفعة نقدية',
  credit_allocation: 'تخصيص رصيد',
  balance_settlement: 'تسوية رصيد',
  register_session_open: 'فتح جلسة درج',
  register_session_close: 'إغلاق جلسة درج',
  cash_refund: 'استرداد نقدي',
  opening_cash: 'نقد افتتاحي',
  expense_from_drawer: 'مصروف من الدرج',
  active_usage: 'فعّال',
  reversed: 'معكوس (مرتجع)',
  adjusted: 'معدّل',
  unbatched: 'بدون دفعة',
  damage: 'تالف',
  loss: 'فقد',
  found: 'فائض جرد',
  count: 'فرق جرد',
  other: 'أخرى',
  expiry: 'منتهي الصلاحية',
  delivered: 'تم التسليم',
  assigned: 'تم التعيين',
  picked_up: 'تم الاستلام',
  out_for_delivery: 'في الطريق للعميل',
  driver_cod: 'تحصيل عند الاستلام (COD)',
  prepaid: 'مدفوع مسبقاً',
  platform_collected: 'محصّل بواسطة المنصة',
  percentage_discount: 'خصم نسبة مئوية',
  fixed_discount: 'خصم مبلغ ثابت',
  bogo: 'اشتر واحصل مجاناً',
  HEALTHY: 'سليم',
  HEALTHY_WITH_HISTORICAL_FINDINGS: 'سليم (مع ملاحظات تاريخية)',
  WARNING: 'تنبيه',
  BLOCKED: 'محظور',
  MIGRATIONS_REQUIRED: 'يتطلب ترقية مخطط',
  LOW: 'منخفض',
  MEDIUM: 'متوسط',
  HIGH: 'مرتفع',
  OPEN_SHIFT_BLOCKER: 'توجد وردية مفتوحة حالياً',
  PHYSICAL_REGISTER_PLAN_REQUIRED: 'يتطلب إعداد أجهزة الكاشير الفعلية',
  DEVICE_VERSION_OPERATOR_CONFIRMATION_REQUIRED: 'يتطلب تأكيد تحديث إصدار الأجهزة',
  DEVICE_LOCAL_OFFLINE_CONFIRMATION_REQUIRED: 'يتطلب تأكيد مزامنة الأجهزة المحلية',
  ACTIVE_REGISTERS_REQUIRED: 'لا توجد نقاط بيع نشطة مهيأة للفرع',
  REGISTER_CONFIGURATION_INCOMPLETE: 'يتطلب استكمال إعداد نقاط البيع',
  READY: 'جاهز',
  OK: 'سليم',
  LINKED: 'مربوط',
  UNLINKED: 'غير مربوط',
  MISSING: 'غير مربوط',
  NOT_CONFIGURED: 'غير مهيأ',
  CONFIRMED: 'مؤكد',
  UNCONFIRMED: 'يتطلب تأكيد',
  UNKNOWN: 'غير محدد',
  feature_enabled: 'ميزة تعدد الأجهزة غير مفعّلة',
  migrations_current: 'يتطلب تطبيق ترقيات قاعدة البيانات',
  no_open_shift: 'توجد وردية مفتوحة حالياً',
  no_open_sessions: 'توجد جلسات درج مفتوحة',
  active_registers: 'يجب تعريف نقطة بيع نشطة واحدة على الأقل',
  unique_drawers: 'يوجد درج نقدي مشترك بين أكثر من نقطة بيع',
  session_owned_offline_failed: 'توجد طلبات أوفلاين فاشلة مرتبطة بجلسة',
  session_owned_offline_pending: 'توجد طلبات أوفلاين معلّقة مرتبطة بجلسة',
  permissions_ready: 'يتطلب منح صلاحيات فتح الجلسات للكاشير',
  frontend_version: 'يتطلب تحديث إصدار واجهة الويب',
  mobile_version: 'يتطلب تحديث إصدار تطبيق الجوال',
  attribution_audit_clean: 'توجد حركات تاريخية غير مسندة لجلسة',
  reconciliation_reviews_clear: 'توجد مراجعات تسوية مفتوحة',
  legacy_vault_financial_account_ready: 'خزينة الفرع مربوطة وجاهزة',
  legacy_vault_financial_account_missing: 'خزينة الفرع غير مربوطة بحساب مالي',
  legacy_vault_financial_account_invalid: 'ربط خزينة الفرع بالحساب المالي غير صالح',
  legacy_vault_financial_account_ledger_mismatch: 'فرق رصيد بين خزينة الفرع ودفتر الحساب المالي',
  legacy_vault_link_conflict: 'تعارض في ربط خزينة الفرع بالحساب المالي',
  legacy_vault_balance_review_required: 'يتطلب مراجعة رصيد خزينة الفرع',
  legacy_vault_empty_link_repair: 'يتطلب إصلاح ربط خزينة الفرع',
  legacy_vault_compatibility_required: 'يتطلب توافق خزينة الفرع مع الحساب المالي',
};

export function displayLoyaltyDescription(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str) return REPORT_FALLBACK.unspecified;
  const earnedMatch = /^Earned\s+([\d.,]+)\s+points?\s+from\s+sale\s+#?(.+)$/i.exec(str);
  if (earnedMatch) {
    return tu(`اكتساب ${earnedMatch[1]} نقطة من فاتورة #${earnedMatch[2]}`);
  }
  const redeemedMatch = /^Redeemed\s+([\d.,]+)\s+points?(?:\s+on\s+sale\s+#?(.+))?$/i.exec(str);
  if (redeemedMatch) {
    return tu(
      redeemedMatch[2]
        ? `استبدال ${redeemedMatch[1]} نقطة في فاتورة #${redeemedMatch[2]}`
        : `استبدال ${redeemedMatch[1]} نقطة`,
    );
  }
  const reversedMatch = /^Reversed\s+([\d.,]+)\s+points?(?:\s+from\s+(?:refund|sale)\s+#?(.+))?$/i.exec(str);
  if (reversedMatch) {
    return tu(
      reversedMatch[2]
        ? `عكس ${reversedMatch[1]} نقطة بسبب مرتجع #${reversedMatch[2]}`
        : `عكس ${reversedMatch[1]} نقطة`,
    );
  }
  if (/^Manual\s+adjustment$/i.test(str)) {
    return tu('تعديل يدوي للنقاط');
  }
  return tu(str);
}

function formatPlainAttributesObject(obj: Record<string, unknown>): string | null {
  const keys = Object.keys(obj);
  if (!keys.length) return null;
  if ('name' in obj || 'label' in obj || 'title' in obj || 'code' in obj || 'id' in obj) return null;
  const pairs = keys
    .filter((k) => obj[k] !== null && obj[k] !== undefined && obj[k] !== '' && typeof obj[k] !== 'object')
    .map((k) => `${k}: ${String(obj[k])}`);
  return pairs.length ? pairs.join('، ') : null;
}

function formatReportHourSlot(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = typeof raw === 'number' ? raw : /^\d{1,2}$/.test(String(raw).trim()) ? Number(raw) : NaN;
  if (!Number.isInteger(num) || num < 0 || num > 23) return null;
  const pad = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;
  return `${pad(num)} – ${pad((num + 1) % 24)}`;
}

const REPORT_CODE_DIRECT_I18N: Record<string, { en: string; fr: string }> = {
  completed: { en: 'Completed', fr: 'Terminé' },
  complete: { en: 'Completed', fr: 'Terminé' },
  refunded: { en: 'Refunded', fr: 'Remboursé' },
  partially_refunded: { en: 'Partially refunded', fr: 'Partiellement remboursé' },
  pending: { en: 'Pending', fr: 'En attente' },
  cancelled: { en: 'Cancelled', fr: 'Annulé' },
  preparing: { en: 'Preparing', fr: 'En préparation' },
  ready: { en: 'Ready', fr: 'Prêt' },
  served: { en: 'Served', fr: 'Servi' },
};

export function translateReportCode(raw: unknown, fallback: string): string {
  if (raw === null || raw === undefined || raw === '') return tu(fallback);
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const candidate = obj.name ?? obj.label ?? obj.title ?? obj.code ?? obj.id;
    return candidate != null ? tu(String(candidate)) : tu(fallback);
  }
  const str = String(raw).trim();
  if (!str) return tu(fallback);
  const lang = (i18n.language || 'ar').slice(0, 2);
  const direct = REPORT_CODE_DIRECT_I18N[str] ?? REPORT_CODE_DIRECT_I18N[str.toLowerCase()];
  if (direct && (lang === 'en' || lang === 'fr')) {
    return direct[lang];
  }
  const arLabel = REPORT_CODE_LABELS_AR[str] ?? REPORT_CODE_LABELS_AR[str.toLowerCase()];
  return arLabel ? tu(arLabel) : tu(str);
}

export function formatRowField(
  row: Record<string, unknown>,
  field: { key: string; format?: string },
  formatters: { money: (v: unknown) => string; number: (v: unknown) => string; date: (v?: string | null) => string; text: (v: unknown, f?: string) => string },
): string {
  let raw = row[field.key];
  if ((raw === undefined || raw === null) && field.key.includes('.')) {
    const dotted = resolveDottedPath(row, field.key);
    if (dotted.found) raw = dotted.value;
  }
  if (raw === null && NULLABLE_PROFIT_KEYS.has(field.key)) {
    return i18n.t('reports.metrics.unavailable', { defaultValue: 'غير متاح' });
  }
  if (
    raw === null &&
    (field.key === 'amount' || field.key === 'pct_of_revenue' || field.key === 'variance' || field.key === 'variance_pct') &&
    field.key in row
  ) {
    return i18n.t('reports.metrics.unavailable', { defaultValue: 'غير متاح' });
  }
  if (field.key === 'hour') {
    const slot = formatReportHourSlot(raw);
    if (slot) return slot;
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'line_value') {
    raw = row.total_value ?? row.stock_value ?? row.value ?? Number(row.quantity ?? 0) * Number(row.unit_cost ?? 0);
  }
  if ((raw === undefined || raw === null || raw === '') && (field.key === 'qty' || field.key === 'qty_sold' || field.key === 'quantity')) {
    raw = row.qty_sold ?? row.quantity ?? row.qty ?? row.quantity_sold;
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'gross_revenue') {
    raw = row.gross_revenue ?? row.revenue ?? row.gross_sales ?? row.total_sales;
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'revenue') {
    raw = row.revenue ?? row.gross_revenue ?? row.net_revenue ?? row.total_sales;
  }
  if ((raw === undefined || raw === null || raw === '') && (field.key === 'total' || field.key === 'line_total')) {
    raw =
      row.line_total ??
      row.net_revenue ??
      row.total ??
      row.period_net ??
      row.net_collections ??
      row.sales_received ??
      row.collected ??
      row.refunded ??
      row.net_amount ??
      row.total_in ??
      row.amount;
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'balance') {
    raw =
      row.current_balance ??
      row.closing_balance ??
      row.calculated_balance ??
      row.net_collections ??
      row.collected ??
      row.net_amount ??
      row.refunded ??
      row.amount;
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'count') {
    raw =
      row.payment_count ??
      row.expense_count ??
      row.sale_count ??
      row.refund_count ??
      row.employees_paid ??
      row.orders_count ??
      row.orders;
  }
  if ((raw === undefined || raw === null || raw === '') && (field.key === 'orders_count' || field.key === 'orders')) {
    raw = row.orders ?? row.orders_count ?? row.sale_count ?? row.count;
  }
  if ((raw === undefined || raw === null || raw === '') && (field.key === 'coupon_code' || field.key === 'code')) {
    raw = row.code ?? row.coupon_code;
  }
  if ((raw === undefined || raw === null || raw === '') && (field.key === 'discount_amount' || field.key === 'coupon_discount' || field.key === 'total_discount')) {
    raw =
      row.total_discount ??
      row.total_coupon_discount ??
      row.total_promotion_discount ??
      row.coupon_discount ??
      row.discount_amount;
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'customer_name') {
    raw = (row.customer as Record<string, unknown> | undefined)?.name ?? row.customer;
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'supplier_name') {
    raw = (row.supplier as Record<string, unknown> | undefined)?.name ?? row.supplier;
  }
  if ((raw === undefined || raw === null || raw === '') && (field.key === 'fee' || field.key === 'total_fees')) {
    raw = row.fees ?? row.total_fees ?? row.fee ?? row.delivery_fee;
  }
  if ((raw === undefined || raw === null || raw === '') && (field.key === 'remaining_balance' || field.key === 'remaining_amount' || field.key === 'remaining')) {
    raw = row.remaining ?? row.remaining_amount ?? row.current_balance ?? row.balance;
  }
  const isOpenShiftRow =
    ('opened_at' in row || 'starting_cash' in row || 'opening_cash' in row) &&
    !row.closed_at &&
    row.status !== 'closed';
  if (
    isOpenShiftRow &&
    (field.key === 'actual_cash' ||
      field.key === 'discrepancy' ||
      field.key === 'total_shortage' ||
      field.key === 'total_overage' ||
      field.key === 'closed_at')
  ) {
    return '—';
  }
  if (isOpenShiftRow && field.key === 'expected_cash' && (raw === undefined || raw === null || raw === '')) {
    return '—';
  }
  if (field.key === 'discrepancy') {
    if (
      !row.closed_at &&
      row.net_variance == null &&
      row.variance == null &&
      row.raw_variance == null &&
      (raw === undefined || raw === null || raw === '')
    ) {
      return '—';
    }
    if (raw === undefined || raw === null || raw === '') {
      raw =
        row.net_variance ??
        row.variance ??
        row.raw_variance ??
        (row.closed_at ? Number(row.actual_cash ?? 0) - Number(row.expected_cash ?? 0) : 0);
    }
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'total_in') {
    raw = row.sales_received ?? row.collected ?? (Number(row.net_amount ?? 0) > 0 ? row.net_amount : 0);
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'total_out') {
    raw =
      row.refunds ??
      row.refunded ??
      row.total_paid ??
      (Number(row.net_amount ?? 0) < 0 ? Math.abs(Number(row.net_amount)) : 0);
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'period_net') {
    raw = row.net_collections ?? row.net_amount ?? row.total ?? 0;
  }
  if ((raw === undefined || raw === null || raw === '') && (field.key === 'payment_date' || field.key === 'date')) {
    raw = row.date ?? row.payment_date ?? row.created_at;
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'starting_cash') {
    raw = row.opening_cash;
  }
  if (field.key === 'actual_cash') {
    if (
      !row.closed_at &&
      row.actual_cash == null &&
      row.closing_cash == null &&
      row.counted_cash == null
    ) {
      return '—';
    }
    if (raw === undefined || raw === null || raw === '') {
      raw = row.closing_cash ?? row.counted_cash;
    }
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'table_name') {
    raw = row.table_number ?? (row.table as Record<string, unknown> | undefined)?.name ?? (row.table as Record<string, unknown> | undefined)?.table_number;
  }
  if (field.key === 'days_overdue' && Number(raw) >= 999) {
    return tu('مديونية مفتوحة');
  }
  if (field.key === 'description' && ('points_earned' in row || 'points_redeemed' in row)) {
    return displayLoyaltyDescription(raw);
  }
  if (field.key === 'attributes' && raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const formattedAttrs = formatPlainAttributesObject(raw as Record<string, unknown>);
    return formattedAttrs ?? REPORT_FALLBACK.unspecified;
  }
  if (typeof raw === 'boolean') {
    return raw
      ? i18n.t('common.yes', { defaultValue: 'نعم' })
      : i18n.t('common.no', { defaultValue: 'لا' });
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'vault_name') {
    raw = row.name ?? (row.vault as Record<string, unknown> | undefined)?.name;
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'user_name') {
    raw = row.cashier_name ?? (row.user as Record<string, unknown> | undefined)?.name;
  }
  if ((raw === undefined || raw === null || raw === '') && field.key === 'name') {
    const transferTitle =
      row.source && row.destination ? `${String(row.source)} → ${String(row.destination)}` : undefined;
    const groupTitle = row.group ? translateReportCode(row.group, String(row.group)) : undefined;
    const methodTitle =
      !row.account && row.payment_method
        ? translateReportCode(row.payment_method, String(row.payment_method))
        : undefined;
    raw =
      row.account ??
      transferTitle ??
      groupTitle ??
      row.product_name ??
      row.invoice_number ??
      row.vault_name ??
      row.customer_name ??
      row.supplier_name ??
      row.user_name ??
      row.title ??
      row.label ??
      methodTitle;
  }
  switch (field.format) {
    case 'money':
      return formatters.money(raw);
    case 'number':
      return formatters.number(raw);
    case 'percent': {
      const n = Number(raw);
      return Number.isFinite(n) ? `${formatters.number(n)}%` : '0%';
    }
    case 'ratio_percent': {
      const n = Number(raw);
      return Number.isFinite(n) ? `${formatters.number(n * 100)}%` : '0%';
    }
    case 'date':
      return formatters.date(raw as string | null | undefined);
    case 'badge':
      return translateReportCode(raw, '—');
    default:
      if (
        field.key === 'source' ||
        field.key === 'type' ||
        field.key === 'direction' ||
        field.key === 'mode' ||
        field.key === 'reason' ||
        field.key === 'payment_type' ||
        field.key === 'payment_method' ||
        field.key === 'payment_collection_method'
      ) {
        return translateReportCode(raw, REPORT_FALLBACK.unspecified);
      }
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const plainAttrs = formatPlainAttributesObject(raw as Record<string, unknown>);
        if (plainAttrs) return plainAttrs;
        return translateReportCode(raw, REPORT_FALLBACK.unspecified);
      }
      return formatters.text(raw, tu(REPORT_FALLBACK.unspecified));
  }
}

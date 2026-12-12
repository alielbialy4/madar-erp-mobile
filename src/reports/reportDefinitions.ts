import type { ReportDefinition, ReportGroupId, ReportHubItem, ReportId } from './types';
import { extractData } from '@/utils/data';
import { reportRows, reportSummary, translateReportCode } from '@/utils/reportNormalizers';

const productReturnFields = [
  { key: 'product_name', label: 'المنتج', format: 'text' as const, primary: true },
  { key: 'barcode', label: 'الباركود', format: 'text' as const },
  { key: 'category_name', label: 'التصنيف', format: 'text' as const },
  { key: 'returned_quantity', label: 'الكمية المرتجعة', format: 'number' as const },
  { key: 'returned_amount', label: 'قيمة المرتجعات', format: 'money' as const },
  { key: 'return_count', label: 'عدد العمليات', format: 'number' as const },
  { key: 'share_pct', label: 'الحصة %', format: 'percent' as const },
  { key: 'latest_return_at', label: 'آخر مرتجع', format: 'date' as const },
];

const salesByProductFields = [
  { key: 'product_name', label: 'المنتج', format: 'text' as const, primary: true },
  { key: 'barcode', label: 'الباركود', format: 'text' as const },
  { key: 'category_name', label: 'التصنيف', format: 'text' as const },
  { key: 'qty_sold', label: 'الكمية المباعة', format: 'number' as const },
  { key: 'sale_count', label: 'عدد الفواتير', format: 'number' as const },
  { key: 'gross_revenue', label: 'الإيراد الإجمالي', format: 'money' as const },
  { key: 'refund_qty', label: 'كمية المرتجع', format: 'number' as const },
  { key: 'refund_amount', label: 'قيمة المرتجع', format: 'money' as const },
  { key: 'net_revenue', label: 'صافي المبيعات', format: 'money' as const },
  { key: 'cogs', label: 'تكلفة المبيعات', format: 'money' as const },
  { key: 'gross_profit', label: 'مجمل الربح', format: 'money' as const },
  { key: 'margin_pct', label: 'الهامش %', format: 'percent' as const },
  { key: 'share_pct', label: 'الحصة %', format: 'percent' as const },
];

const FINANCE_REPORT_PERMISSIONS = [
  'view_account_balances',
  'manage_financial_accounts',
  'manage_treasuries',
  'manage_expenses',
];

const INVENTORY_ACCOUNTING_PERMISSIONS = ['view_reports', 'access_admin_routes'];

const salesByCategoryFields = [
  { key: 'category_name', label: 'التصنيف', format: 'text' as const, primary: true },
  { key: 'product_count', label: 'عدد المنتجات', format: 'number' as const },
  { key: 'qty_sold', label: 'الكمية المباعة', format: 'number' as const },
  { key: 'sale_count', label: 'عدد الفواتير', format: 'number' as const },
  { key: 'gross_revenue', label: 'الإيراد الإجمالي', format: 'money' as const },
  { key: 'refund_amount', label: 'قيمة المرتجع', format: 'money' as const },
  { key: 'net_revenue', label: 'صافي المبيعات', format: 'money' as const },
  { key: 'cogs', label: 'تكلفة المبيعات', format: 'money' as const },
  { key: 'gross_profit', label: 'مجمل الربح', format: 'money' as const },
  { key: 'margin_pct', label: 'الهامش %', format: 'percent' as const },
  { key: 'share_pct', label: 'الحصة %', format: 'percent' as const },
];

const salesDetailFields = [
  { key: 'invoice_number', label: 'الفاتورة', format: 'text' as const, primary: true },
  { key: 'sale_id', label: 'رقم البيع', format: 'text' as const },
  { key: 'product_name', label: 'المنتج', format: 'text' as const },
  { key: 'category_name', label: 'التصنيف', format: 'text' as const },
  { key: 'customer_name', label: 'العميل', format: 'text' as const },
  { key: 'branch_name', label: 'الفرع', format: 'text' as const },
  { key: 'quantity', label: 'الكمية', format: 'number' as const },
  { key: 'unit_price', label: 'سعر الوحدة', format: 'money' as const },
  { key: 'discount', label: 'الخصم', format: 'money' as const },
  { key: 'tax', label: 'الضريبة', format: 'money' as const },
  { key: 'line_total', label: 'الإجمالي', format: 'money' as const },
  { key: 'sale_date', label: 'التاريخ', format: 'date' as const },
];

// The product detail endpoint does not include category_name on its line rows.
const salesProductDetailFields = salesDetailFields.filter((field) => field.key !== 'category_name');

const categoryReturnFields = [
  { key: 'category_name', label: 'التصنيف', format: 'text' as const, primary: true },
  { key: 'product_count', label: 'عدد المنتجات', format: 'number' as const },
  { key: 'returned_quantity', label: 'الكمية المرتجعة', format: 'number' as const },
  { key: 'returned_amount', label: 'قيمة المرتجعات', format: 'money' as const },
  { key: 'return_count', label: 'عدد العمليات', format: 'number' as const },
  { key: 'share_pct', label: 'الحصة %', format: 'percent' as const },
  { key: 'latest_return_at', label: 'آخر مرتجع', format: 'date' as const },
];

function computeGiftCardStatus(row: Record<string, unknown>): string {
  if (typeof row.status === 'string' && row.status.trim()) return row.status.trim();
  const isActive = row.is_active !== false && row.is_active !== 0 && row.is_active !== '0';
  if (!isActive) return 'cancelled';
  const exp = typeof row.expires_at === 'string' ? row.expires_at : '';
  if (exp && new Date(exp).getTime() < Date.now()) return 'expired';
  const initial = Number(row.initial_balance ?? 0);
  const remaining = Number(row.remaining_balance ?? row.balance ?? 0);
  if (remaining <= 0 && initial > 0) return 'used';
  if (remaining < initial) return 'partially_used';
  return 'active';
}

function refundsWithChannelDifference(payload: unknown): Record<string, unknown>[] {
  return reportRows(payload, ['refunds', 'items', 'data'])
    .map((row) => {
      const total = Number(row.total ?? 0);
      const cash = Number(row.cash_refund_amount ?? 0);
      const nonCash = Number(row.card_refund_amount ?? 0);
      return {
        ...row,
        channel_difference: Math.round((total - cash - nonCash) * 100) / 100,
      };
    })
    .filter((row) => Math.abs(Number(row.channel_difference ?? 0)) > 0.01);
}

function refundChannelWarning(payload: unknown): string | null {
  const summary = reportSummary(payload);
  if (
    !('total_refunds' in summary) ||
    !('total_cash_refunds' in summary) ||
    !('total_card_refunds' in summary)
  ) {
    return null;
  }

  const total = Number(summary.total_refunds ?? 0);
  const cash = Number(summary.total_cash_refunds ?? 0);
  const nonCash = Number(summary.total_card_refunds ?? 0);
  const summaryDifference = Math.round((total - cash - nonCash) * 100) / 100;
  const data = extractData<Record<string, unknown>>(payload as never);
  const pagination = (data?.pagination as Record<string, unknown> | undefined) ?? {};
  const rows = reportRows(payload, ['refunds', 'items', 'data']);
  const totalRows = Number(pagination.total ?? NaN);
  const detailDifference = Number.isFinite(totalRows) && totalRows <= rows.length
    ? Math.round(
        rows.reduce(
          (sum, row) =>
            sum +
            Number(row.total ?? 0) -
            Number(row.cash_refund_amount ?? 0) -
            Number(row.card_refund_amount ?? 0),
          0,
        ) * 100,
      ) / 100
    : null;
  const channelsDoNotReconcile = Math.abs(summaryDifference) > 0.01;
  const detailsDifferFromSummary =
    detailDifference !== null && Math.abs(detailDifference - summaryDifference) > 0.01;

  if (!channelsDoNotReconcile && !detailsDifferFromSummary) return null;

  const formatAmount = (amount: number) =>
    Math.abs(amount).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const summaryNote = channelsDoNotReconcile
    ? `يختلف إجمالي القنوات النقدية والبطاقات/البنكية عن إجمالي المرتجعات بمقدار ${formatAmount(summaryDifference)} ج.م.`
    : '';
  const detailNote = detailsDifferFromSummary && detailDifference !== null
    ? `وفارق صفوف التفاصيل ${formatAmount(detailDifference)} ج.م.`
    : '';

  return `تنبيه مطابقة الاسترداد: ${summaryNote}${summaryNote && detailNote ? ' ' : ''}${detailNote}`;
}

function treasuryReportBanner(payload: unknown): string {
  const classicLedgerNote =
    'ملاحظة: يعرض هذا التقرير الخزائن الكلاسيكية؛ للدفتر الموحد افتح «تقارير الحسابات المالية والتدفقات».';
  const summary = reportSummary(payload);
  if (!('total_cash_in' in summary) || !('total_cash_out' in summary)) return classicLedgerNote;

  const totalCashIn = Number(summary.total_cash_in ?? 0);
  const totalCashOut = Number(summary.total_cash_out ?? 0);
  const vaults = reportRows(payload, ['vaults']);
  const listedCashIn = vaults.reduce((sum, row) => sum + Number(row.period_cash_in ?? 0), 0);
  const listedCashOut = vaults.reduce((sum, row) => sum + Number(row.period_cash_out ?? 0), 0);
  const incomingDifference = Math.round((totalCashIn - listedCashIn) * 100) / 100;
  const outgoingDifference = Math.round((totalCashOut - listedCashOut) * 100) / 100;
  if (Math.abs(incomingDifference) <= 0.01 && Math.abs(outgoingDifference) <= 0.01) return classicLedgerNote;

  const money = (value: number) =>
    new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  const reconciliationNote =
    `تنبيه مطابقة: يختلف الملخص عن مجموع الخزائن المدرجة بمقدار ${money(Math.abs(incomingDifference))} ج.م وارد ` +
    `و${money(Math.abs(outgoingDifference))} ج.م صادر.`;

  return `${classicLedgerNote}\n${reconciliationNote}`;
}

const BLOCKER_LABELS_AR: Record<string, string> = {
  OPEN_SHIFT_BLOCKER: 'توجد وردية مفتوحة حالياً',
  PHYSICAL_REGISTER_PLAN_REQUIRED: 'يتطلب إعداد أجهزة الكاشير الفعلية',
  DEVICE_VERSION_OPERATOR_CONFIRMATION_REQUIRED: 'يتطلب تأكيد تحديث إصدار الأجهزة',
  DEVICE_LOCAL_OFFLINE_CONFIRMATION_REQUIRED: 'يتطلب تأكيد مزامنة الأجهزة المحلية',
  UNRECONCILED_SESSIONS: 'توجد جلسات غير مسوّاة',
  MISSING_DRAWER_ACCOUNT: 'حساب درج غير مرتبط',
  NO_ACTIVE_REGISTERS: 'لا توجد أجهزة نشطة',
  PENDING_OFFLINE_ORDERS: 'توجد طلبات غير متزامنة',
};

export const REPORT_GROUPS: { id: ReportGroupId; title: string }[] = [
  { id: 'sales', title: 'المبيعات' },
  { id: 'inventory', title: 'المخزون' },
  { id: 'purchases', title: 'المشتريات' },
  { id: 'customers', title: 'العملاء' },
  { id: 'suppliers', title: 'الموردون' },
  { id: 'finance', title: 'المالية' },
  { id: 'marketing', title: 'التسويق' },
  { id: 'operations', title: 'التشغيل' },
  { id: 'other', title: 'أخرى' },
];

export const REPORT_DEFINITIONS: ReportDefinition[] = [
  {
    id: 'sales-dashboard',
    title: 'لوحة المبيعات',
    description: 'إيرادات يومية، أفضل المنتجات، وملخص المبيعات والربحية',
    group: 'sales',
    icon: 'dashboard',
    webRoute: '/reports/sales/dashboard',
    savedReportType: 'sales-dashboard',
    permission: 'view_reports',
    apiMethod: 'salesDashboard',
    filters: ['dateRange', 'branch', 'groupBy', 'comparison'],
    exportSupported: true,
    exportEndpoint: '/reports/sales/dashboard',
    exportFormats: ['xlsx', 'pdf'],
    exportType: 'sales',
    chart: { sectionId: 'daily', labelKey: 'date', valueKey: 'net_revenue', valueFormat: 'money' },
    metrics: [
      { key: 'orders_count', label: 'عدد الطلبات', format: 'number', tone: 'info' },
      { key: 'total_revenue', label: 'إجمالي المبيعات', format: 'money', tone: 'primary' },
      { key: 'total_refunds', label: 'إجمالي المرتجعات', format: 'money', tone: 'danger' },
      { key: 'net_revenue', label: 'صافي المبيعات', format: 'money', tone: 'success' },
      { key: 'total_paid', label: 'إجمالي المحصّل', format: 'money', tone: 'success' },
      { key: 'unpaid_balance', label: 'الرصيد غير المحصّل', format: 'money', tone: 'warning' },
      { key: 'avg_order_value', label: 'متوسط الطلب', format: 'money', tone: 'info' },
      { key: 'total_quantity_sold', label: 'إجمالي الكميات', format: 'number', tone: 'info' },
      { key: 'total_discount', label: 'إجمالي الخصومات', format: 'money', tone: 'warning' },
      { key: 'total_tax', label: 'إجمالي الضريبة', format: 'money', tone: 'info' },
      { key: 'total_service_charge', label: 'رسوم الخدمة', format: 'money', tone: 'info' },
      { key: 'cogs', label: 'تكلفة المبيعات', format: 'money', tone: 'warning' },
      { key: 'gross_profit', label: 'مجمل الربح', format: 'money', tone: 'success' },
      { key: 'gross_margin_pct', label: 'هامش مجمل الربح %', format: 'percent', tone: 'info' },
    ],
    sections: [
      {
        id: 'daily',
        title: 'الإيراد اليومي',
        extractRows: (p) => reportRows(p, ['daily', 'daily_revenue']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'orders', label: 'الطلبات', format: 'number' },
          { key: 'gross_revenue', label: 'الإيراد الإجمالي', format: 'money' },
          { key: 'refunds', label: 'المرتجعات', format: 'money' },
          { key: 'tax_excluded', label: 'ضريبة غير شاملة', format: 'money' },
          { key: 'net_revenue', label: 'صافي المبيعات', format: 'money' },
          { key: 'cogs', label: 'التكلفة', format: 'money' },
          { key: 'gross_profit', label: 'مجمل الربح', format: 'money' },
        ],
      },
      {
        id: 'top-products',
        title: 'أفضل المنتجات',
        extractRows: (p) => reportRows(p, ['top_products']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: [
          { key: 'product_name', label: 'المنتج', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'revenue', label: 'الإيراد الإجمالي', format: 'money' },
        ],
      },
      {
        id: 'payments',
        title: 'توزيع وسائل الدفع',
        extractRows: (p) => {
          const data = extractData<Record<string, unknown>>(p as never) ?? {};
          if (Array.isArray(data.payment_breakdown)) return reportRows(data, ['payment_breakdown']);
          const summary = reportSummary(p);
          const nested = (data.sales_summary ?? summary.sales_summary) as Record<string, unknown> | undefined;
          return reportRows(nested ?? summary, ['payment_breakdown']);
        },
        fields: [
          { key: 'payment_type', label: 'طريقة الدفع', format: 'badge', primary: true },
          { key: 'count', label: 'عدد العمليات', format: 'number' },
          { key: 'amount', label: 'المبلغ', format: 'money' },
          { key: 'pct', label: 'النسبة %', format: 'percent' },
        ],
      },
      {
        id: 'top-categories',
        title: 'أفضل التصنيفات',
        extractRows: (p) => reportRows(p, ['top_categories']),
        fields: [
          { key: 'category_name', label: 'التصنيف', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'revenue', label: 'الإيراد الإجمالي', format: 'money' },
        ],
      },
      {
        id: 'top-customers',
        title: 'أعلى العملاء',
        extractRows: (p) => reportRows(p, ['top_customers']),
        drillDown: (row) => (row.customer_id ? { screen: 'CustomerDetail', params: { id: Number(row.customer_id) } } : null),
        fields: [
          { key: 'customer_name', label: 'العميل', format: 'text', primary: true },
          { key: 'orders', label: 'الطلبات', format: 'number' },
          { key: 'revenue', label: 'الإيراد الإجمالي', format: 'money' },
        ],
      },
      {
        id: 'by-branch',
        title: 'حسب الفرع',
        extractRows: (p) => reportRows(p, ['by_branch']),
        fields: [
          { key: 'branch_name', label: 'الفرع', format: 'text', primary: true },
          { key: 'orders_count', label: 'الطلبات', format: 'number' },
          { key: 'gross_revenue', label: 'الإجمالي', format: 'money' },
          { key: 'total_refunds', label: 'المرتجعات', format: 'money' },
          { key: 'net_revenue', label: 'الصافي', format: 'money' },
        ],
      },
      {
        id: 'hourly',
        title: 'التوزيع بالساعة',
        extractRows: (p) => reportRows(p, ['hourly']),
        fields: [
          { key: 'hour', label: 'الساعة', format: 'text', primary: true },
          { key: 'orders', label: 'الطلبات', format: 'number' },
          { key: 'net_revenue', label: 'صافي المبيعات', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'sales-by-product',
    title: 'مبيعات حسب المنتج',
    description: 'تجميع المبيعات والمرتجعات وصافي المبيعات والربحية حسب المنتج',
    group: 'sales',
    icon: 'bar-chart',
    webRoute: '/reports/sales/by-product',
    savedReportType: 'sales-by-product',
    permission: 'view_reports',
    apiMethod: 'salesByProduct',
    filters: ['dateRange', 'branch', 'category', 'product', 'status', 'includeUnsold', 'search', 'comparison', 'perPage'],
    paginated: true,
    useAggregates: true,
    exportSupported: true,
    exportEndpoint: '/reports/sales/by-product',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'items', labelKey: 'product_name', valueKey: 'net_revenue', valueFormat: 'money' },
    metrics: [
      { key: 'product_count', label: 'عدد المنتجات المباعة', format: 'number', tone: 'info' },
      { key: 'sale_count', label: 'عدد الفواتير', format: 'number', tone: 'info' },
      { key: 'qty_sold', label: 'الكمية المباعة', format: 'number', tone: 'primary' },
      { key: 'gross_revenue', label: 'الإيراد الإجمالي', format: 'money', tone: 'primary' },
      { key: 'refund_qty', label: 'كمية المرتجع', format: 'number', tone: 'warning' },
      { key: 'refund_amount', label: 'قيمة المرتجع', format: 'money', tone: 'danger' },
      { key: 'net_revenue', label: 'صافي المبيعات', format: 'money', tone: 'success' },
      { key: 'cogs', label: 'تكلفة المبيعات', format: 'money', tone: 'warning' },
      { key: 'gross_profit', label: 'مجمل الربح', format: 'money', tone: 'success' },
      { key: 'margin_pct', label: 'الهامش %', format: 'percent', tone: 'info' },
    ],
    sections: [
      {
        id: 'items',
        title: 'المنتجات',
        extractRows: (p) => reportRows(p, ['items']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: salesByProductFields,
        titleKey: 'product_name',
        metaKey: 'net_revenue',
      },
      {
        id: 'by-category',
        title: 'ملخص التصنيفات',
        extractRows: (p) => reportRows(p, ['by_category']),
        fields: [
          { key: 'category_name', label: 'التصنيف', format: 'text', primary: true },
          { key: 'qty', label: 'الكمية', format: 'number' },
          { key: 'revenue', label: 'الإيراد الإجمالي', format: 'money' },
        ],
      },
      {
        id: 'by-branch',
        title: 'حسب الفرع',
        extractRows: (p) => {
          const data = extractData<Record<string, unknown>>(p as never) ?? {};
          return Array.isArray(data.by_branch) ? reportRows(data.by_branch, ['by_branch']) : [];
        },
        fields: [
          { key: 'branch_name', label: 'الفرع', format: 'text', primary: true },
          { key: 'qty_sold', label: 'الكمية', format: 'number' },
          { key: 'net_revenue', label: 'صافي المبيعات', format: 'money' },
        ],
      },
      {
        id: 'daily',
        title: 'الاتجاه اليومي',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'qty', label: 'الكمية', format: 'number' },
          { key: 'net', label: 'صافي المبيعات', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'sales-product-detail',
    title: 'تفاصيل مبيعات المنتج',
    description: 'تفاصيل أسطر المبيعات والمرتجعات لمنتج محدد',
    group: 'sales',
    icon: 'search',
    webRoute: '/reports/sales/product-detail',
    savedReportType: 'sales-product-detail',
    permission: 'view_reports',
    apiMethod: 'salesProductDetail',
    requiredFilter: 'product',
    filters: ['dateRange', 'branch', 'product', 'status', 'comparison', 'perPage'],
    paginated: true,
    useAggregates: true,
    exportSupported: true,
    exportEndpoint: '/reports/sales/product-detail',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    metrics: [
      { key: 'sale_count', label: 'عدد الفواتير', format: 'number', tone: 'info' },
      { key: 'qty_sold', label: 'الكمية المباعة', format: 'number', tone: 'primary' },
      { key: 'gross_revenue', label: 'الإيراد الإجمالي', format: 'money', tone: 'primary' },
      { key: 'refund_qty', label: 'كمية المرتجع', format: 'number', tone: 'warning' },
      { key: 'refund_amount', label: 'قيمة المرتجع', format: 'money', tone: 'danger' },
      { key: 'net_revenue', label: 'صافي المبيعات', format: 'money', tone: 'success' },
      { key: 'cogs', label: 'تكلفة المبيعات', format: 'money', tone: 'warning' },
      { key: 'gross_profit', label: 'مجمل الربح', format: 'money', tone: 'success' },
      { key: 'margin_pct', label: 'الهامش %', format: 'percent', tone: 'info' },
    ],
    sections: [
      {
        id: 'lines',
        title: 'أسطر المبيعات',
        extractRows: (p) => reportRows(p, ['lines']),
        drillDown: (row) => (row.sale_id ? { screen: 'SaleDetail', params: { id: Number(row.sale_id) } } : null),
        fields: salesProductDetailFields,
        titleKey: 'invoice_number',
        metaKey: 'line_total',
      },
      {
        id: 'top-customers',
        title: 'أعلى العملاء شراءً للمنتج',
        extractRows: (p) => reportRows(p, ['top_customers']),
        drillDown: (row) => (row.customer_id ? { screen: 'CustomerDetail', params: { id: Number(row.customer_id) } } : null),
        fields: [
          { key: 'customer_name', label: 'العميل', format: 'text', primary: true },
          { key: 'qty', label: 'الكمية', format: 'number' },
          { key: 'revenue', label: 'الإيراد', format: 'money' },
        ],
      },
      {
        id: 'daily',
        title: 'المبيعات اليومية',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'qty', label: 'الكمية', format: 'number' },
          { key: 'net', label: 'صافي المبيعات', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'sales-by-category',
    title: 'مبيعات حسب التصنيف',
    description: 'تجميع المبيعات والمرتجعات والربحية حسب التصنيف',
    group: 'sales',
    icon: 'bar-chart',
    webRoute: '/reports/sales/by-category',
    savedReportType: 'sales-by-category',
    permission: 'view_reports',
    apiMethod: 'salesByCategory',
    filters: ['dateRange', 'branch', 'category', 'status', 'includeEmptyCategories', 'search', 'comparison', 'perPage'],
    paginated: true,
    useAggregates: true,
    exportSupported: true,
    exportEndpoint: '/reports/sales/by-category',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'by_category', labelKey: 'category_name', valueKey: 'net_revenue', valueFormat: 'money' },
    metrics: [
      { key: 'category_count', label: 'عدد التصنيفات', format: 'number', tone: 'info' },
      { key: 'sale_count', label: 'عدد الفواتير', format: 'number', tone: 'info' },
      { key: 'qty_sold', label: 'الكمية المباعة', format: 'number', tone: 'primary' },
      { key: 'gross_revenue', label: 'الإيراد الإجمالي', format: 'money', tone: 'primary' },
      { key: 'refund_amount', label: 'قيمة المرتجع', format: 'money', tone: 'danger' },
      { key: 'net_revenue', label: 'صافي المبيعات', format: 'money', tone: 'success' },
      { key: 'cogs', label: 'تكلفة المبيعات', format: 'money', tone: 'warning' },
      { key: 'gross_profit', label: 'مجمل الربح', format: 'money', tone: 'success' },
      { key: 'margin_pct', label: 'الهامش %', format: 'percent', tone: 'info' },
    ],
    sections: [
      {
        id: 'by_category',
        title: 'التصنيفات',
        extractRows: (p) => reportRows(p, ['by_category', 'items']),
        fields: salesByCategoryFields,
        titleKey: 'category_name',
        metaKey: 'net_revenue',
      },
      {
        id: 'top-products',
        title: 'أعلى المنتجات',
        extractRows: (p) => reportRows(p, ['top_products']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: [
          { key: 'product_name', label: 'المنتج', format: 'text', primary: true },
          { key: 'category_name', label: 'التصنيف', format: 'text' },
          { key: 'qty_sold', label: 'الكمية', format: 'number' },
          { key: 'gross_revenue', label: 'الإيراد الإجمالي', format: 'money' },
        ],
      },
      {
        id: 'by-branch',
        title: 'حسب الفرع',
        extractRows: (p) => {
          const data = extractData<Record<string, unknown>>(p as never) ?? {};
          return Array.isArray(data.by_branch) ? reportRows(data.by_branch, ['by_branch']) : [];
        },
        fields: [
          { key: 'branch_name', label: 'الفرع', format: 'text', primary: true },
          { key: 'qty_sold', label: 'الكمية', format: 'number' },
          { key: 'net_revenue', label: 'صافي المبيعات', format: 'money' },
        ],
      },
      {
        id: 'daily',
        title: 'الاتجاه اليومي',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'qty', label: 'الكمية', format: 'number' },
          { key: 'net', label: 'صافي المبيعات', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'sales-category-detail',
    title: 'تفاصيل مبيعات التصنيف',
    description: 'تفاصيل أسطر المبيعات والربحية لتصنيف محدد',
    group: 'sales',
    icon: 'search',
    webRoute: '/reports/sales/category-detail',
    savedReportType: 'sales-category-detail',
    permission: 'view_reports',
    apiMethod: 'salesCategoryDetail',
    requiredFilter: 'category',
    filters: ['dateRange', 'branch', 'category', 'status', 'comparison', 'perPage'],
    paginated: true,
    useAggregates: true,
    exportSupported: true,
    exportEndpoint: '/reports/sales/category-detail',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    metrics: [
      { key: 'sale_count', label: 'عدد الفواتير', format: 'number', tone: 'info' },
      { key: 'qty_sold', label: 'الكمية المباعة', format: 'number', tone: 'primary' },
      { key: 'gross_revenue', label: 'الإيراد الإجمالي', format: 'money', tone: 'primary' },
      { key: 'refund_amount', label: 'قيمة المرتجع', format: 'money', tone: 'danger' },
      { key: 'net_revenue', label: 'صافي المبيعات', format: 'money', tone: 'success' },
      { key: 'cogs', label: 'تكلفة المبيعات', format: 'money', tone: 'warning' },
      { key: 'gross_profit', label: 'مجمل الربح', format: 'money', tone: 'success' },
      { key: 'margin_pct', label: 'الهامش %', format: 'percent', tone: 'info' },
    ],
    sections: [
      {
        id: 'lines',
        title: 'أسطر المبيعات',
        extractRows: (p) => reportRows(p, ['lines']),
        drillDown: (row) => (row.sale_id ? { screen: 'SaleDetail', params: { id: Number(row.sale_id) } } : null),
        fields: salesDetailFields,
        titleKey: 'invoice_number',
        metaKey: 'line_total',
      },
      {
        id: 'top-products',
        title: 'أعلى المنتجات في التصنيف',
        extractRows: (p) => reportRows(p, ['top_products']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: [
          { key: 'product_name', label: 'المنتج', format: 'text', primary: true },
          { key: 'qty_sold', label: 'الكمية', format: 'number' },
          { key: 'gross_revenue', label: 'الإيراد الإجمالي', format: 'money' },
        ],
      },
      {
        id: 'top-customers',
        title: 'أعلى العملاء في التصنيف',
        extractRows: (p) => reportRows(p, ['top_customers']),
        drillDown: (row) => (row.customer_id ? { screen: 'CustomerDetail', params: { id: Number(row.customer_id) } } : null),
        fields: [
          { key: 'customer_name', label: 'العميل', format: 'text', primary: true },
          { key: 'qty', label: 'الكمية', format: 'number' },
          { key: 'revenue', label: 'الإيراد', format: 'money' },
        ],
      },
      {
        id: 'daily',
        title: 'المبيعات اليومية',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'qty', label: 'الكمية', format: 'number' },
          { key: 'net', label: 'صافي المبيعات', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'sales-refunds',
    title: 'تقرير المرتجعات',
    description: 'ملخص المرتجعات وتفاصيلها حسب الفترة والسبب والمنتج',
    group: 'sales',
    icon: 'replay',
    webRoute: '/reports/sales/refunds',
    savedReportType: 'refunds',
    permission: 'view_reports',
    apiMethod: 'refunds',
    filters: ['dateRange', 'branch', 'status', 'comparison', 'perPage'],
    paginated: true,
    useAggregates: true,
    exportSupported: true,
    exportEndpoint: '/reports/refunds',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'daily', labelKey: 'date', valueKey: 'total', valueFormat: 'money' },
    extractBanner: refundChannelWarning,
    metrics: [
      { key: 'total_refunds', label: 'إجمالي المرتجعات', format: 'money', tone: 'danger' },
      { key: 'total_count', label: 'عدد المرتجعات', format: 'number', tone: 'info' },
      { key: 'average_refund', label: 'متوسط المرتجع', format: 'money', tone: 'warning' },
      { key: 'total_cash_refunds', label: 'استرداد نقدي', format: 'money', tone: 'danger' },
      { key: 'total_card_refunds', label: 'استرداد بطاقات/بنكي', format: 'money', tone: 'warning' },
      { key: 'refund_rate_pct', label: 'نسبة المرتجعات %', format: 'percent', tone: 'info' },
    ],
    sections: [
      {
        id: 'daily',
        title: 'المرتجعات اليومية',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'count', label: 'العدد', format: 'number' },
          { key: 'total', label: 'المبلغ', format: 'money' },
        ],
      },
      {
        id: 'by-reason',
        title: 'حسب السبب',
        extractRows: (p) => reportRows(p, ['by_reason']),
        fields: [
          { key: 'reason', label: 'السبب', format: 'text', primary: true },
          { key: 'count', label: 'العدد', format: 'number' },
          { key: 'total', label: 'المبلغ', format: 'money' },
        ],
      },
      {
        id: 'by-product',
        title: 'حسب المنتج',
        extractRows: (p) => reportRows(p, ['by_product']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: [
          { key: 'product_name', label: 'المنتج', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'total', label: 'المبلغ', format: 'money' },
        ],
      },
      {
        id: 'channel-differences',
        title: 'مرتجعات بفروق في قنوات الاسترداد',
        extractRows: refundsWithChannelDifference,
        drillDown: (row) => (row.sale_id ? { screen: 'SaleDetail', params: { id: Number(row.sale_id) } } : null),
        fields: [
          { key: 'invoice_number', label: 'الفاتورة', format: 'text', primary: true },
          { key: 'total', label: 'إجمالي المرتجع', format: 'money' },
          { key: 'cash_refund_amount', label: 'نقدي', format: 'money' },
          { key: 'card_refund_amount', label: 'غير نقدي', format: 'money' },
          { key: 'channel_difference', label: 'فرق القنوات', format: 'money' },
        ],
      },
      {
        id: 'refunds',
        title: 'تفاصيل المرتجعات',
        extractRows: (p) => reportRows(p, ['refunds', 'items', 'data']),
        drillDown: (row) => (row.sale_id ? { screen: 'SaleDetail', params: { id: Number(row.sale_id) } } : null),
        fields: [
          { key: 'invoice_number', label: 'الفاتورة', format: 'text', primary: true },
          { key: 'customer_name', label: 'العميل', format: 'text' },
          { key: 'user_name', label: 'بواسطة', format: 'text' },
          { key: 'total', label: 'المبلغ', format: 'money' },
          { key: 'cash_refund_amount', label: 'نقدي', format: 'money' },
          { key: 'card_refund_amount', label: 'غير نقدي', format: 'money' },
          { key: 'reason', label: 'السبب', format: 'text' },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'completed_at', label: 'تاريخ الإتمام', format: 'date' },
          { key: 'created_at', label: 'تاريخ الإنشاء', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'sales-returns-by-product',
    title: 'مرتجعات بيع بالمنتج',
    description: 'كميات وقيم المرتجعات مجمعة حسب المنتج',
    group: 'sales',
    icon: 'inventory-2',
    webRoute: '/reports/sales-returns-by-product',
    savedReportType: 'sales-returns-by-product',
    permission: 'view_reports',
    apiMethod: 'salesReturnsByProduct',
    filters: ['dateRange', 'branch', 'category', 'product', 'status', 'search', 'comparison', 'perPage'],
    paginated: true,
    useAggregates: true,
    exportSupported: true,
    exportEndpoint: '/reports/sales-returns-by-product',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'rows', labelKey: 'product_name', valueKey: 'returned_amount', valueFormat: 'money' },
    metrics: [
      { key: 'total_amount', label: 'إجمالي المبلغ', format: 'money', tone: 'danger' },
      { key: 'total_quantity', label: 'إجمالي الكمية', format: 'number', tone: 'warning' },
      { key: 'total_return_transactions', label: 'عدد العمليات', format: 'number', tone: 'info' },
      { key: 'product_count', label: 'عدد المنتجات', format: 'number', tone: 'primary' },
      { key: 'average_return_value', label: 'متوسط المرتجع', format: 'money', tone: 'info' },
    ],
    sections: [
      {
        id: 'rows',
        title: 'المنتجات',
        extractRows: (p) => reportRows(p, ['items', 'data', 'rows', 'products']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: productReturnFields,
        titleKey: 'product_name',
        metaKey: 'returned_amount',
      },
      {
        id: 'by-category',
        title: 'حسب التصنيف',
        extractRows: (p) => reportRows(p, ['by_category']),
        fields: [
          { key: 'category_name', label: 'التصنيف', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'amount', label: 'القيمة', format: 'money' },
        ],
      },
      {
        id: 'daily',
        title: 'الاتجاه اليومي',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'amount', label: 'القيمة', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'purchase-returns-by-product',
    title: 'مرتجعات شراء بالمنتج',
    description: 'مرتجعات المشتريات مجمعة حسب المنتج والمورد',
    group: 'purchases',
    icon: 'shopping-cart',
    webRoute: '/reports/purchase-returns-by-product',
    savedReportType: 'purchase-returns-by-product',
    permission: 'view_reports',
    apiMethod: 'purchaseReturnsByProduct',
    filters: ['dateRange', 'branch', 'category', 'product', 'status', 'search', 'comparison', 'perPage'],
    paginated: true,
    useAggregates: true,
    exportSupported: true,
    exportEndpoint: '/reports/purchase-returns-by-product',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'rows', labelKey: 'product_name', valueKey: 'returned_amount', valueFormat: 'money' },
    metrics: [
      { key: 'total_amount', label: 'إجمالي المبلغ', format: 'money', tone: 'danger' },
      { key: 'total_quantity', label: 'إجمالي الكمية', format: 'number', tone: 'warning' },
      { key: 'total_return_transactions', label: 'عدد العمليات', format: 'number', tone: 'info' },
      { key: 'product_count', label: 'عدد المنتجات', format: 'number', tone: 'primary' },
      { key: 'total_suppliers', label: 'عدد الموردين', format: 'number', tone: 'info' },
      { key: 'average_return_value', label: 'متوسط المرتجع', format: 'money', tone: 'info' },
    ],
    sections: [
      {
        id: 'rows',
        title: 'المنتجات',
        extractRows: (p) => reportRows(p, ['items', 'data', 'rows', 'products']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: productReturnFields,
        titleKey: 'product_name',
        metaKey: 'returned_amount',
      },
      {
        id: 'by-supplier',
        title: 'حسب المورد',
        extractRows: (p) => reportRows(p, ['by_supplier']),
        fields: [
          { key: 'supplier_name', label: 'المورد', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'amount', label: 'القيمة', format: 'money' },
        ],
      },
      {
        id: 'daily',
        title: 'الاتجاه اليومي',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'amount', label: 'القيمة', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'sales-returns-by-category',
    title: 'مرتجعات بيع بالتصنيف',
    description: 'كميات وقيم مرتجعات البيع مجمعة حسب التصنيف',
    group: 'sales',
    icon: 'inventory-2',
    webRoute: '/reports/sales-returns-by-category',
    savedReportType: 'sales-returns-by-category',
    permission: 'view_reports',
    apiMethod: 'salesReturnsByCategory',
    filters: ['dateRange', 'branch', 'category', 'status', 'search', 'comparison', 'perPage'],
    paginated: true,
    useAggregates: true,
    exportSupported: true,
    exportEndpoint: '/reports/sales-returns-by-category',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'rows', labelKey: 'category_name', valueKey: 'returned_amount', valueFormat: 'money' },
    metrics: [
      { key: 'total_amount', label: 'إجمالي المبلغ', format: 'money', tone: 'danger' },
      { key: 'total_quantity', label: 'إجمالي الكمية', format: 'number', tone: 'warning' },
      { key: 'total_return_transactions', label: 'عدد العمليات', format: 'number', tone: 'info' },
      { key: 'category_count', label: 'عدد التصنيفات', format: 'number', tone: 'primary' },
      { key: 'average_return_value', label: 'متوسط المرتجع', format: 'money', tone: 'info' },
    ],
    sections: [
      {
        id: 'rows',
        title: 'التصنيفات',
        extractRows: (p) => reportRows(p, ['items', 'data', 'rows', 'categories']),
        fields: categoryReturnFields,
        titleKey: 'category_name',
        metaKey: 'returned_amount',
      },
      {
        id: 'top-products',
        title: 'أعلى المنتجات إرجاعاً',
        extractRows: (p) => reportRows(p, ['top_products']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: [
          { key: 'product_name', label: 'المنتج', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'amount', label: 'القيمة', format: 'money' },
        ],
      },
      {
        id: 'daily',
        title: 'الاتجاه اليومي',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'amount', label: 'القيمة', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'sales-tax',
    title: 'تقرير الضرائب',
    description: 'الضريبة الإجمالية والمستردة وصافي الضريبة المستحقة حسب اليوم والمنتج',
    group: 'sales',
    icon: 'receipt-long',
    webRoute: '/reports/sales/tax',
    savedReportType: 'tax',
    permission: 'view_reports',
    apiMethod: 'tax',
    filters: ['dateRange', 'branch', 'status', 'comparison'],
    exportSupported: true,
    exportEndpoint: '/reports/tax',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'daily', labelKey: 'date', valueKey: 'tax', valueFormat: 'money' },
    metrics: [
      { key: 'net_tax', label: 'صافي الضريبة المستحقة', format: 'money', tone: 'primary' },
      { key: 'total_tax', label: 'الضريبة الإجمالية', format: 'money', tone: 'warning' },
      { key: 'total_refund_tax', label: 'ضريبة المرتجعات', format: 'money', tone: 'danger' },
      { key: 'net_revenue', label: 'صافي المبيعات الخاضعة', format: 'money', tone: 'success' },
      { key: 'total_revenue', label: 'إجمالي المبيعات', format: 'money', tone: 'info' },
      { key: 'total_refund_revenue', label: 'مبيعات المرتجعات', format: 'money', tone: 'danger' },
      { key: 'effective_rate', label: 'المعدل الفعلي للضريبة %', format: 'percent', tone: 'info' },
    ],
    sections: [
      {
        id: 'daily',
        title: 'الضريبة اليومية',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'sales', label: 'المبيعات', format: 'money' },
          { key: 'gross_tax', label: 'الضريبة الإجمالية', format: 'money' },
          { key: 'refund_tax', label: 'ضريبة المرتجعات', format: 'money' },
          { key: 'tax', label: 'صافي الضريبة', format: 'money' },
        ],
      },
      {
        id: 'by-product',
        title: 'حسب المنتج',
        extractRows: (p) =>
          reportRows(p, ['by_product']).map((row) => {
            const sales = Number(row.total_sales ?? 0);
            const tax = Number(row.total_tax ?? 0);
            return {
              ...row,
              effective_tax_pct: row.effective_rate ?? (sales > 0 ? Math.round((tax / sales) * 10000) / 100 : 0),
            };
          }),
        fields: [
          { key: 'name', label: 'المنتج', format: 'text', primary: true },
          { key: 'total_sales', label: 'الإيراد', format: 'money' },
          { key: 'total_tax', label: 'الضريبة', format: 'money' },
          { key: 'effective_tax_pct', label: 'نسبة الضريبة %', format: 'percent' },
        ],
      },
    ],
  },
  {
    id: 'purchase-returns-by-category',
    title: 'مرتجعات شراء بالتصنيف',
    description: 'كميات وقيم مرتجعات الشراء مجمعة حسب التصنيف والمورد',
    group: 'purchases',
    icon: 'shopping-cart',
    webRoute: '/reports/purchase-returns-by-category',
    savedReportType: 'purchase-returns-by-category',
    permission: 'view_reports',
    apiMethod: 'purchaseReturnsByCategory',
    filters: ['dateRange', 'branch', 'category', 'status', 'search', 'comparison', 'perPage'],
    paginated: true,
    useAggregates: true,
    exportSupported: true,
    exportEndpoint: '/reports/purchase-returns-by-category',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'rows', labelKey: 'category_name', valueKey: 'returned_amount', valueFormat: 'money' },
    metrics: [
      { key: 'total_amount', label: 'إجمالي المبلغ', format: 'money', tone: 'danger' },
      { key: 'total_quantity', label: 'إجمالي الكمية', format: 'number', tone: 'warning' },
      { key: 'total_return_transactions', label: 'عدد العمليات', format: 'number', tone: 'info' },
      { key: 'category_count', label: 'عدد التصنيفات', format: 'number', tone: 'primary' },
      { key: 'total_suppliers', label: 'عدد الموردين', format: 'number', tone: 'info' },
      { key: 'average_return_value', label: 'متوسط المرتجع', format: 'money', tone: 'info' },
    ],
    sections: [
      {
        id: 'rows',
        title: 'التصنيفات',
        extractRows: (p) => reportRows(p, ['items', 'data', 'rows', 'categories']),
        fields: categoryReturnFields,
        titleKey: 'category_name',
        metaKey: 'returned_amount',
      },
      {
        id: 'by-supplier',
        title: 'حسب المورد',
        extractRows: (p) => reportRows(p, ['by_supplier']),
        fields: [
          { key: 'supplier_name', label: 'المورد', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'amount', label: 'القيمة', format: 'money' },
        ],
      },
      {
        id: 'top-products',
        title: 'أعلى المنتجات إرجاعاً',
        extractRows: (p) => reportRows(p, ['top_products']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: [
          { key: 'product_name', label: 'المنتج', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'amount', label: 'القيمة', format: 'money' },
        ],
      },
      {
        id: 'daily',
        title: 'الاتجاه اليومي',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'amount', label: 'القيمة', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'sales-layaway',
    title: 'البيع الآجل والتقسيط',
    description: 'محفظة خطط التقسيط وتحصيلات الفترة والأقساط المتبقية والمتأخرة',
    group: 'sales',
    icon: 'schedule',
    webRoute: '/reports/sales/layaway',
    savedReportType: 'layaway',
    permission: 'view_reports',
    apiMethod: 'layaway',
    filters: ['dateRange', 'branch', 'status', 'overdueOnly', 'search', 'perPage'],
    paginated: true,
    useAggregates: true,
    exportSupported: true,
    exportEndpoint: '/reports/layaway',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    metrics: [
      { key: 'totalPlans', label: 'إجمالي الخطط', format: 'number', tone: 'info' },
      { key: 'activePlans', label: 'خطط نشطة', format: 'number', tone: 'primary' },
      { key: 'overduePlans', label: 'خطط متأخرة', format: 'number', tone: 'danger' },
      { key: 'totalRemaining', label: 'المتبقي القائم', format: 'money', tone: 'warning' },
      { key: 'overdueAmount', label: 'المبلغ المتأخر', format: 'money', tone: 'danger' },
      { key: 'totalAmount', label: 'قيمة العقود القائمة', format: 'money', tone: 'primary' },
      { key: 'periodCollections', label: 'تحصيلات الفترة', format: 'money', tone: 'success' },
      { key: 'newPlans', label: 'خطط جديدة بالفترة', format: 'number', tone: 'info' },
    ],
    sections: [
      {
        id: 'plans',
        title: 'الخطط',
        extractRows: (p) => reportRows(p, ['plans', 'items', 'data']),
        drillDown: (row) => (row.customer_id ? { screen: 'CustomerDetail', params: { id: Number(row.customer_id) } } : null),
        fields: [
          { key: 'customer_name', label: 'العميل', format: 'text', primary: true },
          { key: 'customer_phone', label: 'الهاتف', format: 'text' },
          { key: 'invoice_number', label: 'الفاتورة', format: 'text' },
          { key: 'branch_name', label: 'الفرع', format: 'text' },
          { key: 'total_amount', label: 'الإجمالي', format: 'money' },
          { key: 'paid_amount', label: 'المدفوع', format: 'money' },
          { key: 'remaining', label: 'المتبقي', format: 'money' },
          { key: 'next_due_date', label: 'الاستحقاق القادم', format: 'date' },
          { key: 'status', label: 'الحالة', format: 'badge' },
        ],
      },
      {
        id: 'by-status',
        title: 'حسب الحالة',
        extractRows: (p) => reportRows(p, ['by_status']),
        fields: [
          { key: 'status', label: 'الحالة', format: 'badge', primary: true },
          { key: 'count', label: 'العدد', format: 'number' },
          { key: 'remaining', label: 'المتبقي', format: 'money' },
        ],
      },
      {
        id: 'aging',
        title: 'أعمار المتأخرات',
        extractRows: (p) => reportRows(p, ['aging']),
        fields: [
          { key: 'bucket', label: 'الفئة', format: 'badge', primary: true },
          { key: 'count', label: 'الخطط', format: 'number' },
          { key: 'amount', label: 'المبلغ', format: 'money' },
        ],
      },
      {
        id: 'upcoming-dues',
        title: 'الأقساط المستحقة قريباً',
        extractRows: (p) => reportRows(p, ['upcoming_dues']),
        fields: [
          { key: 'customer_name', label: 'العميل', format: 'text', primary: true },
          { key: 'due_date', label: 'تاريخ الاستحقاق', format: 'date' },
          { key: 'amount', label: 'المبلغ', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'sales-hourly',
    title: 'مبيعات بالساعة',
    description: 'توزيع المبيعات والمرتجعات والطلبات على ساعات اليوم',
    group: 'sales',
    icon: 'access-time',
    webRoute: '/reports/sales/hourly',
    savedReportType: 'hourly-sales',
    permission: 'view_reports',
    apiMethod: 'hourlySales',
    filters: ['dateRange', 'branch', 'comparison'],
    exportSupported: true,
    exportEndpoint: '/reports/sales/hourly',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'hourly', labelKey: 'hour', valueKey: 'net_revenue', valueFormat: 'money' },
    metrics: [
      { key: 'peak_hour', label: 'ساعة الذروة', format: 'text', tone: 'info' },
      { key: 'peak_revenue', label: 'إيراد الذروة', format: 'money', tone: 'primary' },
      { key: 'total_revenue', label: 'صافي الإيراد', format: 'money', tone: 'success' },
      { key: 'total_orders', label: 'إجمالي الطلبات', format: 'number', tone: 'info' },
      { key: 'total_refunds', label: 'إجمالي المرتجعات', format: 'money', tone: 'danger' },
      { key: 'avg_order_value', label: 'متوسط الطلب', format: 'money', tone: 'info' },
    ],
    sections: [
      {
        id: 'hourly',
        title: 'حسب الساعة',
        extractRows: (p) => reportRows(p, ['hourly', 'hours']),
        fields: [
          { key: 'hour', label: 'الساعة', format: 'text', primary: true },
          { key: 'orders', label: 'الطلبات', format: 'number' },
          { key: 'gross_revenue', label: 'الإيراد الإجمالي', format: 'money' },
          { key: 'refunds', label: 'المرتجعات', format: 'money' },
          { key: 'tax_excluded', label: 'ضريبة غير شاملة', format: 'money' },
          { key: 'net_revenue', label: 'صافي الإيراد', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'inventory-valuation',
    title: 'تقييم المخزون',
    description: 'قيمة المخزون الحالية حسب المستودع والفئة والمنتج',
    group: 'inventory',
    icon: 'warehouse',
    webRoute: '/reports/inventory/valuation',
    savedReportType: 'inventory-valuation',
    permission: INVENTORY_ACCOUNTING_PERMISSIONS,
    apiMethod: 'inventoryValuation',
    useAggregates: true,
    filters: ['warehouse', 'category', 'comparison', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportEndpoint: '/reports/inventory/valuation',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    exportType: 'inventory',
    chart: { sectionId: 'by_warehouse', labelKey: 'warehouse_name', valueKey: 'total_value', valueFormat: 'money' },
    metrics: [
      { key: 'grand_total_value', label: 'إجمالي قيمة المخزون', format: 'money', tone: 'primary' },
      { key: 'total_quantity', label: 'إجمالي الكمية', format: 'number', tone: 'info' },
      { key: 'avg_value_per_unit', label: 'متوسط تكلفة الوحدة', format: 'money', tone: 'success' },
      { key: 'product_count', label: 'عدد المنتجات', format: 'number' },
      { key: 'warehouse_count', label: 'عدد المستودعات', format: 'number' },
    ],
    sections: [
      {
        id: 'by_warehouse',
        title: 'حسب المستودع',
        extractRows: (p) => reportRows(p, ['by_warehouse']),
        fields: [
          { key: 'warehouse_name', label: 'المستودع', format: 'text', primary: true },
          { key: 'total_quantity', label: 'الكمية', format: 'number' },
          { key: 'total_value', label: 'القيمة', format: 'money' },
          { key: 'share_pct', label: 'الحصة %', format: 'percent' },
        ],
      },
      {
        id: 'by_category',
        title: 'حسب الفئة',
        extractRows: (p) => reportRows(p, ['by_category']),
        fields: [
          { key: 'category_name', label: 'الفئة', format: 'text', primary: true },
          { key: 'product_count', label: 'عدد المنتجات', format: 'number' },
          { key: 'total_value', label: 'القيمة', format: 'money' },
        ],
      },
      {
        id: 'products',
        title: 'المنتجات',
        extractRows: (p) => reportRows(p, ['rows', 'products']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: [
          { key: 'product_name', label: 'المنتج', format: 'text', primary: true },
          { key: 'barcode', label: 'الباركود', format: 'text' },
          { key: 'warehouse_name', label: 'المستودع', format: 'text' },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'unit_cost', label: 'تكلفة الوحدة', format: 'money' },
          { key: 'line_value', label: 'القيمة', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'inventory-movements',
    title: 'حركات المخزون',
    description: 'تحويلات وتسويات المخزون عبر المستودعات',
    group: 'inventory',
    icon: 'swap-horiz',
    webRoute: '/reports/inventory/movements',
    savedReportType: 'inventory-movements',
    permission: INVENTORY_ACCOUNTING_PERMISSIONS,
    apiMethod: 'inventoryMovements',
    useAggregates: true,
    filters: ['dateRange', 'branch', 'warehouse', 'movementType', 'status', 'comparison', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportEndpoint: '/reports/inventory/movements',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'by_warehouse', labelKey: 'warehouse_name', valueKey: 'transfers', valueFormat: 'number' },
    metrics: [
      { key: 'transfers_count', label: 'عدد التحويلات', format: 'number', tone: 'info' },
      { key: 'adjustments_count', label: 'عدد التسويات', format: 'number', tone: 'warning' },
      { key: 'total_items_moved', label: 'إجمالي الأصناف', format: 'number' },
      { key: 'net_transfers', label: 'صافي التحويلات', format: 'number' },
    ],
    sections: [
      {
        id: 'by_warehouse',
        title: 'حسب المستودع',
        extractRows: (p) => reportRows(p, ['by_warehouse']),
        fields: [
          { key: 'warehouse_name', label: 'المستودع', format: 'text', primary: true },
          { key: 'transfers', label: 'تحويلات', format: 'number' },
          { key: 'adjustments', label: 'تسويات', format: 'number' },
          { key: 'items', label: 'الأصناف', format: 'number' },
        ],
      },
      {
        id: 'by_status',
        title: 'حسب الحالة',
        extractRows: (p) => reportRows(p, ['by_status']),
        fields: [
          { key: 'status', label: 'الحالة', format: 'badge', primary: true },
          { key: 'count', label: 'العدد', format: 'number' },
        ],
      },
      {
        id: 'daily',
        title: 'الحركات اليومية',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'transfers', label: 'تحويلات', format: 'number' },
          { key: 'adjustments', label: 'تسويات', format: 'number' },
        ],
      },
      {
        id: 'rows',
        title: 'الحركات',
        extractRows: (p) =>
          reportRows(p, ['rows']).map((row) => {
            const mType = String(row.type ?? row.movement_type ?? '');
            const warehouseDisplay =
              mType === 'transfer'
                ? `${String(row.from ?? row.from_warehouse ?? '—')} → ${String(row.to ?? row.to_warehouse ?? '—')}`
                : String(row.warehouse ?? row.warehouse_name ?? '—');
            return {
              ...row,
              movement_type: mType,
              warehouse_display: warehouseDisplay,
            };
          }),
        fields: [
          { key: 'reference', label: 'المرجع', format: 'text', primary: true },
          { key: 'movement_type', label: 'النوع', format: 'badge' },
          { key: 'warehouse_display', label: 'المستودع / المسار', format: 'text' },
          { key: 'items_count', label: 'عدد الأصناف', format: 'number' },
          { key: 'items_qty', label: 'الكمية', format: 'number' },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'inventory-expiry',
    title: 'تقرير الصلاحية',
    description: 'دفعات قريبة الانتهاء أو منتهية وأرصدة بدون دفعات',
    group: 'inventory',
    icon: 'event-busy',
    webRoute: '/reports/inventory/expiry',
    savedReportType: 'inventory-expiry',
    permission: INVENTORY_ACCOUNTING_PERMISSIONS,
    apiMethod: 'inventoryExpiry',
    useAggregates: true,
    filters: ['branch', 'warehouse', 'product', 'expiryOptions', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportEndpoint: '/reports/inventory/expiry',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'by_warehouse', labelKey: 'warehouse_name', valueKey: 'quantity', valueFormat: 'number' },
    extractBanner: (p) => {
      const summary = reportSummary(p);
      const unbatchedQty = Number(summary.unbatched_qty ?? 0);
      const unbatchedProducts = Number(summary.unbatched_product_count ?? 0);
      if (unbatchedQty > 0) {
        return `تنبيه تتبع الصلاحية: توجد كمية (${unbatchedQty}) موزعة على ${unbatchedProducts || 1} صنف بدون رقم دفعة أو تاريخ صلاحية.`;
      }
      return null;
    },
    metrics: [
      { key: 'total_qty', label: 'إجمالي الكمية المتتبعة', format: 'number', tone: 'primary' },
      { key: 'expired_qty', label: 'كمية منتهية', format: 'number', tone: 'danger' },
      { key: 'near_expiry_qty', label: 'قريبة الانتهاء', format: 'number', tone: 'warning' },
      { key: 'unbatched_qty', label: 'بدون دفعة', format: 'number', tone: 'info' },
      { key: 'batch_count', label: 'عدد الدفعات', format: 'number' },
    ],
    sections: [
      {
        id: 'by_status',
        title: 'حسب الحالة',
        extractRows: (p) => reportRows(p, ['by_status']),
        fields: [
          { key: 'status', label: 'الحالة', format: 'badge', primary: true },
          { key: 'quantity', label: 'الكمية', format: 'number' },
        ],
      },
      {
        id: 'by_warehouse',
        title: 'حسب المستودع',
        extractRows: (p) => reportRows(p, ['by_warehouse']),
        fields: [
          { key: 'warehouse_name', label: 'المستودع', format: 'text', primary: true },
          { key: 'expired_qty', label: 'منتهي', format: 'number' },
          { key: 'near_expiry_qty', label: 'قريب الانتهاء', format: 'number' },
          { key: 'quantity', label: 'الإجمالي', format: 'number' },
        ],
      },
      {
        id: 'batches',
        title: 'الدفعات',
        extractRows: (p) => reportRows(p, ['rows']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: [
          { key: 'product_name', label: 'المنتج', format: 'text', primary: true },
          { key: 'batch_number', label: 'الدفعة', format: 'text' },
          { key: 'warehouse_name', label: 'المستودع', format: 'text' },
          { key: 'branch_name', label: 'الفرع', format: 'text' },
          { key: 'quantity', label: 'الكمية', format: 'number' },
          { key: 'expiry_date', label: 'الانتهاء', format: 'date' },
          { key: 'days_to_expiry', label: 'الأيام المتبقية', format: 'number' },
          { key: 'status', label: 'الحالة', format: 'badge' },
        ],
      },
    ],
  },
  {
    id: 'low-stock',
    title: 'تنبيهات انخفاض المخزون',
    description: 'المنتجات المتتبعة التي بلغ رصيدها حد التنبيه أو نفدت',
    group: 'inventory',
    icon: 'warning',
    webRoute: '/reports/low-stock',
    savedReportType: 'low-stock',
    permission: 'view_reports',
    apiMethod: 'lowStock',
    filters: ['branch', 'search'],
    clientFilter: true,
    metrics: [
      { key: 'low_product_count', label: 'أصناف منخفضة المخزون', format: 'number', tone: 'warning' },
      { key: 'out_of_stock_count', label: 'أصناف نافدة', format: 'number', tone: 'danger' },
      { key: 'total_shortfall', label: 'إجمالي العجز عن الحد الأدنى', format: 'number', tone: 'warning' },
      { key: 'total_stock_value', label: 'قيمة الرصيد المتبقي', format: 'money', tone: 'info' },
    ],
    sections: [
      {
        id: 'products',
        title: 'المنتجات المنخفضة',
        extractRows: (p) =>
          reportRows(p, ['data', 'products']).map((row) => ({
            ...row,
            category_name:
              row.category_name ??
              (row.category && typeof row.category === 'object'
                ? (row.category as Record<string, unknown>).name
                : row.category) ??
              '—',
            shortfall: Math.max(0, Number(row.min_stock_alert ?? 0) - Number(row.stock_quantity ?? 0)),
          })),
        drillDown: (row) => (row.id ? { screen: 'ProductInsights', params: { productId: Number(row.id) } } : null),
        fields: [
          { key: 'name', label: 'المنتج', format: 'text', primary: true },
          { key: 'barcode', label: 'الباركود', format: 'text' },
          { key: 'category_name', label: 'التصنيف', format: 'text' },
          { key: 'stock_quantity', label: 'الرصيد الحالي', format: 'number' },
          { key: 'min_stock_alert', label: 'حد التنبيه', format: 'number' },
          { key: 'shortfall', label: 'العجز', format: 'number' },
          { key: 'cost_price', label: 'سعر التكلفة', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'raw-materials',
    title: 'تقارير الخامات',
    description: 'مخزون، تنبيهات، صلاحية، ومشتريات الخامات',
    group: 'inventory',
    icon: 'science',
    webRoute: '/reports/inventory/raw-materials',
    savedReportType: 'raw-materials',
    permission: 'view_reports',
    apiMethod: 'rawMaterialsReport',
    filters: [],
    metrics: [],
    sections: [],
  },
  {
    id: 'customers-aging',
    title: 'أعمار ديون العملاء',
    description: 'توزيع الديون المفتوحة وخطط التقسيط حسب فترات التأخير',
    group: 'customers',
    icon: 'people',
    webRoute: '/reports/customers/aging',
    savedReportType: 'customer-aging',
    permission: 'view_reports',
    apiMethod: 'customerAging',
    filters: ['branch', 'search'],
    searchPlaceholder: 'customers.list.filter.searchPlaceholder',
    clientFilter: true,
    extractBanner: (p) => {
      const s = reportSummary(p);
      return typeof s.note_ar === 'string' && s.note_ar.trim() ? s.note_ar.trim() : null;
    },
    metrics: [
      { key: 'total_debt', label: 'إجمالي الديون', format: 'money', tone: 'danger' },
      { key: 'total_customers', label: 'عدد العملاء', format: 'number', tone: 'info' },
      { key: 'current', label: '0 - 30 يوم', format: 'money', tone: 'primary' },
      { key: 'days_30', label: '31 - 60 يوم', format: 'money', tone: 'warning' },
      { key: 'days_60', label: '61 - 90 يوم', format: 'money', tone: 'warning' },
      { key: 'days_90_plus', label: 'أكثر من 90 يوم', format: 'money', tone: 'danger' },
    ],
    sections: [
      {
        id: 'customers',
        title: 'العملاء',
        extractRows: (p) => reportRows(p, ['customers', 'data']),
        drillDown: (row) => (row.id ? { screen: 'CustomerDetail', params: { id: Number(row.id) } } : null),
        fields: [
          { key: 'name', label: 'العميل', format: 'text', primary: true },
          { key: 'phone', label: 'الهاتف', format: 'text' },
          { key: 'debt', label: 'الدين', format: 'money' },
          { key: 'days_overdue', label: 'فترة التأخير', format: 'text' },
          { key: 'bucket', label: 'الشريحة', format: 'badge' },
        ],
      },
    ],
  },
  {
    id: 'suppliers-aging',
    title: 'أعمار مستحقات الموردين',
    description: 'أرصدة الموردين وفواتير الشراء المفتوحة حسب فترات الاستحقاق',
    group: 'suppliers',
    icon: 'local-shipping',
    webRoute: '/reports/suppliers/aging',
    savedReportType: 'supplier-aging',
    permission: 'view_reports',
    apiMethod: 'supplierAging',
    filters: ['branch', 'search'],
    searchPlaceholder: 'suppliers.list.searchPlaceholder',
    clientFilter: true,
    clientSearchNotice: 'reports.supplierAging.searchNote',
    extractBanner: () => 'reports.supplierAging.creditNote',
    metrics: [
      { key: 'total_balance', label: 'reports.supplierAging.openInvoiceBalance', format: 'money', tone: 'danger' },
      { key: 'total_suppliers', label: 'عدد الموردين', format: 'number', tone: 'info' },
      { key: 'current', label: '0 - 30 يوم', format: 'money', tone: 'primary' },
      { key: 'days_30', label: '31 - 60 يوم', format: 'money', tone: 'warning' },
      { key: 'days_60', label: '61 - 90 يوم', format: 'money', tone: 'warning' },
      { key: 'days_90_plus', label: 'أكثر من 90 يوم', format: 'money', tone: 'danger' },
    ],
    sections: [
      {
        id: 'suppliers',
        title: 'الموردون',
        extractRows: (p) => reportRows(p, ['suppliers', 'data']),
        drillDown: (row) =>
          row.id ? { screen: 'SupplierStatement', params: { id: Number(row.id), name: String(row.name ?? '') } } : null,
        fields: [
          { key: 'name', label: 'المورد', format: 'text', primary: true },
          { key: 'phone', label: 'الهاتف', format: 'text' },
          { key: 'balance', label: 'reports.supplierAging.openInvoiceBalance', format: 'money' },
          { key: 'total_purchases', label: 'إجمالي المشتريات', format: 'money' },
          { key: 'total_paid', label: 'إجمالي المدفوع', format: 'money' },
          { key: 'days', label: 'الأيام', format: 'number' },
          { key: 'bucket', label: 'الفترة', format: 'badge' },
        ],
      },
    ],
  },
  {
    id: 'marketing-coupons',
    title: 'تقرير الكوبونات',
    description: 'استخدامات الكوبونات الفعّالة والمعكوسة وصافي المبيعات المحققة',
    group: 'marketing',
    icon: 'local-offer',
    webRoute: '/reports/marketing/coupons',
    savedReportType: 'coupons',
    permission: 'view_reports',
    apiMethod: 'coupons',
    filters: ['dateRange', 'branch', 'couponCode', 'customer', 'cashier', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'coupons',
    exportFormats: ['xlsx', 'pdf'],
    chart: { sectionId: 'by-coupon', labelKey: 'code', valueKey: 'total_coupon_discount', valueFormat: 'money' },
    metrics: [
      { key: 'total_usages', label: 'إجمالي الاستخدامات', format: 'number', tone: 'info' },
      { key: 'active_usages', label: 'استخدامات فعّالة', format: 'number', tone: 'success' },
      { key: 'reversed_usages', label: 'استخدامات معكوسة', format: 'number', tone: 'danger' },
      { key: 'total_coupon_discount', label: 'صافي خصم الكوبونات', format: 'money', tone: 'warning' },
      { key: 'gross_sales_before_coupon', label: 'المبيعات قبل الخصم', format: 'money', tone: 'primary' },
      { key: 'net_sales_after_coupon', label: 'صافي المبيعات بعد الكوبون', format: 'money', tone: 'success' },
    ],
    sections: [
      {
        id: 'by-coupon',
        title: 'الأداء حسب الكوبون',
        extractRows: (p) => reportRows(p, ['by_coupon']),
        fields: [
          { key: 'code', label: 'الكوبون', format: 'text', primary: true },
          { key: 'name', label: 'الاسم', format: 'text' },
          { key: 'usage_count', label: 'الاستخدامات', format: 'number' },
          { key: 'reversed_count', label: 'معكوس', format: 'number' },
          { key: 'total_coupon_discount', label: 'الخصم', format: 'money' },
          { key: 'gross_sales', label: 'إجمالي المبيعات', format: 'money' },
          { key: 'net_sales', label: 'صافي المبيعات', format: 'money' },
        ],
      },
      {
        id: 'usages',
        title: 'سجل الاستخدامات',
        extractRows: (p) => reportRows(p, ['usages']),
        drillDown: (row) => (row.sale_id ? { screen: 'SaleDetail', params: { id: Number(row.sale_id) } } : null),
        fields: [
          { key: 'coupon_code', label: 'الكوبون', format: 'text', primary: true },
          { key: 'invoice_number', label: 'الفاتورة', format: 'text' },
          { key: 'customer_name', label: 'العميل', format: 'text' },
          { key: 'branch_name', label: 'الفرع', format: 'text' },
          { key: 'cashier_name', label: 'الكاشير', format: 'text' },
          { key: 'coupon_discount', label: 'الخصم', format: 'money' },
          { key: 'sale_total', label: 'قيمة الفاتورة', format: 'money' },
          { key: 'reversal_status', label: 'الحالة', format: 'badge' },
          { key: 'used_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'marketing-promotions',
    title: 'تقرير العروض',
    description: 'العروض الترويجية وسجل استخداماتها الفعلي والخصومات المحققة',
    group: 'marketing',
    icon: 'campaign',
    webRoute: '/reports/marketing/promotions',
    savedReportType: 'promotions',
    permission: 'view_reports',
    apiMethod: 'promotions',
    filters: ['dateRange', 'branch', 'customer', 'perPage'],
    paginated: true,
    chart: { sectionId: 'by-promotion', labelKey: 'name', valueKey: 'total_discount', valueFormat: 'money' },
    extractBanner: (p) => {
      const data = extractData<Record<string, unknown>>(p as never) ?? {};
      const meta = (data.meta as Record<string, unknown> | undefined) ?? {};
      const note = meta.tracking_note_ar ?? meta.note_ar ?? meta.note ?? data.tracking_note;
      return typeof note === 'string' && note.trim() ? note.trim() : null;
    },
    metrics: [
      { key: 'total_promotions', label: 'إجمالي العروض', format: 'number', tone: 'info' },
      { key: 'active', label: 'عروض نشطة', format: 'number', tone: 'success' },
      { key: 'total_usages', label: 'مرات التطبيق', format: 'number', tone: 'primary' },
      { key: 'reversed_usages', label: 'مرتجع / معكوس', format: 'number', tone: 'danger' },
      { key: 'unique_customers', label: 'عملاء مستفيدون', format: 'number', tone: 'info' },
      { key: 'total_discount', label: 'إجمالي الخصم', format: 'money', tone: 'warning' },
      { key: 'gross_sales_generated', label: 'المبيعات المحققة', format: 'money', tone: 'success' },
    ],
    sections: [
      {
        id: 'by-promotion',
        title: 'الأداء حسب العرض',
        extractRows: (p) => reportRows(p, ['by_promotion']),
        fields: [
          { key: 'name', label: 'العرض', format: 'text', primary: true },
          { key: 'usage_count', label: 'الاستخدامات', format: 'number' },
          { key: 'unique_customers', label: 'العملاء', format: 'number' },
          { key: 'total_discount', label: 'الخصم', format: 'money' },
          { key: 'generated_sales', label: 'المبيعات', format: 'money' },
        ],
      },
      {
        id: 'usages',
        title: 'سجل تطبيق العروض على الفواتير',
        extractRows: (p) => {
          const data = extractData<Record<string, unknown>>(p as never) ?? {};
          return Array.isArray(data.usages) ? reportRows(data, ['usages']) : [];
        },
        drillDown: (row) => (row.sale_id ? { screen: 'SaleDetail', params: { id: Number(row.sale_id) } } : null),
        fields: [
          { key: 'promotion_name', label: 'العرض', format: 'text', primary: true },
          { key: 'invoice_number', label: 'الفاتورة', format: 'text' },
          { key: 'customer_name', label: 'العميل', format: 'text' },
          { key: 'branch_name', label: 'الفرع', format: 'text' },
          { key: 'discount_applied', label: 'قيمة الخصم', format: 'money' },
          { key: 'sale_total', label: 'قيمة الفاتورة', format: 'money' },
          { key: 'usage_status', label: 'الحالة', format: 'badge' },
          { key: 'applied_at', label: 'التاريخ', format: 'date' },
        ],
      },
      {
        id: 'promotions',
        title: 'كتالوج العروض المسجلة',
        extractRows: (p) => {
          const data = extractData<Record<string, unknown>>(p as never) ?? {};
          return Array.isArray(data.promotions) ? reportRows(data, ['promotions']) : [];
        },
        fields: [
          { key: 'name', label: 'العرض', format: 'text', primary: true },
          { key: 'type', label: 'النوع', format: 'badge' },
          { key: 'is_active', label: 'نشط', format: 'badge' },
          { key: 'usage_count', label: 'مرات الاستخدام', format: 'number' },
          { key: 'total_discount', label: 'إجمالي الخصم', format: 'money' },
          { key: 'start_date', label: 'البداية', format: 'date' },
          { key: 'end_date', label: 'النهاية', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'gift-cards',
    title: 'بطاقات الهدايا',
    description: 'أرصدة وإصدارات واستخدامات بطاقات الهدايا',
    group: 'marketing',
    icon: 'card-giftcard',
    webRoute: '/reports/gift-cards',
    savedReportType: 'gift-cards',
    permission: 'view_reports',
    apiMethod: 'giftCards',
    filters: ['dateRange', 'branch', 'status', 'search'],
    clientFilter: true,
    metrics: [
      { key: 'total_cards', label: 'عدد البطاقات', format: 'number', tone: 'info' },
      { key: 'active_cards', label: 'البطاقات النشطة', format: 'number', tone: 'primary' },
      { key: 'total_issued', label: 'إجمالي القيمة المصدرة', format: 'money', tone: 'primary' },
      { key: 'total_used', label: 'المستخدم', format: 'money', tone: 'warning' },
      { key: 'total_remaining', label: 'الرصيد المتبقي (التزام)', format: 'money', tone: 'success' },
    ],
    sections: [
      {
        id: 'cards',
        title: 'البطاقات',
        extractRows: (p) =>
          reportRows(p, ['cards', 'data']).map((row) => ({
            ...row,
            status: computeGiftCardStatus(row),
          })),
        drillDown: (row) => (row.id ? { screen: 'GiftCardDetail', params: { id: Number(row.id) } } : null),
        fields: [
          { key: 'code', label: 'الكود', format: 'text', primary: true },
          { key: 'customer_name', label: 'العميل', format: 'text' },
          { key: 'initial_balance', label: 'الرصيد الابتدائي', format: 'money' },
          { key: 'remaining_balance', label: 'المتبقي', format: 'money' },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'expires_at', label: 'الانتهاء', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'treasury',
    title: 'تقرير الخزينة',
    description: 'تدفقات النقد داخل وخارج الخزائن وأرصدتها الحالية',
    group: 'finance',
    icon: 'account-balance-wallet',
    webRoute: '/reports/treasury',
    savedReportType: 'treasury',
    permission: FINANCE_REPORT_PERMISSIONS,
    allOfPermissions: ['view_reports'],
    feature: 'advanced_reports',
    apiMethod: 'treasurySummary',
    filters: ['dateRange', 'branch'],
    exportSupported: true,
    exportEndpoint: '/reports/treasury/summary',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'daily-cash-flow', labelKey: 'date', valueKey: 'net', valueFormat: 'money' },
    extractBanner: treasuryReportBanner,
    metrics: [
      { key: 'total_cash_in', label: 'إجمالي الوارد', format: 'money', tone: 'success' },
      { key: 'total_cash_out', label: 'إجمالي الصادر', format: 'money', tone: 'danger' },
      { key: 'net_balance', label: 'صافي التدفق للفترة', format: 'money', tone: 'primary' },
    ],
    sections: [
      {
        id: 'vaults',
        title: 'الخزائن',
        extractRows: (p) =>
          reportRows(p, ['vaults']).map((row) => ({
            ...row,
            period_net: row.period_net ?? Number(row.period_cash_in ?? 0) - Number(row.period_cash_out ?? 0),
          })),
        fields: [
          { key: 'vault_name', label: 'الخزينة', format: 'text', primary: true },
          { key: 'branch_name', label: 'الفرع', format: 'text' },
          { key: 'period_cash_in', label: 'وارد الفترة', format: 'money' },
          { key: 'period_cash_out', label: 'صادر الفترة', format: 'money' },
          { key: 'period_net', label: 'صافي الفترة', format: 'money' },
          { key: 'current_balance', label: 'الرصيد الحالي', format: 'money' },
        ],
      },
      {
        id: 'daily-cash-flow',
        title: 'التدفق النقدي اليومي',
        extractRows: (p) => reportRows(p, ['daily_cash_flow', 'daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'cash_in', label: 'الوارد', format: 'money' },
          { key: 'cash_out', label: 'الصادر', format: 'money' },
          { key: 'net', label: 'الصافي', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'expenses',
    title: 'تقرير المصروفات',
    description: 'المصروفات المدفوعة فعلياً والالتزامات المسجلة حسب التصنيف وطريقة الدفع واليوم',
    group: 'finance',
    icon: 'payments',
    webRoute: '/reports/expenses',
    savedReportType: 'expenses-summary',
    permission: FINANCE_REPORT_PERMISSIONS,
    allOfPermissions: ['view_reports'],
    feature: 'advanced_reports',
    apiMethod: 'expensesSummary',
    filters: ['dateRange', 'branch', 'expenseCategory', 'comparison'],
    exportSupported: true,
    exportEndpoint: '/reports/expenses/summary',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    chart: { sectionId: 'by-category', labelKey: 'category_name', valueKey: 'total', valueFormat: 'money' },
    metrics: [
      { key: 'total_expenses', label: 'المدفوع فعلياً (أساس نقدي)', format: 'money', tone: 'danger' },
      { key: 'payment_count', label: 'عدد دفعات السداد', format: 'number', tone: 'info' },
      { key: 'cash_expenses', label: 'مصروفات نقدية', format: 'money', tone: 'warning' },
      { key: 'non_cash_expenses', label: 'مصروفات غير نقدية', format: 'money', tone: 'info' },
      { key: 'registered_total', label: 'المصروفات المسجلة (التزام)', format: 'money', tone: 'primary' },
      { key: 'expense_count', label: 'عدد سندات المصروف', format: 'number', tone: 'info' },
      { key: 'unpaid_total', label: 'مصروفات غير مسددة', format: 'money', tone: 'warning' },
      { key: 'recurring_total', label: 'إجمالي المتكرر النشط', format: 'money', tone: 'info' },
    ],
    sections: [
      {
        id: 'by-category',
        title: 'حسب التصنيف',
        extractRows: (p) => reportRows(p, ['by_category']),
        fields: [
          { key: 'category_name', label: 'التصنيف', format: 'text', primary: true },
          { key: 'count', label: 'العدد', format: 'number' },
          { key: 'total', label: 'المبلغ', format: 'money' },
          { key: 'share_pct', label: 'الحصة %', format: 'percent' },
        ],
      },
      {
        id: 'by-payment-method',
        title: 'حسب طريقة الدفع',
        extractRows: (p) => reportRows(p, ['by_payment_method']),
        fields: [
          { key: 'payment_method', label: 'طريقة الدفع', format: 'badge', primary: true },
          { key: 'payment_count', label: 'عدد الدفعات', format: 'number' },
          { key: 'expense_count', label: 'عدد السندات', format: 'number' },
          { key: 'total', label: 'المبلغ', format: 'money' },
          { key: 'share_pct', label: 'الحصة %', format: 'percent' },
        ],
      },
      {
        id: 'by-payment-source',
        title: 'حسب حساب الدفع',
        extractRows: (p) => reportRows(p, ['by_payment_source']),
        fields: [
          { key: 'source_name', label: 'الحساب المالي', format: 'text', primary: true },
          { key: 'payment_method', label: 'طريقة الدفع', format: 'badge' },
          { key: 'payment_count', label: 'عدد الدفعات', format: 'number' },
          { key: 'expense_count', label: 'عدد السندات', format: 'number' },
          { key: 'total', label: 'المبلغ', format: 'money' },
          { key: 'share_pct', label: 'الحصة %', format: 'percent' },
        ],
      },
      {
        id: 'by-branch',
        title: 'حسب الفرع',
        extractRows: (p) => reportRows(p, ['by_branch']),
        fields: [
          { key: 'branch_name', label: 'الفرع', format: 'text', primary: true },
          { key: 'payment_count', label: 'عدد الدفعات', format: 'number' },
          { key: 'expense_count', label: 'عدد السندات', format: 'number' },
          { key: 'total', label: 'المبلغ', format: 'money' },
          { key: 'share_pct', label: 'الحصة %', format: 'percent' },
        ],
      },
      {
        id: 'daily',
        title: 'المصروفات اليومية',
        extractRows: (p) => reportRows(p, ['daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'count', label: 'العدد', format: 'number' },
          { key: 'total', label: 'المبلغ', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'profit-loss-operational',
    title: 'الأرباح والخسائر',
    description: 'قائمة دخل تشغيلية بدون موازنة: إيرادات، تكلفة، عمالة، مصروفات، وتسويات الفترات.',
    group: 'finance',
    icon: 'trending-up',
    webRoute: '/reports/profit-loss',
    savedReportType: 'profit-loss-operational',
    permission: FINANCE_REPORT_PERMISSIONS,
    allOfPermissions: ['view_reports'],
    feature: 'advanced_reports',
    apiMethod: 'profitLossOperational',
    filters: ['dateRange', 'branch', 'comparison'],
    exportSupported: true,
    exportEndpoint: '/reports/profit-loss/operational',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    extractBanner: (p) => {
      const data = extractData<Record<string, unknown>>(p as never) ?? (p as Record<string, unknown>) ?? {};
      const summary = (data.summary as Record<string, unknown> | undefined) ?? {};
      const dq = (data.data_quality as Record<string, unknown> | undefined) ?? {};
      const notes: string[] = [];
      if (typeof summary.cogs_note === 'string' && summary.cogs_note.trim()) {
        notes.push(summary.cogs_note.trim());
      } else if (summary.cogs_status === 'unavailable' || summary.profitability_status === 'unavailable') {
        notes.push('تكلفة البضاعة المباعة وصافي الربح غير متاحين لوجود مبيعات بدون تكلفة مسجلة.');
      }
      if (Number(dq.open_shifts_count ?? 0) > 0) {
        notes.push(`توجد ${dq.open_shifts_count} وردية مفتوحة حالياً (أرقام مؤقتة قبل الإغلاق).`);
      }
      if (Number(dq.pending_offline_orders_count ?? 0) > 0) {
        notes.push(`توجد ${dq.pending_offline_orders_count} طلبات غير متزامنة قد تؤثر على الإيرادات النهائية.`);
      }
      return notes.length ? notes.join(' · ') : null;
    },
    metrics: [
      { key: 'net_sales', label: 'صافي المبيعات', format: 'money', tone: 'primary' },
      { key: 'gross_profit', label: 'مجمل الربح', format: 'money', tone: 'success' },
      { key: 'gross_margin_pct', label: 'هامش مجمل %', format: 'percent', tone: 'info' },
      { key: 'prime_cost_pct', label: 'التكلفة الأساسية %', format: 'percent', tone: 'warning' },
      { key: 'net_profit', label: 'صافي الربح', format: 'money', tone: 'success' },
      { key: 'net_margin_pct', label: 'هامش صافي %', format: 'percent', tone: 'info' },
    ],
    sections: [
      {
        id: 'lines',
        title: 'قائمة الدخل للفترة',
        extractRows: (p) => {
          const data = (p as any)?.data ?? p;
          const sections = Array.isArray(data?.sections) ? data.sections : [];
          const rows: Record<string, unknown>[] = [];
          for (const section of sections) {
            const sectionLabel = String(section?.label || section?.section || '');
            for (const row of section?.rows || []) {
              rows.push({
                section: sectionLabel,
                label: row?.is_memo ? `${String(row?.label ?? '')} (توضيحي)` : row?.label,
                amount: row?.amount,
                pct_of_revenue: row?.pct_of_revenue,
                is_total: row?.is_total,
                is_memo: row?.is_memo,
              });
            }
          }
          return rows;
        },
        fields: [
          { key: 'section', label: 'القسم', format: 'text' },
          { key: 'label', label: 'البند', format: 'text', primary: true },
          { key: 'amount', label: 'المبلغ', format: 'money' },
          { key: 'pct_of_revenue', label: '% من الإيراد', format: 'percent' },
        ],
      },
      {
        id: 'ytd',
        title: 'تراكمي منذ بداية العام (YTD)',
        extractRows: (p) => {
          const data = (p as any)?.data ?? p;
          const ytdSections = Array.isArray(data?.ytd?.sections)
            ? data.ytd.sections
            : Array.isArray(data?.ytd?.statement?.sections)
              ? data.ytd.statement.sections
              : [];
          const rows: Record<string, unknown>[] = [];
          for (const section of ytdSections) {
            const sectionLabel = String(section?.label || section?.section || '');
            for (const row of section?.rows || []) {
              rows.push({
                section: sectionLabel,
                label: row?.is_memo ? `${String(row?.label ?? '')} (توضيحي)` : row?.label,
                amount: row?.amount,
                pct_of_revenue: row?.pct_of_revenue,
              });
            }
          }
          return rows;
        },
        fields: [
          { key: 'section', label: 'القسم', format: 'text' },
          { key: 'label', label: 'البند', format: 'text', primary: true },
          { key: 'amount', label: 'المبلغ (YTD)', format: 'money' },
          { key: 'pct_of_revenue', label: '% من الإيراد', format: 'percent' },
        ],
      },
    ],
  },
  {
    id: 'budget-vs-actual',
    title: 'الموازنة مقابل الفعلي',
    description: 'مقارنة المخطط بالمحقق للإيرادات والتكاليف والمصروفات.',
    group: 'finance',
    icon: 'pie-chart',
    webRoute: '/reports/budget-vs-actual',
    savedReportType: 'budget-vs-actual',
    defaultDatePreset: 'yearMonth',
    permission: FINANCE_REPORT_PERMISSIONS,
    allOfPermissions: ['view_reports'],
    feature: 'advanced_reports',
    apiMethod: 'budgetVsActual',
    filters: ['dateRange', 'yearMonth', 'branch', 'rollup', 'comparison'],
    exportSupported: true,
    exportEndpoint: '/reports/budget-vs-actual',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    extractBanner: (p) => {
      const data = extractData<Record<string, unknown>>(p as never) ?? (p as Record<string, unknown>) ?? {};
      const meta = (data.meta as Record<string, unknown> | undefined) ?? {};
      if (!meta.budget_name && !meta.note) return null;
      const parts: string[] = [];
      if (meta.budget_name) parts.push(`الموازنة المعتمدة: ${String(meta.budget_name)}`);
      if (meta.budget_scope === 'company_fallback') parts.push('يتم عرض موازنة المنشأة لعدم وجود موازنة مخصصة للفرع');
      if (typeof meta.note === 'string' && meta.note.trim()) parts.push(meta.note.trim());
      return parts.length ? parts.join(' · ') : null;
    },
    metrics: [
      { key: 'budget_revenue', label: 'هدف الإيراد', format: 'money', tone: 'info' },
      { key: 'actual_revenue', label: 'الإيراد الفعلي', format: 'money', tone: 'success' },
      { key: 'actual_net_profit', label: 'صافي الربح', format: 'money', tone: 'primary' },
      { key: 'actual_prime_cost_pct', label: 'التكلفة الأساسية %', format: 'percent', tone: 'warning' },
      { key: 'unbudgeted_expenses', label: 'خارج الموازنة', format: 'money', tone: 'danger' },
      { key: 'ytd_actual_revenue', label: 'إيراد منذ بداية العام', format: 'money', tone: 'info' },
    ],
    sections: [
      {
        id: 'lines',
        title: 'بنود الموازنة',
        extractRows: (p) => {
          const data = (p as any)?.data ?? p;
          if (data?.status === 'missing_budget') return [];
          const sections = Array.isArray(data?.sections) ? data.sections : [];
          const rows: Record<string, unknown>[] = [];
          for (const section of sections) {
            const sectionLabel = String(section?.label || section?.section || '');
            for (const row of section?.rows || []) {
              rows.push({
                section: sectionLabel,
                label: row?.label,
                budget: row?.budget,
                actual: row?.actual,
                variance: row?.variance,
                variance_pct: row?.variance_pct,
                favorable: row?.favorable,
                evaluation:
                  row?.favorable === true ? 'إيجابي' : row?.favorable === false ? 'تجاوز / سلبي' : 'محايد',
              });
            }
          }
          return rows;
        },
        fields: [
          { key: 'section', label: 'القسم', format: 'text' },
          { key: 'label', label: 'البند', format: 'text', primary: true },
          { key: 'budget', label: 'المخطط', format: 'money' },
          { key: 'actual', label: 'الفعلي', format: 'money' },
          { key: 'variance', label: 'الفرق', format: 'money' },
          { key: 'variance_pct', label: 'الفرق %', format: 'percent' },
          { key: 'evaluation', label: 'التقييم', format: 'text' },
        ],
      },
    ],
  },
  {
    id: 'dining',
    title: 'تقرير الصالة والطاولات',
    description: 'إشغال الطاولات والصالات وأداء النادل',
    group: 'operations',
    icon: 'restaurant',
    webRoute: '/reports/dining',
    savedReportType: 'dining',
    permission: 'view_reports',
    apiMethod: 'dining',
    filters: ['dateRange', 'branch'],
    chart: { sectionId: 'waiters', labelKey: 'waiter_name', valueKey: 'revenue', valueFormat: 'money' },
    metrics: [
      { key: 'total_tables', label: 'إجمالي الطاولات', format: 'number', tone: 'info' },
      { key: 'occupied', label: 'مشغولة', format: 'number', tone: 'warning' },
      { key: 'reserved', label: 'محجوزة', format: 'number', tone: 'info' },
      { key: 'utilization', label: 'نسبة الإشغال %', format: 'percent', tone: 'primary' },
    ],
    sections: [
      {
        id: 'waiters',
        title: 'أداء النادل',
        extractRows: (p) => reportRows(p, ['waiter_performance']),
        fields: [
          { key: 'waiter_name', label: 'النادل', format: 'text', primary: true },
          { key: 'orders', label: 'الطلبات', format: 'number' },
          { key: 'revenue', label: 'الإيراد', format: 'money' },
        ],
      },
      {
        id: 'halls',
        title: 'الصالات',
        extractRows: (p) => reportRows(p, ['halls']),
        fields: [
          { key: 'name', label: 'الصالة', format: 'text', primary: true },
          { key: 'tables_count', label: 'عدد الطاولات', format: 'number' },
        ],
      },
    ],
  },
  {
    id: 'delivery',
    title: 'تقرير التوصيل',
    description: 'التوصيلات والرسوم وتحصيلات السائقين (COD) حسب السائق والحالة',
    group: 'operations',
    icon: 'delivery-dining',
    webRoute: '/reports/delivery',
    savedReportType: 'delivery',
    permission: 'view_reports',
    apiMethod: 'delivery',
    filters: ['dateRange', 'branch', 'perPage'],
    paginated: true,
    chart: { sectionId: 'by-driver', labelKey: 'driver_name', valueKey: 'deliveries', valueFormat: 'number' },
    metrics: [
      { key: 'total_deliveries', label: 'عدد التوصيلات', format: 'number', tone: 'info' },
      { key: 'total_fees', label: 'إجمالي رسوم التوصيل', format: 'money', tone: 'primary' },
      { key: 'avg_fee', label: 'متوسط الرسوم', format: 'money', tone: 'info' },
      { key: 'driver_cod_deliveries', label: 'طلبات تحصيل سائق (COD)', format: 'number', tone: 'warning' },
      { key: 'total_amount_to_collect', label: 'المطلوب تحصيله (COD)', format: 'money', tone: 'primary' },
      { key: 'total_collected', label: 'المحصّل بواسطة السائقين', format: 'money', tone: 'success' },
      { key: 'total_due_from_driver', label: 'عهدة مستحقة على السائقين', format: 'money', tone: 'danger' },
      { key: 'failed_collections', label: 'تحصيلات متعثرة', format: 'number', tone: 'danger' },
    ],
    sections: [
      {
        id: 'by-status',
        title: 'حسب الحالة',
        extractRows: (p) => reportRows(p, ['by_status']),
        fields: [
          { key: 'status', label: 'الحالة', format: 'badge', primary: true },
          { key: 'count', label: 'العدد', format: 'number' },
        ],
      },
      {
        id: 'by-driver',
        title: 'أداء السائقين',
        extractRows: (p) => reportRows(p, ['by_driver']),
        fields: [
          { key: 'driver_name', label: 'السائق', format: 'text', primary: true },
          { key: 'deliveries', label: 'عدد التوصيلات', format: 'number' },
          { key: 'total_fees', label: 'إجمالي الرسوم', format: 'money' },
        ],
      },
      {
        id: 'deliveries',
        title: 'التوصيلات',
        extractRows: (p) =>
          reportRows(p, ['deliveries', 'data']).map((row) => ({
            ...row,
            delivery_ref: row.order_number ? String(row.order_number) : row.id ? `#${String(row.id)}` : '—',
          })),
        drillDown: (row) => (row.sale_id ? { screen: 'SaleDetail', params: { id: Number(row.sale_id) } } : null),
        fields: [
          { key: 'delivery_ref', label: 'رقم التوصيل', format: 'text', primary: true },
          { key: 'customer_name', label: 'العميل', format: 'text' },
          { key: 'driver_name', label: 'السائق', format: 'text' },
          { key: 'fee', label: 'الرسوم', format: 'money' },
          { key: 'payment_collection_method', label: 'طريقة التحصيل', format: 'text' },
          { key: 'amount_to_collect', label: 'المطلوب تحصيله', format: 'money' },
          { key: 'collected_amount', label: 'المحصّل', format: 'money' },
          { key: 'amount_due_from_driver', label: 'المستحق من السائق', format: 'money' },
          { key: 'collection_status', label: 'حالة التحصيل', format: 'badge' },
          { key: 'status', label: 'حالة التوصيل', format: 'badge' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'shifts',
    title: 'أداء الورديات',
    description: 'مبيعات الورديات، المرتجعات، والفروقات النقدية عبر الأدراج',
    group: 'operations',
    icon: 'schedule',
    webRoute: '/reports/shifts',
    savedReportType: 'shifts',
    permission: 'view_reports',
    feature: 'advanced_reports',
    apiMethod: 'shiftPerformance',
    filters: ['dateRange', 'branch', 'comparison'],
    metrics: [
      { key: 'total_shifts', label: 'عدد الورديات', format: 'number', tone: 'info' },
      { key: 'total_sales_count', label: 'عدد الفواتير', format: 'number', tone: 'primary' },
      { key: 'total_sales_total', label: 'إجمالي المبيعات', format: 'money', tone: 'primary' },
      { key: 'total_refunds', label: 'إجمالي المرتجعات', format: 'money', tone: 'danger' },
      { key: 'avg_discrepancy', label: 'متوسط الفرق النقدي', format: 'money', tone: 'warning' },
    ],
    sections: [
      {
        id: 'shifts',
        title: 'الورديات',
        extractRows: (p) => reportRows(p, ['shifts']),
        fields: [
          { key: 'user_name', label: 'الكاشير / المسؤول', format: 'text', primary: true },
          { key: 'branch_name', label: 'الفرع', format: 'text' },
          { key: 'mode', label: 'نظام الأدراج', format: 'text' },
          { key: 'register_count', label: 'الأجهزة', format: 'number' },
          { key: 'session_count', label: 'الجلسات', format: 'number' },
          { key: 'sales_total', label: 'المبيعات', format: 'money' },
          { key: 'sales_count', label: 'عدد الفواتير', format: 'number' },
          { key: 'starting_cash', label: 'الافتتاحي', format: 'money' },
          { key: 'expected_cash', label: 'النقد المتوقع', format: 'money' },
          { key: 'actual_cash', label: 'الفعلي', format: 'money' },
          { key: 'discrepancy', label: 'صافي الفرق', format: 'money' },
          { key: 'total_shortage', label: 'إجمالي العجز', format: 'money' },
          { key: 'total_overage', label: 'إجمالي الزيادة', format: 'money' },
          { key: 'opened_at', label: 'الافتتاح', format: 'date' },
          { key: 'closed_at', label: 'الإغلاق', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'saved-reports',
    title: 'التقارير المحفوظة',
    description: 'تقارير محفوظة مسبقاً',
    group: 'other',
    icon: 'bookmark',
    webRoute: '/reports/saved',
    permission: 'view_reports',
    apiMethod: 'savedList',
    filters: ['perPage'],
    paginated: true,
    metrics: [],
    sections: [
      {
        id: 'saved',
        title: 'المحفوظة',
        extractRows: (p) => {
          const data = reportSummary(p);
          const nested = data.data;
          if (Array.isArray(nested)) return nested as Record<string, unknown>[];
          return reportRows(p, ['data']);
        },
        fields: [
          { key: 'name', label: 'الاسم', format: 'text', primary: true },
          { key: 'type', label: 'النوع', format: 'text' },
          { key: 'branch_name', label: 'الفرع', format: 'text' },
          { key: 'created_at', label: 'تاريخ الحفظ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'partner-performance',
    title: 'تقارير الشريك',
    description: 'ملخص المبيعات والمصروفات والأرباح حسب الفترة والفرع (صلاحية شريك)',
    group: 'other',
    icon: 'business-center',
    webRoute: '/reports/partner',
    savedReportType: 'partner',
    defaultDatePreset: 'thisMonth',
    permission: 'view_partner_reports',
    usePartnerApi: true,
    apiMethod: 'comprehensive',
    filters: ['dateRange', 'branch', 'comparison'],
    chart: { sectionId: 'daily-trend', labelKey: 'date', valueKey: 'total', valueFormat: 'money' },
    metrics: [
      { key: 'total_sales', label: 'إجمالي المبيعات', format: 'money', tone: 'primary' },
      { key: 'net_sales', label: 'صافي المبيعات', format: 'money', tone: 'success' },
      { key: 'sales_count', label: 'عدد الفواتير', format: 'number', tone: 'info' },
      { key: 'average_sale', label: 'متوسط الفاتورة', format: 'money', tone: 'info' },
      { key: 'total_expenses', label: 'إجمالي المصروفات', format: 'money', tone: 'danger' },
      { key: 'cogs', label: 'تكلفة المبيعات', format: 'money', tone: 'warning' },
      { key: 'gross_profit', label: 'مجمل الربح', format: 'money', tone: 'success' },
      { key: 'net_profit', label: 'صافي الربح', format: 'money', tone: 'success' },
      { key: 'profit_margin', label: 'هامش الربح %', format: 'percent', tone: 'warning' },
    ],
    sections: [
      {
        id: 'branches',
        title: 'حسب الفرع',
        extractRows: (p) => reportRows(p, ['by_branch']),
        fields: [
          { key: 'branch_name', label: 'الفرع', format: 'text', primary: true },
          { key: 'sales_count', label: 'الفواتير', format: 'number' },
          { key: 'total_sales', label: 'إجمالي المبيعات', format: 'money' },
          { key: 'net_sales', label: 'صافي المبيعات', format: 'money' },
          { key: 'total_expenses', label: 'المصروفات', format: 'money' },
          { key: 'net', label: 'صافي النتيجة', format: 'money' },
        ],
      },
      {
        id: 'by-payment-method',
        title: 'حسب طريقة الدفع',
        extractRows: (p) => {
          const data = extractData<Record<string, unknown>>(p as never) ?? {};
          const raw = data.by_payment_method;
          if (Array.isArray(raw)) return reportRows(data, ['by_payment_method']);
          if (raw && typeof raw === 'object') {
            return Object.entries(raw as Record<string, Record<string, unknown>>).map(([method, val]) => ({
              payment_method: method,
              count: Number(val?.count ?? 0),
              total: Number(val?.total ?? val?.amount ?? 0),
            }));
          }
          return [];
        },
        fields: [
          { key: 'payment_method', label: 'طريقة الدفع', format: 'badge', primary: true },
          { key: 'count', label: 'العدد', format: 'number' },
          { key: 'total', label: 'الإجمالي', format: 'money' },
        ],
      },
      {
        id: 'daily-trend',
        title: 'الاتجاه اليومي',
        extractRows: (p) => reportRows(p, ['daily_trend', 'daily']),
        fields: [
          { key: 'date', label: 'التاريخ', format: 'text', primary: true },
          { key: 'count', label: 'الفواتير', format: 'number' },
          { key: 'total', label: 'المبيعات', format: 'money' },
        ],
      },
      {
        id: 'top-products',
        title: 'أفضل المنتجات',
        extractRows: (p) => reportRows(p, ['top_products']),
        fields: [
          { key: 'name', label: 'المنتج', format: 'text', primary: true },
          { key: 'total_quantity', label: 'الكمية', format: 'number' },
          { key: 'total_revenue', label: 'الإيراد', format: 'money' },
        ],
      },
    ],
  },
  {
    id: 'inventory-stock-counts',
    title: 'تقرير الجرد',
    description: 'جلسات الجرد وحالاتها',
    group: 'inventory',
    icon: 'fact-check',
    webRoute: '/reports/inventory/stock-counts',
    savedReportType: 'stock-counts',
    permission: 'view_reports',
    apiMethod: 'stockCounts',
    filters: ['dateRange', 'branch', 'status', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'stock-counts',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_counts', label: 'إجمالي الجرد', format: 'number', tone: 'info' },
      { key: 'posted', label: 'مرحّل', format: 'number', tone: 'success' },
      { key: 'draft', label: 'مسودة', format: 'number', tone: 'warning' },
      { key: 'cancelled', label: 'ملغي', format: 'number', tone: 'danger' },
    ],
    sections: [
      {
        id: 'counts',
        title: 'جلسات الجرد',
        extractRows: (p) => reportRows(p, ['counts']),
        fields: [
          { key: 'warehouse_name', label: 'المستودع', format: 'text', primary: true },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'created_by_name', label: 'أنشأها', format: 'text' },
          { key: 'notes', label: 'ملاحظات', format: 'text' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
          { key: 'posted_at', label: 'ترحيل', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'inventory-stock-adjustments',
    title: 'تقرير التسويات',
    description: 'تسويات المخزون والقيم والأسباب',
    group: 'inventory',
    icon: 'tune',
    webRoute: '/reports/inventory/stock-adjustments',
    savedReportType: 'stock-adjustments',
    permission: 'view_reports',
    apiMethod: 'stockAdjustments',
    filters: ['dateRange', 'branch', 'type', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'stock-adjustments',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_adjustments', label: 'عدد التسويات', format: 'number', tone: 'info' },
      { key: 'total_value', label: 'إجمالي القيمة', format: 'money', tone: 'warning' },
    ],
    sections: [
      {
        id: 'adjustments',
        title: 'التسويات',
        extractRows: (p) => reportRows(p, ['adjustments']),
        fields: [
          { key: 'reference_no', label: 'المرجع', format: 'text', primary: true },
          { key: 'type', label: 'النوع', format: 'badge' },
          { key: 'warehouse_name', label: 'المستودع', format: 'text' },
          { key: 'reason', label: 'السبب', format: 'badge' },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'created_by_name', label: 'أنشأها', format: 'text' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'inventory-stock-transfers',
    title: 'تقرير التحويلات',
    description: 'تحويلات بين المستودعات وتكاليف الشحن',
    group: 'inventory',
    icon: 'swap-horiz',
    webRoute: '/reports/inventory/stock-transfers',
    savedReportType: 'stock-transfers',
    permission: 'view_reports',
    apiMethod: 'stockTransfers',
    filters: ['dateRange', 'warehouse', 'status', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'stock-transfers',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_transfers', label: 'إجمالي التحويلات', format: 'number', tone: 'info' },
      { key: 'completed', label: 'مكتمل', format: 'number', tone: 'success' },
      { key: 'in_transit', label: 'في الطريق', format: 'number', tone: 'warning' },
      { key: 'total_shipping_cost', label: 'تكلفة الشحن', format: 'money', tone: 'primary' },
    ],
    sections: [
      {
        id: 'transfers',
        title: 'التحويلات',
        extractRows: (p) => reportRows(p, ['transfers']),
        fields: [
          { key: 'reference_no', label: 'المرجع', format: 'text', primary: true },
          { key: 'from_warehouse', label: 'من', format: 'text' },
          { key: 'to_warehouse', label: 'إلى', format: 'text' },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'shipping_cost', label: 'الشحن', format: 'money' },
          { key: 'created_by_name', label: 'أنشأها', format: 'text' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'inventory-warehouse-utilization',
    title: 'استخدام المستودعات',
    description: 'قيمة المخزون وعدد SKUs لكل مستودع حسب نطاق الفرع',
    group: 'inventory',
    icon: 'warehouse',
    webRoute: '/reports/inventory/warehouse-utilization',
    savedReportType: 'warehouse-utilization',
    permission: 'view_reports',
    apiMethod: 'warehouseUtilization',
    filters: ['branch', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'warehouse-utilization',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_warehouses', label: 'المستودعات', format: 'number', tone: 'info' },
      { key: 'total_skus', label: 'إجمالي SKUs', format: 'number', tone: 'warning' },
      { key: 'total_inventory_value', label: 'قيمة المخزون', format: 'money', tone: 'primary' },
    ],
    sections: [
      {
        id: 'warehouses',
        title: 'المستودعات',
        extractRows: (p) => reportRows(p, ['warehouses']),
        fields: [
          { key: 'name', label: 'المستودع', format: 'text', primary: true },
          { key: 'code', label: 'الكود', format: 'text' },
          { key: 'sku_count', label: 'SKUs', format: 'number' },
          { key: 'total_quantity', label: 'الكمية', format: 'number' },
          { key: 'inventory_value', label: 'القيمة', format: 'money' },
          { key: 'branch_names', label: 'الفروع', format: 'text' },
        ],
      },
    ],
  },
  {
    id: 'products-variants',
    title: 'متغيرات المنتجات',
    description: 'متغيرات المنتجات وسماتها وأسعارها الإضافية',
    group: 'inventory',
    icon: 'category',
    webRoute: '/reports/products/variants',
    savedReportType: 'product-variants',
    permission: 'view_reports',
    apiMethod: 'productVariants',
    filters: ['branch', 'product', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'product-variants',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_variants', label: 'إجمالي المتغيرات', format: 'number', tone: 'info' },
      { key: 'products_with_variants', label: 'منتجات بمتغيرات', format: 'number', tone: 'primary' },
      { key: 'total_additional_price', label: 'إجمالي السعر الإضافي', format: 'money', tone: 'warning' },
    ],
    sections: [
      {
        id: 'variants',
        title: 'المتغيرات',
        extractRows: (p) => reportRows(p, ['variants']),
        drillDown: (row) => (row.product_id ? { screen: 'ProductInsights', params: { productId: Number(row.product_id) } } : null),
        fields: [
          { key: 'product_name', label: 'المنتج', format: 'text', primary: true },
          { key: 'product_barcode', label: 'باركود المنتج', format: 'text' },
          { key: 'sku', label: 'SKU', format: 'text' },
          { key: 'attributes', label: 'السمات', format: 'text' },
          { key: 'additional_price', label: 'سعر إضافي', format: 'money' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'customers-loyalty',
    title: 'نقاط الولاء',
    description: 'معاملات نقاط الولاء وأعلى العملاء',
    group: 'customers',
    icon: 'stars',
    webRoute: '/reports/customers/loyalty',
    savedReportType: 'loyalty',
    permission: 'view_reports',
    apiMethod: 'loyalty',
    filters: ['dateRange', 'branch', 'customer', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'loyalty',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_transactions', label: 'المعاملات', format: 'number', tone: 'info' },
      { key: 'total_earned', label: 'نقاط مكتسبة', format: 'number', tone: 'success' },
      { key: 'total_redeemed', label: 'نقاط مستبدلة', format: 'number', tone: 'warning' },
      { key: 'unique_customers', label: 'عملاء', format: 'number', tone: 'primary' },
    ],
    sections: [
      {
        id: 'top-customers',
        title: 'أعلى العملاء',
        extractRows: (p) => reportRows(p, ['top_customers']),
        drillDown: (row) => (row.customer_id ? { screen: 'CustomerDetail', params: { id: Number(row.customer_id) } } : null),
        fields: [
          { key: 'customer_name', label: 'العميل', format: 'text', primary: true },
          { key: 'earned', label: 'مكتسب', format: 'number' },
          { key: 'redeemed', label: 'مستبدل', format: 'number' },
          { key: 'current_balance', label: 'الرصيد', format: 'number' },
        ],
      },
      {
        id: 'transactions',
        title: 'المعاملات',
        extractRows: (p) => reportRows(p, ['transactions']),
        drillDown: (row) => (row.customer_id ? { screen: 'CustomerDetail', params: { id: Number(row.customer_id) } } : null),
        fields: [
          { key: 'customer_name', label: 'العميل', format: 'text', primary: true },
          { key: 'points_earned', label: 'مكتسب', format: 'number' },
          { key: 'points_redeemed', label: 'مستبدل', format: 'number' },
          { key: 'description', label: 'الوصف', format: 'text' },
          { key: 'reference_type', label: 'النوع', format: 'badge' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'customers-wallet',
    title: 'تقرير المحفظة',
    description: 'معاملات محفظة العملاء والأرصدة قبل وبعد الحركة',
    group: 'customers',
    icon: 'account-balance-wallet',
    webRoute: '/reports/customers/wallet',
    savedReportType: 'wallet',
    permission: 'view_reports',
    apiMethod: 'wallet',
    filters: ['dateRange', 'branch', 'customer', 'type', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'wallet',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_transactions', label: 'المعاملات', format: 'number', tone: 'info' },
      { key: 'total_credit', label: 'دائن', format: 'money', tone: 'success' },
      { key: 'total_debit', label: 'مدين', format: 'money', tone: 'danger' },
      { key: 'unique_customers', label: 'عملاء', format: 'number', tone: 'primary' },
    ],
    sections: [
      {
        id: 'transactions',
        title: 'المعاملات',
        extractRows: (p) => reportRows(p, ['transactions']),
        drillDown: (row) => (row.customer_id ? { screen: 'CustomerDetail', params: { id: Number(row.customer_id) } } : null),
        fields: [
          { key: 'customer_name', label: 'العميل', format: 'text', primary: true },
          { key: 'type', label: 'النوع', format: 'badge' },
          { key: 'amount', label: 'المبلغ', format: 'money' },
          { key: 'balance_before', label: 'الرصيد قبل', format: 'money' },
          { key: 'balance_after', label: 'الرصيد بعد', format: 'money' },
          { key: 'description', label: 'الوصف', format: 'text' },
          { key: 'user_name', label: 'بواسطة', format: 'text' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'suppliers-payments',
    title: 'مدفوعات الموردين',
    description: 'مدفوعات الموردين النقدية وتخصيص الأرصدة الدائنة',
    group: 'suppliers',
    icon: 'payments',
    webRoute: '/reports/suppliers/payments',
    savedReportType: 'supplier-payments',
    permission: 'view_reports',
    apiMethod: 'supplierPaymentsDetail',
    filters: ['dateRange', 'branch', 'supplier', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'supplier-payments',
    exportFormats: ['xlsx', 'pdf'],
    extractBanner: (p) => {
      const s = reportSummary(p);
      return typeof s.note_ar === 'string' && s.note_ar.trim() ? s.note_ar.trim() : null;
    },
    metrics: [
      { key: 'total_payments', label: 'عدد العمليات', format: 'number', tone: 'info' },
      { key: 'money_paid_amount', label: 'النقد والبنك المدفوع', format: 'money', tone: 'primary' },
      { key: 'credit_allocated_amount', label: 'الرصيد المخصّص', format: 'money', tone: 'warning' },
      { key: 'balance_settled_amount', label: 'إجمالي المسوّى', format: 'money', tone: 'success' },
      { key: 'activity_amount', label: 'إجمالي النشاط', format: 'money', tone: 'info' },
    ],
    sections: [
      {
        id: 'payments',
        title: 'المدفوعات',
        extractRows: (p) => reportRows(p, ['payments', 'data']),
        drillDown: (row) =>
          row.supplier_id
            ? { screen: 'SupplierStatement', params: { id: Number(row.supplier_id), name: String(row.supplier_name ?? '') } }
            : null,
        fields: [
          { key: 'supplier_name', label: 'المورد', format: 'text', primary: true },
          { key: 'amount', label: 'المبلغ', format: 'money' },
          { key: 'payment_method', label: 'الطريقة', format: 'badge' },
          { key: 'is_cash', label: 'حركة نقدية فعلية', format: 'text' },
          { key: 'label_ar', label: 'العملية', format: 'text' },
          { key: 'purchase_invoice', label: 'فاتورة الشراء', format: 'text' },
          { key: 'date', label: 'التاريخ', format: 'date' },
          { key: 'notes', label: 'ملاحظات', format: 'text' },
        ],
      },
    ],
  },
  {
    id: 'supplier-cash-out',
    title: 'التدفقات النقدية للموردين',
    description: 'المدفوعات النقدية والبنكية الخارجة للموردين ومطابقتها مع دفتر الحسابات المالية',
    group: 'suppliers',
    icon: 'account-balance-wallet',
    webRoute: '/reports/suppliers/cash-out',
    savedReportType: 'supplier-cash-out',
    permission: 'view_reports',
    apiMethod: 'supplierCashOut',
    filters: ['dateRange', 'branch', 'supplier', 'perPage'],
    paginated: true,
    extractBanner: (p) => {
      const s = reportSummary(p);
      const missing = Number(s.missing_ledger_rows ?? 0);
      const baseNote = typeof s.note_ar === 'string' && s.note_ar.trim() ? s.note_ar.trim() : '';
      const missingNote = missing > 0 ? `تنبيه مطابقة: توجد ${missing} دفعة نقدية بدون قيد مقابل في دفتر الحسابات المالية.` : '';
      const joined = [missingNote, baseNote].filter(Boolean).join(' · ');
      return joined || null;
    },
    metrics: [
      { key: 'net_cash_out', label: 'صافي النقد الخارج للموردين', format: 'money', tone: 'danger' },
      { key: 'gross_cash_out', label: 'إجمالي النقد المدفوع', format: 'money', tone: 'primary' },
      { key: 'cash_reversals', label: 'عكوس واستردادات نقدية', format: 'money', tone: 'success' },
      { key: 'cash_rows', label: 'عدد الدفعات النقدية', format: 'number', tone: 'info' },
      { key: 'missing_ledger_rows', label: 'قيود دفتر مفقودة', format: 'number', tone: 'warning' },
    ],
    sections: [
      {
        id: 'rows',
        title: 'الدفعات النقدية والبنكية',
        extractRows: (p) => reportRows(p, ['rows', 'payments', 'data']),
        drillDown: (row) =>
          row.supplier_id
            ? { screen: 'SupplierStatement', params: { id: Number(row.supplier_id), name: String(row.supplier_name ?? '') } }
            : null,
        fields: [
          { key: 'supplier_name', label: 'المورد', format: 'text', primary: true },
          { key: 'label_ar', label: 'العملية', format: 'text' },
          { key: 'purchase_invoice', label: 'فاتورة الشراء', format: 'text' },
          { key: 'amount', label: 'المبلغ المدفوع', format: 'money' },
          { key: 'ledger_amount', label: 'مبلغ الدفتر المالي', format: 'money' },
          { key: 'reconciled', label: 'مطابق بالدفتر', format: 'text' },
          { key: 'date', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'suppliers-requisitions',
    title: 'طلبات الشراء',
    description: 'طلبات الشراء الداخلية وحالات اعتمادها',
    group: 'suppliers',
    icon: 'assignment',
    webRoute: '/reports/suppliers/requisitions',
    savedReportType: 'purchase-requisitions',
    permission: 'view_reports',
    apiMethod: 'purchaseRequisitions',
    filters: ['dateRange', 'branch', 'status', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'purchase-requisitions',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_requisitions', label: 'إجمالي الطلبات', format: 'number', tone: 'info' },
      { key: 'approved', label: 'معتمد', format: 'number', tone: 'success' },
      { key: 'submitted', label: 'مقدم', format: 'number', tone: 'warning' },
      { key: 'fulfilled', label: 'منجز', format: 'number', tone: 'primary' },
      { key: 'rejected', label: 'مرفوض', format: 'number', tone: 'danger' },
    ],
    sections: [
      {
        id: 'requisitions',
        title: 'الطلبات',
        extractRows: (p) => reportRows(p, ['requisitions']),
        fields: [
          { key: 'reference_no', label: 'المرجع', format: 'text', primary: true },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'created_by_name', label: 'أنشأها', format: 'text' },
          { key: 'notes', label: 'ملاحظات', format: 'text' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'dining-reservations',
    title: 'حجوزات الطاولات',
    description: 'حجوزات الطاولات وحالاتها',
    group: 'operations',
    icon: 'event-seat',
    webRoute: '/reports/dining/reservations',
    savedReportType: 'table-reservations',
    permission: 'view_reports',
    apiMethod: 'tableReservations',
    filters: ['dateRange', 'branch', 'status', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'table-reservations',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_reservations', label: 'إجمالي الحجوزات', format: 'number', tone: 'info' },
      { key: 'confirmed', label: 'مؤكدة', format: 'number', tone: 'success' },
      { key: 'pending', label: 'قيد الانتظار', format: 'number', tone: 'warning' },
      { key: 'completed', label: 'منجزة', format: 'number', tone: 'primary' },
      { key: 'cancelled', label: 'ملغاة', format: 'number', tone: 'danger' },
    ],
    sections: [
      {
        id: 'reservations',
        title: 'الحجوزات',
        extractRows: (p) => reportRows(p, ['reservations']),
        fields: [
          { key: 'customer_name', label: 'العميل', format: 'text', primary: true },
          { key: 'table_name', label: 'الطاولة', format: 'text' },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'reserved_from', label: 'من', format: 'date' },
          { key: 'reserved_to', label: 'إلى', format: 'date' },
          { key: 'notes', label: 'ملاحظات', format: 'text' },
          { key: 'created_by_name', label: 'أنشأها', format: 'text' },
        ],
      },
    ],
  },
  {
    id: 'operations-driver-settlements',
    title: 'تسويات السائقين',
    description: 'تسويات السائقين والتسليمات وفروق التحصيل',
    group: 'operations',
    icon: 'local-shipping',
    webRoute: '/reports/operations/driver-settlements',
    savedReportType: 'driver-settlements',
    permission: 'view_reports',
    apiMethod: 'driverSettlements',
    filters: ['dateRange', 'branch', 'driver', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'driver-settlements',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_settlements', label: 'التسويات', format: 'number', tone: 'info' },
      { key: 'total_deliveries', label: 'التسليمات', format: 'number', tone: 'primary' },
      { key: 'total_collected', label: 'المحصّل', format: 'money', tone: 'success' },
      { key: 'total_earnings', label: 'أرباح السائقين', format: 'money', tone: 'warning' },
      { key: 'total_due', label: 'المستحق', format: 'money', tone: 'danger' },
      { key: 'total_received', label: 'المستلم', format: 'money', tone: 'primary' },
    ],
    sections: [
      {
        id: 'by-driver',
        title: 'حسب السائق',
        extractRows: (p) => reportRows(p, ['by_driver']),
        fields: [
          { key: 'driver_name', label: 'السائق', format: 'text', primary: true },
          { key: 'settlement_count', label: 'عدد التسويات', format: 'number' },
          { key: 'deliveries', label: 'التسليمات', format: 'number' },
          { key: 'earnings', label: 'الأرباح', format: 'money' },
        ],
      },
      {
        id: 'settlements',
        title: 'التسويات',
        extractRows: (p) => reportRows(p, ['settlements']),
        fields: [
          { key: 'driver_name', label: 'السائق', format: 'text', primary: true },
          { key: 'period_from', label: 'من', format: 'date' },
          { key: 'period_to', label: 'إلى', format: 'date' },
          { key: 'deliveries_count', label: 'التسليمات', format: 'number' },
          { key: 'total_collected', label: 'المحصّل', format: 'money' },
          { key: 'total_driver_earnings', label: 'الأرباح', format: 'money' },
          { key: 'total_due_from_driver', label: 'المستحق من السائق', format: 'money' },
          { key: 'amount_received', label: 'المستلم', format: 'money' },
          { key: 'difference', label: 'الفرق', format: 'money' },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'settled_at', label: 'تاريخ التسوية', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'operations-cash-drawer',
    title: 'تقرير الدرج',
    description: 'حركات الدرج النقدية عبر الأدراج المتعددة والمشتركة',
    group: 'operations',
    icon: 'point-of-sale',
    webRoute: '/reports/operations/cash-drawer',
    savedReportType: 'cash-drawer',
    permission: 'view_reports',
    apiMethod: 'cashDrawer',
    filters: ['dateRange', 'branch', 'comparison', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'cash-drawer',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_drawer_txns', label: 'معاملات الدرج', format: 'number', tone: 'info' },
      { key: 'total_in', label: 'إيداع', format: 'money', tone: 'success' },
      { key: 'total_out', label: 'سحب', format: 'money', tone: 'danger' },
      { key: 'total_cash_movements', label: 'حركات نقدية يدوية', format: 'number', tone: 'primary' },
      { key: 'total_added', label: 'مضاف نقدي', format: 'money', tone: 'success' },
      { key: 'total_removed', label: 'مسحوب نقدي', format: 'money', tone: 'danger' },
    ],
    sections: [
      {
        id: 'transactions',
        title: 'الحركات',
        extractRows: (p) =>
          reportRows(p, ['transactions']).map((row) => ({
            ...row,
            register_display:
              row.register_name ??
              row.register_code ??
              (row.is_legacy_shared_drawer ? 'درج مشترك' : '—'),
          })),
        fields: [
          { key: 'user_name', label: 'المستخدم', format: 'text', primary: true },
          { key: 'cashier_name', label: 'الكاشير', format: 'text' },
          { key: 'register_display', label: 'جهاز الكاشير', format: 'text' },
          { key: 'drawer_name', label: 'حساب الدرج', format: 'text' },
          { key: 'shift_no', label: 'الوردية', format: 'text' },
          { key: 'type', label: 'النوع', format: 'badge' },
          { key: 'direction', label: 'الاتجاه', format: 'badge' },
          { key: 'amount', label: 'المبلغ', format: 'money' },
          { key: 'source', label: 'المصدر', format: 'text' },
          { key: 'notes', label: 'ملاحظات', format: 'text' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'operations-kitchen-performance',
    title: 'أداء المطبخ',
    description: 'متوسط أوقات التحضير بالدقائق وأداء محطات المطبخ',
    group: 'operations',
    icon: 'restaurant',
    webRoute: '/reports/operations/kitchen-performance',
    savedReportType: 'kitchen-performance',
    defaultDatePreset: 'last7Days',
    permission: 'view_reports',
    apiMethod: 'kitchenPerformance',
    filters: ['dateRange', 'branch', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'kitchen-performance',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_orders', label: 'الطلبات', format: 'number', tone: 'info' },
      { key: 'total_items', label: 'الأصناف المحضّرة', format: 'number', tone: 'primary' },
      { key: 'avg_time_minutes', label: 'متوسط التحضير (دقيقة)', format: 'number', tone: 'warning' },
      { key: 'max_time_minutes', label: 'أطول تحضير (دقيقة)', format: 'number', tone: 'danger' },
    ],
    sections: [
      {
        id: 'by-station',
        title: 'حسب المحطة',
        extractRows: (p) =>
          reportRows(p, ['by_station']).map((row) => ({
            ...row,
            avg_minutes: Math.round((Number(row.avg_time_seconds ?? 0) / 60) * 10) / 10,
          })),
        fields: [
          { key: 'station_name', label: 'المحطة', format: 'text', primary: true },
          { key: 'items_count', label: 'الأصناف', format: 'number' },
          { key: 'avg_minutes', label: 'متوسط الوقت (دقيقة)', format: 'number' },
        ],
      },
      {
        id: 'top-items',
        title: 'الأصناف الأكثر طلباً',
        extractRows: (p) =>
          reportRows(p, ['top_items']).map((row) => ({
            ...row,
            avg_prep_minutes: Math.round((Number(row.avg_prep_time_seconds ?? 0) / 60) * 10) / 10,
          })),
        fields: [
          { key: 'product_name', label: 'المنتج', format: 'text', primary: true },
          { key: 'times_ordered', label: 'عدد الطلبات', format: 'number' },
          { key: 'avg_prep_minutes', label: 'متوسط التحضير (دقيقة)', format: 'number' },
        ],
      },
    ],
  },
  {
    id: 'operations-offline-sync',
    title: 'مزامنة دون اتصال',
    description: 'طلبات المزامنة وحالاتها ومحاولات الإعادة',
    group: 'operations',
    icon: 'sync',
    webRoute: '/reports/operations/offline-sync',
    savedReportType: 'offline-sync',
    permission: 'view_reports',
    apiMethod: 'offlineSync',
    filters: ['dateRange', 'branch', 'status', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportType: 'offline-sync',
    exportFormats: ['xlsx', 'pdf'],
    metrics: [
      { key: 'total_orders', label: 'إجمالي الطلبات', format: 'number', tone: 'info' },
      { key: 'success', label: 'ناجح', format: 'number', tone: 'success' },
      { key: 'pending', label: 'قيد الانتظار', format: 'number', tone: 'warning' },
      { key: 'failed', label: 'فشل', format: 'number', tone: 'danger' },
      { key: 'total_retries', label: 'إعادة المحاولات', format: 'number', tone: 'primary' },
      { key: 'orders_with_retries', label: 'طلبات أعيدت محاولتها', format: 'number', tone: 'warning' },
    ],
    sections: [
      {
        id: 'orders',
        title: 'الطلبات',
        extractRows: (p) => reportRows(p, ['orders']),
        drillDown: (row) => (row.sale_id ? { screen: 'SaleDetail', params: { id: Number(row.sale_id) } } : null),
        fields: [
          { key: 'client_uuid', label: 'UUID', format: 'text', primary: true },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'sale_invoice', label: 'الفاتورة', format: 'text' },
          { key: 'retry_count', label: 'إعادة المحاولة', format: 'number' },
          { key: 'error_message', label: 'الخطأ', format: 'text' },
          { key: 'user_name', label: 'المستخدم', format: 'text' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'operations-device-sync-manifest',
    title: 'حالة مزامنة أجهزة نقطة البيع',
    description: 'متابعة الأجهزة المتأخرة والطلبات غير المتزامنة خلال آخر سبعة أيام',
    group: 'operations',
    icon: 'devices',
    webRoute: '/reports/operations/device-sync-manifest',
    savedReportType: 'device-sync-manifest',
    permission: 'view_reports',
    apiMethod: 'posDeviceSyncManifest',
    filters: ['branch', 'search'],
    clientFilter: true,
    metrics: [
      { key: 'device_count', label: 'الأجهزة', format: 'number', tone: 'info' },
      { key: 'devices_with_pending', label: 'أجهزة بها طلبات', format: 'number', tone: 'warning' },
      { key: 'stale_device_count', label: 'أجهزة متأخرة', format: 'number', tone: 'danger' },
      { key: 'total_pending_uuids', label: 'طلبات معلقة', format: 'number', tone: 'primary' },
      { key: 'total_failed_uuids', label: 'طلبات فاشلة', format: 'number', tone: 'danger' },
    ],
    sections: [
      {
        id: 'devices',
        title: 'الأجهزة',
        extractRows: (p) =>
          reportRows(p, ['devices']).map((row) => {
            const pending = Number(row.pending_count ?? 0);
            const failed = Number(row.failed_count ?? 0);
            const stale = row.is_stale === true || row.is_stale === 'true' || row.is_stale === 1;
            return {
              ...row,
              sync_state: stale && pending + failed > 0 ? 'متأخر' : pending + failed > 0 ? 'غير متزامن' : 'سليم',
            };
          }),
        fields: [
          { key: 'device_name', label: 'الجهاز', format: 'text', primary: true },
          { key: 'device_id', label: 'معرّف الجهاز', format: 'text' },
          { key: 'user_name', label: 'المستخدم', format: 'text' },
          { key: 'pending_count', label: 'معلق', format: 'number' },
          { key: 'failed_count', label: 'فاشل', format: 'number' },
          { key: 'stale_minutes', label: 'دقائق التأخير', format: 'number' },
          { key: 'sync_state', label: 'الحالة', format: 'badge' },
          { key: 'updated_at', label: 'آخر تحديث', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'operations-drawer-reconciliation',
    title: 'تسوية الدرج',
    description: 'مراجعة مبيعات النقد غير المقيدة بالدرج وطلبات المزامنة الفاشلة',
    group: 'operations',
    icon: 'balance',
    webRoute: '/reports/operations/drawer-reconciliation',
    savedReportType: 'drawer-reconciliation',
    defaultDatePreset: 'last7Days',
    permission: 'view_reports',
    apiMethod: 'drawerReconciliation',
    filters: ['dateRange', 'branch', 'shiftId', 'perPage'],
    paginated: true,
    metrics: [
      { key: 'missing_drawer_rows', label: 'قيود درج مفقودة', format: 'number', tone: 'danger' },
      { key: 'missing_drawer_paid_total', label: 'قيمة القيود المفقودة', format: 'money', tone: 'danger' },
      { key: 'failed_sync_count', label: 'مزامنات فاشلة', format: 'number', tone: 'warning' },
      { key: 'failed_sync_paid_total', label: 'قيمة المزامنات الفاشلة', format: 'money', tone: 'warning' },
    ],
    sections: [
      {
        id: 'missing-drawer-sales',
        title: 'مبيعات نقدية بلا قيد درج',
        extractRows: (p) => reportRows(p, ['missing_drawer_sales']),
        drillDown: (row) => {
          const saleId = row.sale_id ?? row.id;
          return saleId ? { screen: 'SaleDetail', params: { id: Number(saleId) } } : null;
        },
        fields: [
          { key: 'invoice_number', label: 'الفاتورة', format: 'text', primary: true },
          { key: 'branch_name', label: 'الفرع', format: 'text' },
          { key: 'user_name', label: 'الكاشير', format: 'text' },
          { key: 'payment_type', label: 'طريقة الدفع', format: 'badge' },
          { key: 'total', label: 'الإجمالي', format: 'money' },
          { key: 'paid', label: 'المدفوع', format: 'money' },
          { key: 'shift_id', label: 'الوردية', format: 'text' },
          { key: 'sale_date', label: 'التاريخ', format: 'date' },
        ],
      },
      {
        id: 'failed-sync-orders',
        title: 'طلبات مزامنة فاشلة',
        extractRows: (p) => reportRows(p, ['failed_sync_orders']),
        fields: [
          { key: 'client_uuid', label: 'UUID', format: 'text', primary: true },
          { key: 'branch_name', label: 'الفرع', format: 'text' },
          { key: 'user_name', label: 'المستخدم', format: 'text' },
          { key: 'total', label: 'الإجمالي', format: 'money' },
          { key: 'paid', label: 'المدفوع', format: 'money' },
          { key: 'retry_count', label: 'إعادة المحاولة', format: 'number' },
          { key: 'last_retry_at', label: 'آخر محاولة', format: 'date' },
          { key: 'error_message', label: 'الخطأ', format: 'text' },
          { key: 'created_at', label: 'التاريخ', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'operations-multi-register-rollout',
    title: 'جاهزية وتطبيق تعدد الأجهزة',
    description: 'حالة التحول لتعدد أجهزة الكاشير ومخاطر الدرج والإسناد على مستوى الفرع',
    group: 'operations',
    icon: 'point-of-sale',
    webRoute: '/reports/operations/multi-register-rollout',
    savedReportType: 'multi-register-rollout',
    permission: ['configure_pos_registers', 'access_admin_routes'],
    feature: 'multi_register',
    requiredFilter: 'branch',
    apiMethod: 'multiRegisterRollout',
    filters: ['branch'],
    metrics: [
      { key: 'health', label: 'الصحة التشغيلية', format: 'text', tone: 'info' },
      { key: 'risk', label: 'مستوى المخاطر', format: 'text', tone: 'warning' },
      { key: 'mode', label: 'الوضع الحالي', format: 'text', tone: 'primary' },
      { key: 'registers', label: 'الأجهزة النشطة', format: 'number', tone: 'success' },
      { key: 'open_sessions', label: 'الجلسات المفتوحة', format: 'number', tone: 'info' },
      { key: 'pending_server_offline', label: 'طلبات غير متزامنة', format: 'number', tone: 'warning' },
    ],
    sections: [
      {
        id: 'branches',
        title: 'حالة الفرع والأجهزة',
        extractRows: (p) => {
          const data = extractData<Record<string, unknown>>(p as never) ?? (p as Record<string, unknown>) ?? {};
          const rawRows = Array.isArray(data.branches)
            ? (data.branches as Record<string, unknown>[])
            : data.branch_id
              ? [data]
              : reportRows(p, ['branches']);
          return rawRows.map((row) => {
            const rec = row.reconciliation as Record<string, unknown> | null | undefined;
            const attr = row.attribution as Record<string, unknown> | null | undefined;
            const vaultFa = row.vault_fa as Record<string, unknown> | null | undefined;
            const blockers = Array.isArray(row.operator_blockers)
              ? row.operator_blockers
                  .map((b) => {
                    const key = String(b);
                    if (key.startsWith('register_drawer_')) {
                      return `مشكلة ربط درج نقطة البيع (${key.replace('register_drawer_', '')})`;
                    }
                    return BLOCKER_LABELS_AR[key] ?? translateReportCode(key, key);
                  })
                  .join('، ') || 'لا يوجد'
              : row.operator_blockers
                ? translateReportCode(row.operator_blockers, String(row.operator_blockers))
                : 'لا يوجد';
            const reconciliationText = !rec
              ? 'غير مطبق'
              : rec.ok
                ? 'مطابق'
                : `${Number(rec.finding_count ?? rec.unresolved_count ?? 0)} ملاحظة`;
            const attributionText = !attr
              ? '—'
              : attr.active_ok || attr.ok
                ? Number(attr.acknowledged_issue_count ?? 0) > 0
                  ? `سليم (${Number(attr.acknowledged_issue_count)} تاريخي)`
                  : 'سليم'
                : `${Number(attr.active_issue_count ?? attr.unattributed_sales ?? 0)} غير مسند`;
            return {
              ...row,
              branch_name: row.branch_name ?? '—',
              reconciliation_summary: reconciliationText,
              attribution_summary: attributionText,
              vault_fa_status: vaultFa
                ? translateReportCode(vaultFa.code ?? vaultFa.state ?? (vaultFa.ok ? 'جاهز' : 'مراجعة'), '—')
                : '—',
              blockers_summary: blockers,
              device_local_label:
                BLOCKER_LABELS_AR[String(row.device_local_status ?? '')] ??
                translateReportCode(row.device_local_status, '—'),
            };
          });
        },
        drillDown: (row) =>
          row.branch_id ? { screen: 'MultiRegisterCutover', params: { branchId: String(row.branch_id) } } : null,
        fields: [
          { key: 'branch_name', label: 'الفرع', format: 'text', primary: true },
          { key: 'health', label: 'الصحة', format: 'badge' },
          { key: 'risk', label: 'المخاطر', format: 'badge' },
          { key: 'mode', label: 'الوضع', format: 'badge' },
          { key: 'registers', label: 'الأجهزة', format: 'number' },
          { key: 'open_sessions', label: 'الجلسات المفتوحة', format: 'number' },
          { key: 'open_reconciliation_reviews', label: 'مراجعات تسوية مفتوحة', format: 'number' },
          { key: 'reconciliation_summary', label: 'التسوية', format: 'text' },
          { key: 'attribution_summary', label: 'إسناد المبيعات', format: 'text' },
          { key: 'vault_fa_status', label: 'ربط الخزينة المالي', format: 'text' },
          { key: 'blockers_summary', label: 'متطلبات التحول', format: 'text' },
        ],
      },
    ],
  },
  {
    id: 'expenses-detail',
    title: 'تفاصيل المصروفات',
    description: 'سجل المصروفات التفصيلي مع حالة السداد ومصادر الدفع والمتكرر',
    group: 'finance',
    icon: 'receipt-long',
    webRoute: '/reports/expenses/detail',
    savedReportType: 'expenses-detail',
    permission: FINANCE_REPORT_PERMISSIONS,
    allOfPermissions: ['view_reports'],
    feature: 'advanced_reports',
    apiMethod: 'expensesReport',
    filters: ['dateRange', 'branch', 'expenseCategory', 'perPage'],
    paginated: true,
    exportSupported: true,
    exportEndpoint: '/reports/expenses',
    exportFormats: ['xlsx', 'csv', 'pdf'],
    metrics: [
      { key: 'registered_total', label: 'إجمالي المصروفات المسجلة', format: 'money', tone: 'danger' },
      { key: 'paid_total', label: 'المدفوع فعلياً', format: 'money', tone: 'primary' },
      { key: 'unpaid_total', label: 'المتبقي غير المسدد', format: 'money', tone: 'warning' },
      { key: 'total_expenses', label: 'عدد سندات المصروف', format: 'number', tone: 'info' },
      { key: 'payment_count', label: 'عدد دفعات السداد', format: 'number', tone: 'info' },
      { key: 'active_recurring', label: 'متكرر نشط', format: 'number', tone: 'warning' },
      { key: 'recurring_total', label: 'إجمالي المتكرر', format: 'money', tone: 'primary' },
    ],
    sections: [
      {
        id: 'by-category',
        title: 'حسب التصنيف',
        extractRows: (p) => reportRows(p, ['by_category']),
        fields: [
          { key: 'category_name', label: 'التصنيف', format: 'text', primary: true },
          { key: 'count', label: 'العدد', format: 'number' },
          { key: 'total', label: 'المبلغ', format: 'money' },
        ],
      },
      {
        id: 'expenses',
        title: 'المصروفات',
        extractRows: (p) => reportRows(p, ['expenses']),
        drillDown: (row) => (row.id ? { screen: 'ExpenseDetail', params: { id: Number(row.id) } } : null),
        fields: [
          { key: 'description', label: 'الوصف', format: 'text', primary: true },
          { key: 'category_name', label: 'التصنيف', format: 'text' },
          { key: 'branch_name', label: 'الفرع', format: 'text' },
          { key: 'amount', label: 'المبلغ المسجل', format: 'money' },
          { key: 'paid_amount', label: 'المدفوع', format: 'money' },
          { key: 'outstanding_amount', label: 'المتبقي', format: 'money' },
          { key: 'payment_method_label', label: 'طريقة الدفع', format: 'text' },
          { key: 'payment_sources', label: 'حساب الدفع', format: 'text' },
          { key: 'status', label: 'الحالة', format: 'badge' },
          { key: 'reference_number', label: 'المرجع', format: 'text' },
          { key: 'user_name', label: 'بواسطة', format: 'text' },
          { key: 'payment_date', label: 'تاريخ السداد', format: 'date' },
          { key: 'expense_date', label: 'تاريخ الاستحقاق', format: 'date' },
        ],
      },
    ],
  },
  {
    id: 'financial-accounts',
    title: 'تقارير الحسابات المالية والتدفقات',
    description: '20 تقريراً مالياً موحداً: الأرصدة، التحصيلات، المرتجعات، التحويلات، التسويات، والتدفق النقدي',
    group: 'finance',
    icon: 'account-balance',
    webRoute: '/reports/financial-accounts',
    savedReportType: 'financial-accounts',
    permission: FINANCE_REPORT_PERMISSIONS,
    allOfPermissions: ['view_reports'],
    feature: 'advanced_reports',
    useFinancialTabApi: true,
    apiMethod: 'financialReportByTab',
    filters: ['financialReportTab', 'dateRange', 'branch', 'paymentMethod'],
    metrics: [
      { key: 'total_balance', label: 'إجمالي الأرصدة', format: 'money', tone: 'primary' },
      { key: 'total_inflows', label: 'إجمالي الوارد', format: 'money', tone: 'success' },
      { key: 'total_outflows', label: 'إجمالي الصادر', format: 'money', tone: 'danger' },
      { key: 'net_cash_flow', label: 'صافي التدفق', format: 'money', tone: 'info' },
    ],
    sections: [
      {
        id: 'accounts',
        title: 'البيانات المالية',
        extractRows: (p) =>
          reportRows(p, [
            'groups',
            'accounts',
            'by_method',
            'by_account',
            'transfers',
            'movements',
            'liabilities',
            'rows',
            'items',
            'data',
          ]),
        fields: [
          { key: 'name', label: 'البند / الحساب', format: 'text', primary: true },
          { key: 'payment_method', label: 'طريقة الدفع', format: 'badge' },
          { key: 'balance', label: 'الرصيد / القيمة', format: 'money' },
          { key: 'total_in', label: 'الوارد', format: 'money' },
          { key: 'total_out', label: 'الصادر', format: 'money' },
          { key: 'period_net', label: 'صافي الحركة', format: 'money' },
        ],
      },
    ],
  },
];

export function getReportDefinition(id: ReportId): ReportDefinition | undefined {
  return REPORT_DEFINITIONS.find((r) => r.id === id);
}

export function listReportHubItems(): ReportHubItem[] {
  return REPORT_DEFINITIONS.map(
    ({ id, title, description, group, icon, webRoute, permission, allOfPermissions, feature }) => ({
      id,
      title,
      description,
      group,
      icon,
      webRoute,
      permission,
      allOfPermissions,
      feature,
    }),
  );
}

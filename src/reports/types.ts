import type MaterialIcons from '@expo/vector-icons/MaterialIcons';

export type ReportGroupId =
  | 'sales'
  | 'inventory'
  | 'purchases'
  | 'customers'
  | 'suppliers'
  | 'finance'
  | 'marketing'
  | 'operations'
  | 'other';

export type ReportId =
  | 'reports-overview'
  | 'sales-dashboard'
  | 'sales-by-product'
  | 'sales-product-detail'
  | 'sales-by-category'
  | 'sales-category-detail'
  | 'sales-refunds'
  | 'sales-returns-by-product'
  | 'sales-returns-by-category'
  | 'purchase-returns-by-product'
  | 'purchase-returns-by-category'
  | 'sales-tax'
  | 'sales-layaway'
  | 'sales-hourly'
  | 'inventory-valuation'
  | 'inventory-movements'
  | 'inventory-expiry'
  | 'low-stock'
  | 'raw-materials'
  | 'customers-aging'
  | 'suppliers-aging'
  | 'marketing-coupons'
  | 'marketing-promotions'
  | 'gift-cards'
  | 'treasury'
  | 'expenses'
  | 'profit-loss-operational'
  | 'budget-vs-actual'
  | 'dining'
  | 'delivery'
  | 'shifts'
  | 'saved-reports'
  | 'partner-performance'
  | 'legacy-comprehensive'
  | 'inventory-stock-counts'
  | 'inventory-stock-adjustments'
  | 'inventory-stock-transfers'
  | 'inventory-warehouse-utilization'
  | 'products-variants'
  | 'customers-loyalty'
  | 'customers-wallet'
  | 'suppliers-payments'
  | 'suppliers-requisitions'
  | 'dining-reservations'
  | 'operations-driver-settlements'
  | 'operations-cash-drawer'
  | 'operations-kitchen-performance'
  | 'operations-offline-sync'
  | 'operations-device-sync-manifest'
  | 'operations-drawer-reconciliation'
  | 'operations-multi-register-rollout'
  | 'expenses-detail'
  | 'supplier-cash-out'
  | 'financial-accounts';

export type ReportFilterKey =
  | 'dateRange'
  | 'branch'
  | 'warehouse'
  | 'category'
  | 'expenseCategory'
  | 'product'
  | 'search'
  | 'couponCode'
  | 'status'
  | 'customer'
  | 'supplier'
  | 'cashier'
  | 'driver'
  | 'paymentMethod'
  | 'expiryOptions'
  | 'type'
  | 'movementType'
  | 'perPage'
  | 'yearMonth'
  | 'overdueOnly'
  | 'financialReportTab'
  | 'groupBy'
  | 'includeUnsold'
  | 'includeEmptyCategories'
  | 'rollup'
  | 'shiftId'
  | 'comparison';

export type ReportDatePreset = 'allTime' | 'last30Days' | 'last7Days' | 'thisMonth' | 'yearMonth';

export type ReportFilters = {
  from_date: string;
  to_date: string;
  branch_id: string;
  warehouse_id: string;
  category_id: string;
  expense_category_id?: string;
  product_id: string;
  customer_id: string;
  supplier_id: string;
  cashier_id: string;
  driver_id?: string;
  search: string;
  coupon_code: string;
  status: string;
  payment_method: string;
  type: string;
  page: number;
  per_page: number;
  days_threshold: number;
  expired_only: boolean;
  near_expiry_only: boolean;
  year?: number;
  month?: number;
  overdue_only?: boolean;
  financial_tab?: string;
  group_by?: 'product' | 'category' | 'customer' | '';
  include_unsold?: boolean;
  include_empty_categories?: boolean;
  rollup?: boolean;
  shift_id?: string;
  include_comparison?: boolean;
  comparison_mode?: 'previous_period' | 'previous_year' | 'custom';
  compare_from_date?: string;
  compare_to_date?: string;
};

export type ReportMetric = {
  key: string;
  label: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
  format?: 'money' | 'number' | 'percent' | 'ratio_percent' | 'text';
};

export type ReportRowField = {
  key: string;
  label: string;
  format?: 'money' | 'number' | 'percent' | 'ratio_percent' | 'date' | 'text' | 'badge';
  primary?: boolean;
};

export type ReportRowSection = {
  id: string;
  title: string;
  extractRows: (payload: unknown) => Record<string, unknown>[];
  fields: ReportRowField[];
  titleKey?: string;
  metaKey?: string;
  drillDown?: (row: Record<string, unknown>) => { screen: string; params?: Record<string, unknown> } | null;
};

export type ReportDefinition = {
  id: ReportId;
  title: string;
  description: string;
  group: ReportGroupId;
  icon: keyof typeof MaterialIcons.glyphMap;
  webRoute: string;
  permission: string | string[];
  /** Additional permissions that must ALL be satisfied alongside `permission` (e.g. `['view_reports']` on finance reports). */
  allOfPermissions?: string[];
  feature?: string;
  apiMethod: string;
  useInventoryExpiry?: boolean;
  usePartnerApi?: boolean;
  useFinancialTabApi?: boolean;
  useAggregates?: boolean;
  filters: ReportFilterKey[];
  searchPlaceholder?: string;
  metrics: ReportMetric[];
  sections: ReportRowSection[];
  paginated?: boolean;
  /** Optional bar chart for a report section (matches web ApexCharts summaries). */
  chart?: { sectionId: string; labelKey: string; valueKey: string; valueFormat?: 'money' | 'number' };
  exportSupported?: boolean;
  /** Modular GET export endpoint accepting `?format=xlsx|csv|pdf` */
  exportEndpoint?: string;
  exportFormats?: ('xlsx' | 'csv' | 'pdf')[];
  /** Legacy POST /reports/export `type` when exportSupported without exportEndpoint */
  exportType?: string;
  /** Canonical saved-report `type` sent to POST /reports/saved */
  savedReportType?: string;
  /** Default initial date range matching Web page state */
  defaultDatePreset?: ReportDatePreset;
  /** Some canonical report endpoints require an explicit selected entity. */
  requiredFilter?: 'product' | 'category' | 'branch';
  /** Extract optional warning/accounting-note banner from response payload */
  extractBanner?: (payload: unknown) => string | null;
  /** Client-side row search filter when Backend endpoint ignores `search` / `status` */
  clientFilter?: boolean;
  /** Optional replacement notice shown while a client-side search narrows detail rows. */
  clientSearchNotice?: string;
  lockedReason?: string;
};

export type ReportHubItem = Pick<
  ReportDefinition,
  'id' | 'title' | 'description' | 'group' | 'icon' | 'webRoute' | 'permission' | 'allOfPermissions' | 'feature'
>;

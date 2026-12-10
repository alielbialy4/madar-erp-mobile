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
  | 'product'
  | 'search'
  | 'couponCode'
  | 'status'
  | 'customer'
  | 'supplier'
  | 'cashier'
  | 'paymentMethod'
  | 'expiryOptions'
  | 'type'
  | 'movementType'
  | 'perPage'
  | 'yearMonth'
  | 'overdueOnly'
  | 'financialReportTab';

export type ReportFilters = {
  from_date: string;
  to_date: string;
  branch_id: string;
  warehouse_id: string;
  category_id: string;
  product_id: string;
  customer_id: string;
  supplier_id: string;
  cashier_id: string;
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
};

export type ReportMetric = {
  key: string;
  label: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
  format?: 'money' | 'number' | 'percent' | 'text';
};

export type ReportRowField = {
  key: string;
  label: string;
  format?: 'money' | 'number' | 'date' | 'text' | 'badge';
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
  feature?: string;
  apiMethod: string;
  useInventoryExpiry?: boolean;
  usePartnerApi?: boolean;
  useFinancialTabApi?: boolean;
  useAggregates?: boolean;
  filters: ReportFilterKey[];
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
  /** Some canonical report endpoints require an explicit selected entity. */
  requiredFilter?: 'product' | 'category';
  lockedReason?: string;
};

export type ReportHubItem = Pick<
  ReportDefinition,
  'id' | 'title' | 'description' | 'group' | 'icon' | 'webRoute' | 'permission' | 'feature'
>;

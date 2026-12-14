import { get } from './client';

export type DashboardHomeParams = {
  from_date?: string;
  to_date?: string;
  branch_id?: string;
  include_comparison?: boolean;
};

export type DashboardHomeData = {
  definitions_url?: string | null;
  meta?: {
    from_date?: string;
    to_date?: string;
    all_time?: boolean;
    branch_id?: string | null;
    branch_scope?: string;
  };
  sales?: {
    kpis?: {
      orders_count?: number | null;
      gross_revenue?: number | string | null;
      total_refunds?: number | string | null;
      net_revenue?: number | string | null;
      total_paid?: number | string | null;
      unpaid_balance?: number | string | null;
      avg_order_value?: number | string | null;
      total_tax?: number | string | null;
      total_discount?: number | string | null;
      total_service_charge?: number | string | null;
      cogs?: number | string | null;
      gross_profit?: number | string | null;
      gross_margin_pct?: number | string | null;
      cogs_status?: 'available' | 'unavailable' | null;
      sale_cohort_net_sales?: number | string | null;
      total_quantity_sold?: number | string | null;
      active_selling_days?: number | null;
      avg_daily_revenue?: number | string | null;
    };
    comparison?: { previous?: Record<string, number | string | null> | null } | null;
    daily?: Array<{ date: string; net_revenue?: number | string | null; orders?: number | null }>;
    hourly?: Array<{ hour: number; label?: string | null; revenue?: number | string | null; refunds?: number | string | null; net_revenue?: number | string | null; orders?: number | null }>;
    payment_breakdown?: Array<{ payment_type: string; amount?: number | string | null; count?: number | null; pct?: number | null }>;
    top_products?: Array<{ product_id?: string; product_name?: string; revenue?: number | string | null; quantity?: number | string | null }>;
    top_categories?: Array<{ category_id?: string | null; category_name?: string; revenue?: number | string | null; quantity?: number | string | null }>;
  };
  operational?: {
    branch_count?: number | null;
    branch_performance?: Array<{ branch_id?: string; branch_name?: string; orders_count?: number; gross_revenue?: number | string; net_revenue?: number | string; total_refunds?: number | string; avg_order_value?: number | string; gross_profit?: number | string; contribution_pct?: number }>;
    open_shifts?: Array<{ id: string; branch_name?: string; cashier_name?: string; opened_at?: string; shift_no?: number }>;
    low_stock_products?: Array<{ id: string; name: string; stock_quantity?: number | string; min_stock_alert?: number | string; out_of_stock?: boolean }>;
    recent_sales?: Array<{
      id: string;
      invoice_number?: string | null;
      branch_name?: string;
      customer_name?: string;
      total?: number | string;
      payment_type?: string | null;
      sale_date?: string;
    }>;
    alerts?: { open_shifts?: number; low_stock_products?: number; out_of_stock_products?: number; reconciliation_issues?: number | null };
  };
  financial?: {
    available?: boolean;
    expenses_paid?: number | string | null;
    payment_methods?: Array<{ payment_method: string; collected?: number | string | null; refunds?: number | string | null; net_collections?: number | string | null }>;
    balances?: Array<{ account_id: string | number; account?: string; payment_method?: string; provider_name?: string | null; masked_identifier?: string | null; current_balance?: number | string | null; period_net?: number | string | null }>;
    reconciliation_alert_count?: number | null;
  };
};

export const dashboardAPI = {
  getStatistics: () => get('/dashboard/statistics'),
  getBranchComparison: () => get('/dashboard/branch-comparison'),
  getTreasurySummary: () => get('/dashboard/treasury-summary'),
  getGlobalAnalytics: () => get('/dashboard/global-analytics'),
  getBranchOperational: (params?: { branch_id?: string }) => get('/dashboard/branch-operational', params),
  getHome: (params?: DashboardHomeParams) => get<DashboardHomeData>('/dashboard/home', params),
};

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { inventoryAPI } from '@/api/inventory';
import { partnerReportsAPI } from '@/api/partnerReports';
import { callReportApi, reportsAPI, type ReportsApiKey } from '@/api/reports';
import type { ReportDefinition, ReportFilters } from '@/reports/types';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { dateToLocalDateString } from '@/utils/dateLocal';
import {
  metricValue,
  normalizeMetrics,
  reportPagination,
  reportSummary,
  translateReportCode,
} from '@/utils/reportNormalizers';

export function buildReportQueryParams(
  definition: ReportDefinition,
  filters: ReportFilters,
  page: number,
  forExport = false,
): Record<string, string | number | boolean | (string | number)[] | undefined> {
  const params: Record<string, string | number | boolean | (string | number)[] | undefined> = {};
  if (definition.filters.includes('dateRange')) {
    if (filters.from_date) params.from_date = filters.from_date;
    if (filters.to_date) params.to_date = filters.to_date;
  }
  if (definition.filters.includes('yearMonth')) {
    if (filters.year) params.year = filters.year;
    if (filters.month) params.month = filters.month;
  }
  if (definition.usePartnerApi) {
    if (filters.from_date) params.start_date = filters.from_date;
    if (filters.to_date) params.end_date = filters.to_date;
  }
  if (definition.filters.includes('branch') && filters.branch_id) params.branch_id = filters.branch_id;
  if (definition.filters.includes('warehouse') && filters.warehouse_id) params.warehouse_id = filters.warehouse_id;
  if (definition.filters.includes('category') && filters.category_id) {
    params.category_id = Number(filters.category_id) || filters.category_id;
    if (
      definition.id === 'sales-by-category' ||
      definition.id === 'sales-returns-by-category' ||
      definition.id === 'purchase-returns-by-category'
    ) {
      params.category_ids = [Number(filters.category_id)];
    }
  }
  if (definition.filters.includes('expenseCategory') && filters.expense_category_id) {
    params.category_id = Number(filters.expense_category_id) || filters.expense_category_id;
  }
  if (definition.filters.includes('product') && filters.product_id) params.product_id = Number(filters.product_id);
  if (definition.id === 'sales-product-detail' && filters.product_id) params.product_ids = [Number(filters.product_id)];
  if (definition.id === 'sales-category-detail' && filters.category_id) params.category_ids = [Number(filters.category_id)];
  if (definition.filters.includes('customer') && filters.customer_id) params.customer_id = filters.customer_id;
  if (definition.filters.includes('supplier') && filters.supplier_id) params.supplier_id = filters.supplier_id;
  if (definition.filters.includes('cashier') && filters.cashier_id) {
    params.user_id = filters.cashier_id;
    params.cashier_id = filters.cashier_id;
  }
  if (definition.filters.includes('driver') && filters.driver_id) {
    params.driver_id = filters.driver_id;
  }
  if (definition.filters.includes('search') && filters.search) params.search = filters.search;
  if (definition.filters.includes('couponCode') && filters.coupon_code) params.coupon_code = filters.coupon_code;
  if (definition.filters.includes('shiftId') && filters.shift_id) params.shift_id = filters.shift_id;
  if (definition.filters.includes('groupBy') && filters.group_by) params.group_by = filters.group_by;
  if (definition.filters.includes('includeUnsold') && filters.include_unsold !== undefined) {
    params.include_unsold = filters.include_unsold;
  }
  if (definition.filters.includes('includeEmptyCategories') && filters.include_empty_categories !== undefined) {
    params.include_empty_categories = filters.include_empty_categories;
  }
  if (definition.filters.includes('rollup') && filters.rollup) {
    params.rollup = true;
  }
  if (definition.filters.includes('comparison') && filters.include_comparison) {
    params.include_comparison = true;
    params.comparison_mode = filters.comparison_mode || 'previous_period';
    if (filters.comparison_mode === 'custom') {
      if (filters.compare_from_date) params.compare_from_date = filters.compare_from_date;
      if (filters.compare_to_date) params.compare_to_date = filters.compare_to_date;
    }
  }
  if (definition.filters.includes('status')) {
    if (filters.status) params.status = filters.status;
    else if (definition.id === 'sales-refunds') params.status = 'completed';
  }
  if (definition.filters.includes('overdueOnly') && filters.overdue_only) {
    params.overdue_only = true;
  }
  if (definition.filters.includes('paymentMethod') && filters.payment_method) {
    params.payment_method = filters.payment_method;
    if (definition.id === 'legacy-comprehensive') {
      params.payment_type = filters.payment_method;
    }
  }
  if (definition.filters.includes('type') && filters.type) params.type = filters.type;
  if (definition.filters.includes('expiryOptions')) {
    params.days_threshold = filters.days_threshold;
    if (filters.expired_only) params.expired_only = true;
    if (filters.near_expiry_only) params.near_expiry_only = true;
  }
  if (definition.filters.includes('movementType') && filters.type) {
    params.movement_type = filters.type;
  }
  if (!forExport) {
    if (definition.useAggregates && page === 1) {
      params.include_aggregates = true;
    }
    if (definition.paginated || definition.filters.includes('perPage')) {
      params.page = page;
      params.per_page = filters.per_page;
    }
  }
  return params;
}

function resolveMetrics(definition: ReportDefinition, payload: unknown): Record<string, unknown> {
  const summary = normalizeMetrics(reportSummary(payload));
  if (definition.id === 'sales-dashboard') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? {};
    const kpis = (data.kpis as Record<string, unknown> | undefined) ?? {};
    const salesSummary = (data.sales_summary as Record<string, unknown> | undefined)?.summary as Record<string, unknown> | undefined;
    const merged = { ...summary, ...kpis, ...(salesSummary ?? {}) };
    return normalizeMetrics({
      ...merged,
      orders_count: merged.orders_count ?? merged.total_orders ?? merged.sales_count ?? 0,
      total_revenue: merged.total_revenue ?? merged.gross_revenue ?? merged.net_sales ?? 0,
      net_revenue: merged.net_revenue ?? merged.net_sales ?? merged.total_revenue ?? 0,
      total_paid: merged.total_paid ?? merged.paid_total ?? 0,
    });
  }
  if (definition.id === 'sales-hourly') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? {};
    const rows = (data.hourly ?? data.hours) as Record<string, unknown>[] | undefined;
    const list = Array.isArray(rows) ? rows : [];
    const rowRev = (r?: Record<string, unknown>) =>
      Number(r?.net_revenue ?? r?.gross_revenue ?? r?.revenue ?? 0);
    let peak = list[0];
    for (const row of list) {
      if (rowRev(row) > rowRev(peak)) peak = row;
    }
    const total = list.reduce((acc, r) => acc + rowRev(r), 0);
    const totalOrders = list.reduce((acc, r) => acc + Number(r.orders ?? r.orders_count ?? 0), 0);
    const rawPeak = summary.peak_hour;
    const peakObj = rawPeak && typeof rawPeak === 'object' ? (rawPeak as Record<string, unknown>) : null;
    const resolvedPeakHour =
      (peakObj ? peakObj.hour ?? peakObj.label : rawPeak) ?? peak?.hour ?? '—';
    const resolvedPeakRevenue =
      (peakObj ? peakObj.net_revenue ?? peakObj.revenue : summary.peak_revenue) ?? rowRev(peak);
    return normalizeMetrics({
      ...summary,
      peak_hour: String(resolvedPeakHour),
      peak_revenue: resolvedPeakRevenue,
      total_revenue: summary.total_revenue ?? summary.net_revenue ?? summary.gross_revenue ?? total,
      total_orders: summary.total_orders ?? summary.orders_count ?? totalOrders,
    });
  }
  if (definition.id === 'sales-refunds') {
    return normalizeMetrics({
      ...summary,
      total_refunds: summary.total_refunds ?? summary.total_amount ?? 0,
      count: summary.total_count ?? summary.count ?? 0,
      average: summary.average_refund ?? summary.average ?? 0,
    });
  }
  if (definition.id === 'inventory-valuation') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? summary;
    const normalized = data.summary && typeof data.summary === 'object' ? (data.summary as Record<string, unknown>) : data;
    return normalizeMetrics({
      grand_total_value: normalized.grand_total_value ?? data.grand_total_value ?? summary.grand_total_value,
      total_quantity: normalized.total_quantity ?? summary.total_quantity,
      warehouse_count: normalized.warehouse_count ?? summary.warehouse_count,
      product_count: normalized.product_count ?? summary.product_count,
      avg_value_per_unit: normalized.avg_value_per_unit ?? summary.avg_value_per_unit,
      ...summary,
    });
  }
  if (definition.id === 'inventory-movements') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? summary;
    const s = (data.summary as Record<string, unknown>) ?? summary;
    return normalizeMetrics({
      transfers_count: s.transfers_count ?? data.transfers_count ?? 0,
      adjustments_count: s.adjustments_count ?? data.adjustments_count ?? 0,
      total_items_moved: s.total_items_moved ?? 0,
      net_transfers: s.net_transfers ?? 0,
      ...s,
    });
  }
  if (definition.id === 'inventory-expiry') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? summary;
    const s = (data.summary as Record<string, unknown>) ?? summary;
    return normalizeMetrics({
      total_qty: s.total_qty ?? 0,
      expired_qty: s.expired_qty ?? 0,
      near_expiry_qty: s.near_expiry_qty ?? 0,
      valid_qty: s.valid_qty ?? 0,
      batch_count: s.batch_count ?? 0,
      product_count: s.product_count ?? 0,
      unbatched_qty: s.unbatched_qty ?? 0,
      unbatched_product_count: s.unbatched_product_count ?? 0,
      ...s,
    });
  }
  if (definition.id === 'sales-layaway') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? {};
    const rawSummary = (data.summary as Record<string, unknown>) ?? summary;
    const portfolio =
      rawSummary.portfolio && typeof rawSummary.portfolio === 'object'
        ? (rawSummary.portfolio as Record<string, unknown>)
        : {};
    const period =
      rawSummary.period && typeof rawSummary.period === 'object'
        ? (rawSummary.period as Record<string, unknown>)
        : {};
    const s = { ...rawSummary, ...portfolio, ...period };
    return normalizeMetrics({
      ...s,
      totalPlans:
        s.totalPlans ??
        s.total_plans ??
        s.plans_count ??
        Number(portfolio.active_plans ?? 0) +
          Number(portfolio.completed_plans ?? 0) +
          Number(portfolio.cancelled_plans ?? 0),
      activePlans: portfolio.active_plans ?? s.activePlans ?? s.active_plans ?? 0,
      overduePlans: portfolio.overdue_plans ?? s.overduePlans ?? s.overdue_plans ?? 0,
      completedPlans: portfolio.completed_plans ?? s.completed_plans ?? 0,
      totalRemaining:
        portfolio.outstanding_remaining ??
        s.totalRemaining ??
        s.total_remaining ??
        s.remaining_balance ??
        0,
      totalAmount:
        portfolio.outstanding_contract_value ??
        s.totalAmount ??
        s.total_amount ??
        0,
      totalPaid:
        portfolio.total_collected_lifetime ??
        period.collections_total ??
        s.totalPaid ??
        s.total_paid ??
        0,
      overdueAmount: portfolio.overdue_amount ?? 0,
      periodCollections: period.collections_total ?? 0,
      newPlans: period.new_plans ?? 0,
    });
  }
  if (definition.id === 'shifts') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? {};
    const s = normalizeMetrics((data.summary as Record<string, unknown>) ?? summary);
    return {
      total_shifts: s.total_shifts ?? 0,
      total_sales_count: s.total_sales_count ?? s.sales_count ?? 0,
      total_sales_total: s.total_sales_total ?? s.total_sales ?? 0,
      avg_discrepancy: s.avg_discrepancy ?? s.average_discrepancy ?? 0,
      ...s,
    };
  }
  if (definition.id === 'supplier-cash-out') {
    return normalizeMetrics({
      ...summary,
      net_cash_out: summary.net_cash_out ?? 0,
      gross_cash_out: summary.gross_cash_out ?? 0,
      cash_reversals: summary.cash_reversals ?? 0,
      cash_rows: summary.cash_rows ?? 0,
      missing_ledger_rows: summary.missing_ledger_rows ?? 0,
      credit_allocated_amount: summary.credit_allocated_amount ?? 0,
      balance_settled_amount: summary.balance_settled_amount ?? 0,
    });
  }
  if (definition.id === 'suppliers-payments') {
    return normalizeMetrics({
      ...summary,
      total_payments: summary.total_payments ?? summary.payments_count ?? summary.count ?? 0,
      total_amount: summary.money_paid_amount ?? summary.total_amount ?? summary.activity_amount ?? 0,
      money_paid_amount: summary.money_paid_amount ?? summary.total_amount ?? 0,
      credit_allocated_amount: summary.credit_allocated_amount ?? 0,
      balance_settled_amount: summary.balance_settled_amount ?? summary.total_amount ?? 0,
      activity_amount: summary.activity_amount ?? summary.total_amount ?? 0,
      cash_total: summary.cash_total ?? 0,
      bank_total: summary.bank_total ?? 0,
    });
  }
  if (definition.id === 'marketing-coupons') {
    return normalizeMetrics({
      ...summary,
      total_usages: summary.total_usages ?? summary.usage_count ?? 0,
      active_usages: summary.active_usages ?? 0,
      reversed_usages: summary.reversed_usages ?? 0,
      unique_coupons: summary.unique_coupons ?? 0,
      total_coupon_discount:
        summary.total_coupon_discount ?? summary.coupon_discount ?? summary.total_discount ?? 0,
      gross_sales_before_coupon: summary.gross_sales_before_coupon ?? 0,
      net_sales_after_coupon: summary.net_sales_after_coupon ?? summary.net_sales ?? 0,
    });
  }
  if (definition.id === 'marketing-promotions') {
    return normalizeMetrics({
      ...summary,
      total_promotions: summary.total_promotions ?? summary.count ?? 0,
      active: summary.active ?? summary.active_promotions ?? 0,
      total_usages: summary.total_usages ?? summary.usages_count ?? 0,
      reversed_usages: summary.reversed_usages ?? 0,
      unique_customers: summary.unique_customers ?? 0,
      gross_sales_generated: summary.gross_sales_generated ?? 0,
      total_discount:
        summary.total_promotion_discount ?? summary.total_discount ?? summary.discount_total ?? 0,
    });
  }
  if (definition.id === 'gift-cards') {
    return normalizeMetrics({
      ...summary,
      total_cards: summary.total_cards ?? summary.total_issued ?? 0,
      active_cards: summary.active_cards ?? summary.total_active ?? 0,
      total_issued: summary.total_issued ?? 0,
      total_remaining: summary.total_remaining ?? summary.total_outstanding_balance ?? 0,
      total_used: summary.total_used ?? summary.total_redeemed_amount ?? 0,
    });
  }
  if (definition.id === 'budget-vs-actual') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? {};
    const ytd = (data.ytd as Record<string, unknown> | undefined) ?? {};
    const ytdSummary = (ytd.summary as Record<string, unknown> | undefined) ?? ytd;
    return normalizeMetrics({
      ...summary,
      ytd_budget_revenue: ytdSummary.budget_revenue ?? summary.ytd_budget_revenue,
      ytd_actual_revenue: ytdSummary.actual_revenue ?? summary.ytd_actual_revenue,
    });
  }
  if (definition.id === 'partner-performance') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? {};
    const raw = (data.summary as Record<string, unknown> | undefined) ?? {};
    const s = normalizeMetrics(Object.keys(raw).length ? raw : summary);
    return {
      ...s,
      total_sales: s.total_sales ?? 0,
      total_refunds: s.total_refunds ?? 0,
      net_sales: s.net_sales ?? 0,
      total_paid: s.total_paid ?? 0,
      total_tax: s.total_tax ?? 0,
      net_tax_excluded: s.net_tax_excluded ?? 0,
      total_discount: s.total_discount ?? 0,
      sales_count: s.sales_count ?? 0,
      total_expenses: s.total_expenses ?? 0,
      average_sale: s.average_sale ?? 0,
      cogs: 'cogs' in raw ? raw.cogs : (s.cogs ?? null),
      gross_profit: 'gross_profit' in raw ? raw.gross_profit : (s.gross_profit ?? null),
      net_profit: 'net_profit' in raw ? raw.net_profit : (s.net_profit ?? null),
      profit_margin: 'profit_margin' in raw ? raw.profit_margin : (s.profit_margin ?? null),
    };
  }
  if (definition.id === 'customers-aging') {
    return normalizeMetrics({
      total_debt: summary.total_debt ?? summary.total ?? 0,
      total_customers: summary.total_customers ?? summary.customer_count ?? 0,
      current: summary.current ?? summary.bucket_0_30 ?? 0,
      days_30: summary.days_30 ?? summary.bucket_31_60 ?? 0,
      days_60: summary.days_60 ?? summary.bucket_61_90 ?? 0,
      days_90_plus: summary.days_90_plus ?? summary.bucket_90_plus ?? 0,
      ...summary,
    });
  }
  if (definition.id === 'suppliers-aging') {
    return normalizeMetrics({
      total_balance: summary.total_balance ?? summary.total ?? 0,
      total_suppliers: summary.total_suppliers ?? summary.supplier_count ?? 0,
      current: summary.current ?? summary.bucket_0_30 ?? 0,
      days_30: summary.days_30 ?? summary.bucket_31_60 ?? 0,
      days_60: summary.days_60 ?? summary.bucket_61_90 ?? 0,
      days_90_plus: summary.days_90_plus ?? summary.bucket_90_plus ?? 0,
      ...summary,
    });
  }
  if (definition.id === 'operations-multi-register-rollout') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? {};
    const first = Array.isArray(data.branches)
      ? (data.branches[0] as Record<string, unknown> | undefined)
      : data.branch_id
        ? data
        : undefined;
    return normalizeMetrics({
      ...summary,
      health: translateReportCode(first?.health ?? summary.health, '—'),
      risk: translateReportCode(first?.risk ?? summary.risk, '—'),
      mode: translateReportCode(first?.mode ?? summary.mode, '—'),
      registers: first?.registers ?? summary.registers ?? 0,
      open_sessions: first?.open_sessions ?? summary.open_sessions ?? 0,
      pending_server_offline: first?.pending_server_offline ?? summary.pending_server_offline ?? 0,
    });
  }
  if (definition.id === 'low-stock') {
    const data = extractData<unknown>(payload as never);
    const list = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
    const outCount = list.filter((p) => Number(p.stock_quantity ?? 0) <= 0).length;
    const totalQty = list.reduce((acc, p) => acc + Number(p.stock_quantity ?? 0), 0);
    const totalShortfall = list.reduce(
      (acc, p) => acc + Math.max(0, Number(p.min_stock_alert ?? 0) - Number(p.stock_quantity ?? 0)),
      0,
    );
    const totalCostValue = list.reduce(
      (acc, p) => acc + Math.max(0, Number(p.stock_quantity ?? 0)) * Number(p.cost_price ?? 0),
      0,
    );
    return normalizeMetrics({
      low_product_count: list.length,
      out_of_stock_count: outCount,
      total_stock_quantity: totalQty,
      total_shortfall: totalShortfall,
      total_stock_value: totalCostValue,
    });
  }
  if (definition.id === 'delivery') {
    const data = extractData<Record<string, unknown>>(payload as never) ?? {};
    const cod = (data.cod_summary as Record<string, unknown> | undefined) ?? {};
    return normalizeMetrics({
      ...summary,
      driver_cod_deliveries: cod.driver_cod_deliveries ?? summary.driver_cod_deliveries ?? 0,
      total_amount_to_collect: cod.total_amount_to_collect ?? summary.total_amount_to_collect ?? 0,
      total_collected: cod.total_collected ?? summary.total_collected ?? 0,
      total_due_from_driver: cod.total_due_from_driver ?? summary.total_due_from_driver ?? 0,
      failed_collections: cod.failed_collections ?? summary.failed_collections ?? 0,
    });
  }
  if (definition.id === 'operations-kitchen-performance') {
    const avgSec = Number(summary.avg_time_seconds ?? 0);
    const maxSec = Number(summary.max_time_seconds ?? 0);
    return normalizeMetrics({
      ...summary,
      avg_time_minutes: Number.isFinite(avgSec) ? Math.round((avgSec / 60) * 10) / 10 : 0,
      max_time_minutes: Number.isFinite(maxSec) ? Math.round((maxSec / 60) * 10) / 10 : 0,
    });
  }
  return summary;
}

export function useReport(definition: ReportDefinition, filters: ReportFilters) {
  const [payload, setPayload] = useState<unknown>(null);
  const [metrics, setMetrics] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const pageRef = useRef(1);
  const requestSeqRef = useRef(0);

  const filterKey = useMemo(() => JSON.stringify(filters), [filters]);

  const load = useCallback(
    async (nextPage = 1, mode: 'replace' | 'append' = 'replace') => {
      const seq = ++requestSeqRef.current;
      const isFirst = nextPage === 1;
      if (isFirst && mode === 'replace') {
        setLoading(true);
        setRefreshing(true);
      } else if (mode === 'append') {
        setLoadingMore(true);
      }
      setError(null);
      if (
        (definition.requiredFilter === 'product' && !filters.product_id) ||
        (definition.requiredFilter === 'category' && !filters.category_id) ||
        (definition.requiredFilter === 'branch' && !filters.branch_id)
      ) {
        if (seq !== requestSeqRef.current) return;
        setPayload(null);
        setMetrics({});
        setHasMore(false);
        setLoading(false);
        setRefreshing(false);
        setError(
          definition.requiredFilter === 'product'
            ? 'اختر منتجاً لعرض تفاصيل التقرير.'
            : definition.requiredFilter === 'category'
              ? 'اختر تصنيفاً لعرض تفاصيل التقرير.'
              : 'اختر فرعاً محدداً لعرض تقرير جاهزية تعدد الأجهزة.',
        );
        return;
      }
      try {
        const params = buildReportQueryParams(definition, filters, nextPage);
        let response: unknown;
        if (definition.useInventoryExpiry) {
          response = await inventoryAPI.expiryStock(params);
        } else if (definition.useFinancialTabApi) {
          response = await reportsAPI.financialReportByTab(filters.financial_tab || 'account-balances', params);
        } else if (definition.usePartnerApi) {
          response = await partnerReportsAPI.getPerformance({
            start_date: params.start_date as string | undefined,
            end_date: params.end_date as string | undefined,
            branch_ids: params.branch_id as string | undefined,
          });
        } else {
          response = await callReportApi(definition.apiMethod as ReportsApiKey, params);
        }
        if (seq !== requestSeqRef.current) return;
        if (mode === 'append' && definition.paginated) {
          setPayload((prev: unknown) => mergePaginatedPayload(prev, response));
          const nextData = extractData<Record<string, unknown>>(response as never);
          if (nextData?.summary && typeof nextData.summary === 'object') {
            setMetrics(resolveMetrics(definition, response));
          }
        } else {
          const resolved = resolveMetrics(definition, response);
          setMetrics(resolved);
          setPayload(response);
        }
        const pagination = reportPagination(response);
        const lastPage = pagination?.last_page ?? 1;
        setHasMore(definition.paginated ? nextPage < lastPage : false);
        pageRef.current = nextPage;
        setPage(nextPage);
      } catch (err: any) {
        if (seq !== requestSeqRef.current) return;
        const status = err?.response?.status;
        const body = err?.response?.data;
        if (
          definition.id === 'budget-vs-actual' &&
          status === 409 &&
          (body?.status === 'missing_budget' || body?.data?.status === 'missing_budget' || body?.code === 'missing_budget')
        ) {
          setPayload({ status: 'missing_budget', message: body?.message, data: { status: 'missing_budget', ...(body?.data ?? {}) } });
          setMetrics({});
          setHasMore(false);
          return;
        }
        setError(normalizeApiError(err).message);
        if (mode === 'replace') setPayload(null);
      } finally {
        if (seq === requestSeqRef.current) {
          if (isFirst && mode === 'replace') {
            setLoading(false);
            setRefreshing(false);
          }
          if (mode === 'append') setLoadingMore(false);
        }
      }
    },
    [definition, filters],
  );

  useEffect(() => {
    pageRef.current = 1;
    void load(1, 'replace');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [definition.id, definition.apiMethod, filterKey]);

  const refresh = useCallback(() => {
    pageRef.current = 1;
    return load(1, 'replace');
  }, [load]);

  const loadMore = useCallback(() => {
    if (!definition.paginated || loadingMore || loading || !hasMore) return;
    void load(pageRef.current + 1, 'append');
  }, [definition.paginated, hasMore, load, loading, loadingMore]);

  const metric = useCallback(
    (key: string) => metricValue(metrics, key),
    [metrics],
  );

  return {
    payload,
    metrics,
    metric,
    loading,
    refreshing,
    loadingMore,
    error,
    refresh,
    loadMore,
    hasMore,
    page,
  };
}

const PRESERVED_AGGREGATE_KEYS = [
  'summary',
  'kpis',
  'sales_summary',
  'ytd',
  'comparison',
  'meta',
  'data_quality',
  'cogs_coverage',
  'cod_summary',
  'daily',
  'hourly',
  'by_reason',
  'by_product',
  'by_category',
  'top_products',
  'top_categories',
  'top_customers',
  'top_branches',
  'by_warehouse',
  'by_supplier',
  'by_branch',
  'by_status',
  'aging',
  'by_payment_method',
  'by_payment_source',
  'upcoming_dues',
  'payment_breakdown',
];

function mergePaginatedPayload(prev: unknown, next: unknown): unknown {
  if (!prev) return next;
  const prevData = extractData<Record<string, unknown>>(prev as never) ?? (prev as Record<string, unknown>);
  const nextData = extractData<Record<string, unknown>>(next as never) ?? (next as Record<string, unknown>);
  const preserved: Record<string, unknown> = {};
  for (const aggKey of PRESERVED_AGGREGATE_KEYS) {
    const nextVal = nextData[aggKey];
    const prevVal = prevData[aggKey];
    if (
      prevVal !== undefined &&
      prevVal !== null &&
      (nextVal === undefined || nextVal === null || (Array.isArray(nextVal) && nextVal.length === 0 && Array.isArray(prevVal) && prevVal.length > 0))
    ) {
      preserved[aggKey] = prevVal;
    }
  }
  const keys = [
    'usages', 'lines', 'plans', 'refunds', 'shifts', 'cards',
    'customers', 'suppliers', 'accounts', 'movements',
    'data', 'rows', 'products', 'items', 'batches',
    'counts', 'adjustments', 'transfers', 'warehouses', 'variants',
    'transactions', 'payments', 'requisitions', 'reservations',
    'settlements', 'orders', 'top_items', 'expenses', 'deliveries', 'by_category',
  ];
  for (const key of keys) {
    const a = prevData[key];
    const b = nextData[key];
    if (Array.isArray(a) && Array.isArray(b)) {
      const merged = { ...prevData, ...nextData, ...preserved, [key]: [...a, ...b] };
      const envelope = prev as { data?: unknown; status?: string };
      if (envelope && 'data' in envelope) return { ...envelope, data: merged };
      return merged;
    }
  }
  return next;
}

export function defaultReportFilters(definition?: Pick<ReportDefinition, 'id' | 'defaultDatePreset'>): ReportFilters {
  const now = new Date();
  const fmt = (d: Date) => dateToLocalDateString(d);
  const preset =
    definition?.defaultDatePreset ??
    (definition?.id === 'budget-vs-actual'
      ? 'yearMonth'
      : definition?.id === 'operations-drawer-reconciliation' || definition?.id === 'operations-kitchen-performance'
        ? 'last7Days'
        : definition?.id === 'partner-performance'
          ? 'thisMonth'
          : 'allTime');

  let from_date = '';
  let to_date = '';
  let year: number | undefined;
  let month: number | undefined;

  if (preset === 'yearMonth') {
    year = now.getFullYear();
    month = now.getMonth() + 1;
    from_date = '';
    to_date = '';
  } else if (preset === 'last7Days') {
    const from = new Date(now);
    from.setDate(from.getDate() - 7);
    from_date = fmt(from);
    to_date = fmt(now);
  } else if (preset === 'thisMonth') {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    from_date = fmt(from);
    to_date = fmt(now);
  } else if (preset === 'last30Days') {
    const from = new Date(now);
    from.setMonth(from.getMonth() - 1);
    from_date = fmt(from);
    to_date = fmt(now);
  }

  return {
    from_date,
    to_date,
    branch_id: '',
    warehouse_id: '',
    category_id: '',
    expense_category_id: '',
    product_id: '',
    customer_id: '',
    supplier_id: '',
    cashier_id: '',
    driver_id: '',
    search: '',
    coupon_code: '',
    status: '',
    payment_method: '',
    type: '',
    page: 1,
    per_page: 50,
    days_threshold: 30,
    expired_only: false,
    near_expiry_only: false,
    year,
    month,
    group_by: '',
    include_unsold: true,
    include_empty_categories: true,
    rollup: false,
    shift_id: '',
    include_comparison: false,
    comparison_mode: 'previous_period',
    compare_from_date: '',
    compare_to_date: '',
  };
}

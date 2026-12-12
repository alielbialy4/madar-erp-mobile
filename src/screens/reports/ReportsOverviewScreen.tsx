import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet, AppScreen, ReportScreenLayout } from '@/components/layout';
import {
  AppBadge,
  AppButton,
  AppChip,
  AppDateRangePicker,
  AppIconButton,
  AppInput,
  AppSectionHeader,
  AppText,
} from '@/components/ui';
import { SwitchRow } from '@/components/forms/FormSection';
import { AppEmptyState, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { FinancialValue, MadarSurface, MetricBlock } from '@/components/madar';
import { reportsAPI, type ReportQueryParams } from '@/api/reports';
import { defaultReportFilters } from '@/hooks/useReport';
import { usePermissions } from '@/hooks/usePermissions';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';
import type { ReportId } from '@/reports/types';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { saveBlobToDevice } from '@/utils/fileTransfer';
import { calendarDateText, money, numberText } from '@/utils/format';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import type { AppColors } from '@/constants/colors';
import { ReportBarChart } from './ReportBarChart';
import { ReportBranchFilter } from './ReportBranchFilter';
import { resolveReportKpiBasis } from './ReportSummaryCards';

type OverviewDrillTarget =
  | { kind: 'report'; reportId: ReportId }
  | { kind: 'legacy'; tab: string };

type OverviewCard = {
  id: string;
  titleKey: string;
  value: number | null;
  format: 'money' | 'number' | 'percent';
  tone?: 'neutral' | 'positive' | 'negative' | 'warning' | 'info';
  target?: OverviewDrillTarget;
};

type OverviewSection = {
  id: string;
  titleKey: string;
  cards: OverviewCard[];
};

type PaymentMixRow = {
  payment_type: string;
  amount: number;
  count: number;
  pct: number;
};

function unwrapSettled(res: PromiseSettledResult<unknown>): any | null {
  if (res.status !== 'fulfilled' || !res.value) return null;
  const val = res.value as Record<string, unknown>;
  if (val.status === 'skipped' || val.status === 'error') return null;
  return extractData<any>(res.value as never) ?? val.data ?? val;
}

function normalizePaymentBreakdown(rows: unknown): PaymentMixRow[] {
  if (!Array.isArray(rows)) return [];
  const normalized = rows
    .map((row: any) => ({
      payment_type: String(row?.payment_type ?? '').trim(),
      amount: Number(row?.amount ?? 0),
      count: Number(row?.count ?? 0),
    }))
    .filter((row) => row.payment_type && Number.isFinite(row.amount) && row.amount !== 0);
  const total = normalized.reduce((sum, row) => sum + row.amount, 0);
  return normalized.map((row) => ({
    ...row,
    pct: total > 0 ? Math.round((row.amount / total) * 10000) / 100 : 0,
  }));
}

function sumPaymentByTypes(breakdown: PaymentMixRow[], types: string[]): number {
  const allowed = new Set(types.map((item) => item.toLowerCase()));
  return breakdown.reduce(
    (sum, row) => (allowed.has(row.payment_type.toLowerCase()) ? sum + row.amount : sum),
    0,
  );
}

type Props = {
  navigation: {
    goBack: () => void;
    navigate?: (screen: string, params?: Record<string, unknown>) => void;
  };
  initialFilters?: Record<string, string | number | boolean | undefined>;
};

export function ReportsOverviewScreen({ navigation, initialFilters }: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const styles = useMemo(() => createStyles(c, tablet), [c, tablet]);
  const { can, hasFeature } = usePermissions();

  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);

  const [filters, setFilters] = useState(() => {
    const base = defaultReportFilters();
    const branchId =
      typeof initialFilters?.branch_id === 'string'
        ? initialFilters.branch_id
        : viewMode === 'branch' && activeBranch?.id
          ? activeBranch.id
          : '';
    return {
      from_date: typeof initialFilters?.from_date === 'string' ? initialFilters.from_date : base.from_date,
      to_date: typeof initialFilters?.to_date === 'string' ? initialFilters.to_date : base.to_date,
      branch_id: branchId,
      all_time: Boolean(initialFilters?.all_time),
    };
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [savedShared, setSavedShared] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [comprehensive, setComprehensive] = useState<any>(null);
  const [treasury, setTreasury] = useState<any>(null);
  const [expenses, setExpenses] = useState<any>(null);
  const [shifts, setShifts] = useState<any>(null);
  const [salesDash, setSalesDash] = useState<any>(null);
  const [taxData, setTaxData] = useState<any>(null);
  const [refundsData, setRefundsData] = useState<any>(null);
  const [inventoryVal, setInventoryVal] = useState<any>(null);
  const [debtsData, setDebtsData] = useState<any>(null);
  const [purchasesDetail, setPurchasesDetail] = useState<any>(null);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [deliveryData, setDeliveryData] = useState<any>(null);
  const [customerAgingData, setCustomerAgingData] = useState<any>(null);
  const [supplierAgingData, setSupplierAgingData] = useState<any>(null);
  const [loyaltyData, setLoyaltyData] = useState<any>(null);
  const [giftCardsData, setGiftCardsData] = useState<any>(null);

  const seqRef = useRef(0);
  const allowed = can('view_reports') && hasFeature('reports');
  const canExport = can('export_data');

  useEffect(() => {
    if (initialFilters?.branch_id !== undefined) return;
    if (viewMode === 'global') {
      setFilters((prev) => (prev.branch_id ? { ...prev, branch_id: '' } : prev));
    } else if (viewMode === 'branch' && activeBranch?.id) {
      setFilters((prev) => (prev.branch_id === activeBranch.id ? prev : { ...prev, branch_id: activeBranch.id }));
    }
  }, [activeBranch?.id, initialFilters?.branch_id, viewMode]);

  const load = useCallback(async () => {
    if (!allowed) return;
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);

    const params: ReportQueryParams = {
      branch_id: filters.branch_id || undefined,
      from_date: filters.all_time ? undefined : filters.from_date || undefined,
      to_date: filters.all_time ? undefined : filters.to_date || undefined,
    };

    try {
      const [
        compRes,
        treasuryRes,
        expensesRes,
        shiftsRes,
        lowStockRes,
        salesDashRes,
        taxRes,
        refundsRes,
        inventoryValRes,
        debtsRes,
        purchasesRes,
        deliveryRes,
        custAgingRes,
        suppAgingRes,
        loyaltyRes,
        giftCardsRes,
      ] = await Promise.allSettled([
        reportsAPI.comprehensive(params),
        reportsAPI.treasurySummary(params),
        reportsAPI.expensesSummary(params),
        reportsAPI.shiftPerformance(params),
        reportsAPI.lowStock(),
        reportsAPI.salesDashboard(params),
        reportsAPI.tax(params),
        reportsAPI.refunds({ ...params, per_page: 1 }),
        reportsAPI.inventoryValuation(),
        reportsAPI.debts(),
        reportsAPI.comprehensivePurchases(params),
        reportsAPI.delivery(params),
        reportsAPI.customerAging(),
        reportsAPI.supplierAging(),
        reportsAPI.loyalty(params),
        reportsAPI.giftCards(),
      ]);

      if (seq !== seqRef.current) return;

      const compData = unwrapSettled(compRes);
      if (!compData && compRes.status === 'rejected') {
        setError(normalizeApiError(compRes.reason).message || t('reports.overview.loadError'));
      }

      setComprehensive(compData);
      setTreasury(unwrapSettled(treasuryRes));
      setExpenses(unwrapSettled(expensesRes));
      setShifts(unwrapSettled(shiftsRes));
      setSalesDash(unwrapSettled(salesDashRes));
      setTaxData(unwrapSettled(taxRes));
      setRefundsData(unwrapSettled(refundsRes));
      setInventoryVal(unwrapSettled(inventoryValRes));
      setDebtsData(unwrapSettled(debtsRes));
      setPurchasesDetail(unwrapSettled(purchasesRes));
      setDeliveryData(unwrapSettled(deliveryRes));
      setCustomerAgingData(unwrapSettled(custAgingRes));
      setSupplierAgingData(unwrapSettled(suppAgingRes));
      setLoyaltyData(unwrapSettled(loyaltyRes));
      setGiftCardsData(unwrapSettled(giftCardsRes));

      const lowRaw = unwrapSettled(lowStockRes);
      const lowRows = Array.isArray(lowRaw?.products) ? lowRaw.products : Array.isArray(lowRaw) ? lowRaw : [];
      setLowStockCount(lowRows.length);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(normalizeApiError(err).message || t('reports.overview.loadError'));
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [allowed, filters.all_time, filters.branch_id, filters.from_date, filters.to_date, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const paymentBreakdown = useMemo<PaymentMixRow[]>(() => {
    const sales = comprehensive?.sales ?? {};
    const rows =
      salesDash?.payment_breakdown ??
      salesDash?.sales_summary?.payment_breakdown ??
      sales.payment_breakdown;
    return normalizePaymentBreakdown(rows);
  }, [comprehensive, salesDash]);

  const sections = useMemo<OverviewSection[]>(() => {
    const profit = comprehensive?.profit ?? {};
    const sales = comprehensive?.sales ?? {};
    const refunds = comprehensive?.refunds ?? {};
    const purchases = comprehensive?.purchases ?? {};
    const products = comprehensive?.products ?? {};
    const customers = comprehensive?.customers ?? {};
    const suppliers = comprehensive?.suppliers ?? {};
    const employees = comprehensive?.employees ?? {};
    const treasurySummary = treasury?.summary ?? {};
    const expensesSummary = expenses?.summary ?? {};
    const shiftSummary = shifts?.summary ?? {};
    const salesSummary = salesDash?.sales_summary?.summary ?? {};
    const salesKpis = salesDash?.kpis ?? {};
    const taxSummary = taxData?.summary ?? {};
    const refundSummary = refundsData?.summary ?? {};
    const purchaseSummary = purchasesDetail?.summary ?? {};

    const ordersCount = Number(salesKpis.orders_count ?? salesSummary.orders_count ?? sales.count ?? 0);
    const totalRevenue = Number(salesKpis.gross_revenue ?? salesSummary.total_revenue ?? sales.total ?? 0);
    const totalPaid = Number(salesKpis.total_paid ?? salesSummary.total_paid ?? sales.total_paid ?? 0);
    const avgOrder = Number(salesKpis.avg_order_value ?? (ordersCount > 0 ? totalRevenue / ordersCount : 0));
    const unpaidSales = Number(salesKpis.unpaid_balance ?? sales.unpaid_balance ?? Math.max(0, totalRevenue - totalPaid));
    const cashSales = sumPaymentByTypes(paymentBreakdown, ['cash']);
    const cardSales = sumPaymentByTypes(paymentBreakdown, ['card']);
    const creditSales = sumPaymentByTypes(paymentBreakdown, ['credit', 'layaway']);
    const expenseEntries = ((expenses?.by_category ?? []) as any[]).reduce(
      (sum, row) => sum + Number(row?.count ?? 0),
      0,
    );
    const inventoryQuantity = ((inventoryVal?.by_warehouse ?? []) as any[]).reduce(
      (sum, row) => sum + Number(row?.total_quantity ?? 0),
      0,
    );
    const warehouseCount = Array.isArray(inventoryVal?.by_warehouse) ? inventoryVal.by_warehouse.length : 0;
    const vaultCount = Array.isArray(treasury?.vaults) ? treasury.vaults.length : 0;
    const debtorsCount = Number(debtsData?.total_customers ?? 0);

    const dailyRevenueArr = (salesDash?.daily_revenue ?? salesDash?.daily ?? []) as any[];
    const avgDailyRevenue = Number(
      salesKpis.avg_daily_revenue ??
        (dailyRevenueArr.length > 0
          ? dailyRevenueArr.reduce(
              (s, r) => s + Number(r?.revenue ?? r?.gross_revenue ?? r?.net_revenue ?? 0),
              0,
            ) / dailyRevenueArr.length
          : 0),
    );
    const activeDays = Number(
      salesKpis.active_selling_days ??
        dailyRevenueArr.filter((r) => Number(r?.revenue ?? r?.gross_revenue ?? r?.net_revenue ?? 0) > 0).length,
    );
    const totalQuantitySold = Number(
      salesKpis.total_quantity_sold ??
        ((salesDash?.sales_summary?.rows ?? salesDash?.breakdown_rows ?? []) as any[]).reduce(
          (s, r) => s + Number(r?.total_quantity ?? 0),
          0,
        ),
    );
    const vaultDeposits = ((treasury?.vaults ?? []) as any[]).reduce(
      (s, v) => s + Number(v?.deposits ?? 0),
      0,
    );
    const vaultWithdrawals = ((treasury?.vaults ?? []) as any[]).reduce(
      (s, v) => s + Number(v?.withdrawals ?? 0),
      0,
    );
    const shiftRows = (shifts?.shifts ?? []) as any[];
    const totalExpectedCash = shiftRows.reduce((s, sh) => s + Number(sh?.expected_cash ?? 0), 0);
    const totalShiftVariance = shiftRows.reduce(
      (s, sh) => s + (Number(sh?.expected_cash ?? 0) - Number(sh?.actual_cash ?? 0)),
      0,
    );

    const deliverySummary = deliveryData?.summary ?? {};
    const deliveryByStatus = (deliveryData?.by_status ?? []) as any[];
    const pendingDeliveries = deliveryByStatus
      .filter((r) =>
        ['pending', 'assigned', 'picked_up', 'in_transit'].includes(String(r?.status ?? '').toLowerCase()),
      )
      .reduce((s, r) => s + Number(r?.count ?? 0), 0);

    const custAgingSummary = customerAgingData?.summary ?? {};
    const suppAgingSummary = supplierAgingData?.summary ?? {};
    const loyaltySummary = loyaltyData?.summary ?? {};
    const giftCardsSummary = giftCardsData?.summary ?? {};

    const profitUnavailable =
      profit.profitability_status === 'unavailable' ||
      profit.cogs_status === 'unavailable' ||
      profit.amount === null;

    return [
      {
        id: 'sales',
        titleKey: 'reports.sections.sales',
        cards: [
          { id: 'sales-total', titleKey: 'reports.metrics.salesTotal', value: totalRevenue, format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'sales-dashboard' } },
          { id: 'sales-count', titleKey: 'reports.metrics.salesCount', value: ordersCount, format: 'number', tone: 'info', target: { kind: 'report', reportId: 'sales-dashboard' } },
          { id: 'avg-order', titleKey: 'reports.metrics.avgOrder', value: avgOrder, format: 'money', target: { kind: 'report', reportId: 'sales-dashboard' } },
          { id: 'sales-paid', titleKey: 'reports.metrics.salesPaid', value: totalPaid, format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'sales-dashboard' } },
          { id: 'sales-unpaid', titleKey: 'reports.metrics.salesUnpaid', value: unpaidSales, format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'customers-aging' } },
          { id: 'sales-cash', titleKey: 'reports.metrics.salesCash', value: cashSales, format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'sales-dashboard' } },
          { id: 'sales-card', titleKey: 'reports.metrics.salesCard', value: cardSales, format: 'money', tone: 'info', target: { kind: 'report', reportId: 'sales-dashboard' } },
          { id: 'sales-credit', titleKey: 'reports.metrics.salesCredit', value: creditSales, format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'sales-layaway' } },
          { id: 'refunds-total', titleKey: 'reports.metrics.refundsTotal', value: Number(refundSummary.total_refunds ?? refunds.total ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'sales-refunds' } },
          { id: 'refunds-count', titleKey: 'reports.metrics.refundsCount', value: Number(refundSummary.total_count ?? 0), format: 'number', target: { kind: 'report', reportId: 'sales-refunds' } },
          { id: 'net-revenue', titleKey: 'reports.metrics.netRevenue', value: Number(profit.revenue ?? salesKpis.net_revenue ?? totalRevenue), format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'sales-dashboard' } },
          { id: 'avg-daily-revenue', titleKey: 'reports.metrics.avgDailyRevenue', value: avgDailyRevenue, format: 'money', target: { kind: 'report', reportId: 'sales-dashboard' } },
          { id: 'active-days', titleKey: 'reports.metrics.activeDays', value: activeDays, format: 'number', tone: 'info', target: { kind: 'report', reportId: 'sales-dashboard' } },
          { id: 'total-qty-sold', titleKey: 'reports.metrics.totalQtySold', value: totalQuantitySold, format: 'number', tone: 'positive', target: { kind: 'report', reportId: 'sales-dashboard' } },
        ],
      },
      {
        id: 'profit',
        titleKey: 'reports.sections.profit',
        cards: [
          { id: 'net-profit', titleKey: 'reports.metrics.netProfit', value: profitUnavailable ? null : Number(profit.amount ?? 0), format: 'money', tone: Number(profit.amount ?? 0) < 0 ? 'negative' : 'positive', target: { kind: 'report', reportId: 'profit-loss-operational' } },
          { id: 'profit-margin', titleKey: 'reports.metrics.profitMargin', value: profitUnavailable && profit.margin == null ? null : Number(profit.margin ?? 0), format: 'percent', tone: 'info', target: { kind: 'report', reportId: 'profit-loss-operational' } },
          { id: 'cogs', titleKey: 'reports.metrics.cogs', value: profitUnavailable && profit.cost == null ? null : Number(profit.cost ?? 0), format: 'money', target: { kind: 'report', reportId: 'profit-loss-operational' } },
          { id: 'operating-expenses', titleKey: 'reports.metrics.operatingExpenses', value: Number(profit.expenses ?? expensesSummary.total_expenses ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'expenses' } },
          { id: 'net-tax', titleKey: 'reports.metrics.netTax', value: Number(taxSummary.net_tax ?? 0), format: 'money', tone: 'info', target: { kind: 'report', reportId: 'sales-tax' } },
          { id: 'tax-rate', titleKey: 'reports.metrics.taxRate', value: Number(taxSummary.effective_rate ?? 0), format: 'percent', target: { kind: 'report', reportId: 'sales-tax' } },
          { id: 'gross-tax', titleKey: 'reports.metrics.grossTax', value: Number(taxSummary.total_tax ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'sales-tax' } },
        ],
      },
      {
        id: 'purchases',
        titleKey: 'reports.sections.purchases',
        cards: [
          { id: 'purchases-total', titleKey: 'reports.metrics.purchasesTotal', value: Number(purchaseSummary.total_purchases ?? purchases.total ?? 0), format: 'money', tone: 'info', target: { kind: 'legacy', tab: 'comprehensive-purchases' } },
          { id: 'purchases-net', titleKey: 'reports.metrics.purchasesNet', value: Number(purchaseSummary.purchases_net_total ?? purchases.total ?? 0), format: 'money', tone: 'positive', target: { kind: 'legacy', tab: 'comprehensive-purchases' } },
          { id: 'purchase-returns', titleKey: 'reports.metrics.purchaseReturns', value: Number(purchaseSummary.purchase_returns_total ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'purchase-returns-by-product' } },
          { id: 'purchases-count', titleKey: 'reports.metrics.purchasesCount', value: Number(purchaseSummary.total_transactions ?? purchases.count ?? 0), format: 'number', target: { kind: 'legacy', tab: 'comprehensive-purchases' } },
          { id: 'purchases-paid', titleKey: 'reports.metrics.purchasesPaid', value: Number(purchaseSummary.total_paid ?? 0), format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'suppliers-payments' } },
          { id: 'purchases-remaining', titleKey: 'reports.metrics.purchasesRemaining', value: Number(purchaseSummary.total_remaining ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'suppliers-aging' } },
        ],
      },
      {
        id: 'inventory',
        titleKey: 'reports.sections.inventory',
        cards: [
          { id: 'inventory-value', titleKey: 'reports.metrics.inventoryValue', value: Number(inventoryVal?.grand_total_value ?? products.inventory_value ?? 0), format: 'money', tone: 'info', target: { kind: 'report', reportId: 'inventory-valuation' } },
          { id: 'inventory-qty', titleKey: 'reports.metrics.inventoryQty', value: inventoryQuantity, format: 'number', target: { kind: 'report', reportId: 'inventory-valuation' } },
          { id: 'warehouses-count', titleKey: 'reports.metrics.warehousesCount', value: warehouseCount, format: 'number', tone: 'info', target: { kind: 'report', reportId: 'inventory-warehouse-utilization' } },
          { id: 'products-total', titleKey: 'reports.metrics.productsTotal', value: Number(products.total ?? 0), format: 'number', target: { kind: 'legacy', tab: 'inventory' } },
          { id: 'products-active', titleKey: 'reports.metrics.productsActive', value: Number(products.active ?? 0), format: 'number', tone: 'positive', target: { kind: 'legacy', tab: 'products' } },
          { id: 'low-stock', titleKey: 'reports.metrics.lowStock', value: lowStockCount, format: 'number', tone: 'warning', target: { kind: 'report', reportId: 'inventory-valuation' } },
        ],
      },
      {
        id: 'people',
        titleKey: 'reports.sections.people',
        cards: [
          { id: 'customers-total', titleKey: 'reports.metrics.customersTotal', value: Number(customers.total ?? 0), format: 'number', tone: 'info', target: { kind: 'report', reportId: 'customers-aging' } },
          { id: 'customers-debt', titleKey: 'reports.metrics.customersDebt', value: Number(debtsData?.total_debts ?? customers.total_debts ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'customers-aging' } },
          { id: 'debtors-count', titleKey: 'reports.metrics.debtorsCount', value: debtorsCount, format: 'number', tone: 'warning', target: { kind: 'report', reportId: 'customers-aging' } },
          { id: 'suppliers-total', titleKey: 'reports.metrics.suppliersTotal', value: Number(suppliers.total ?? 0), format: 'number', target: { kind: 'report', reportId: 'suppliers-aging' } },
          { id: 'suppliers-active', titleKey: 'reports.metrics.suppliersActive', value: Number(suppliers.active ?? 0), format: 'number', tone: 'positive', target: { kind: 'report', reportId: 'suppliers-aging' } },
          { id: 'employees-total', titleKey: 'reports.metrics.employeesTotal', value: Number(employees.total ?? 0), format: 'number', target: { kind: 'legacy', tab: 'employees' } },
          { id: 'employees-active', titleKey: 'reports.metrics.employeesActive', value: Number(employees.active ?? 0), format: 'number', tone: 'positive', target: { kind: 'legacy', tab: 'employees' } },
        ],
      },
      {
        id: 'finance',
        titleKey: 'reports.sections.finance',
        cards: [
          { id: 'treasury-in', titleKey: 'reports.metrics.treasuryIn', value: Number(treasurySummary.total_cash_in ?? 0), format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'treasury' } },
          { id: 'treasury-out', titleKey: 'reports.metrics.treasuryOut', value: Number(treasurySummary.total_cash_out ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'treasury' } },
          { id: 'treasury-net', titleKey: 'reports.metrics.treasuryNet', value: Number(treasurySummary.net_balance ?? 0), format: 'money', tone: 'info', target: { kind: 'report', reportId: 'treasury' } },
          { id: 'vaults-count', titleKey: 'reports.metrics.vaultsCount', value: vaultCount, format: 'number', target: { kind: 'report', reportId: 'treasury' } },
          { id: 'vault-deposits', titleKey: 'reports.metrics.vaultDeposits', value: vaultDeposits, format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'treasury' } },
          { id: 'vault-withdrawals', titleKey: 'reports.metrics.vaultWithdrawals', value: vaultWithdrawals, format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'treasury' } },
          { id: 'expenses-total', titleKey: 'reports.metrics.expensesTotal', value: Number(expensesSummary.total_expenses ?? profit.expenses ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'expenses' } },
          { id: 'expenses-count', titleKey: 'reports.metrics.expensesCount', value: expenseEntries, format: 'number', target: { kind: 'report', reportId: 'expenses-detail' } },
          { id: 'shifts-total', titleKey: 'reports.metrics.shiftsTotal', value: Number(shiftSummary.total_shifts ?? 0), format: 'number', target: { kind: 'report', reportId: 'shifts' } },
          { id: 'shifts-sales-count', titleKey: 'reports.metrics.shiftsSalesCount', value: Number(shiftSummary.total_sales_count ?? 0), format: 'number', tone: 'info', target: { kind: 'report', reportId: 'shifts' } },
          { id: 'shifts-sales', titleKey: 'reports.metrics.shiftsSales', value: Number(shiftSummary.total_sales_total ?? 0), format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'shifts' } },
          { id: 'shifts-discrepancy', titleKey: 'reports.metrics.shiftsDiscrepancy', value: Number(shiftSummary.avg_discrepancy ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'shifts' } },
          { id: 'shifts-expected-cash', titleKey: 'reports.metrics.shiftsExpectedCash', value: totalExpectedCash, format: 'money', tone: 'info', target: { kind: 'report', reportId: 'shifts' } },
          { id: 'shifts-total-variance', titleKey: 'reports.metrics.shiftsTotalVariance', value: totalShiftVariance, format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'shifts' } },
        ],
      },
      {
        id: 'delivery',
        titleKey: 'reports.sections.delivery',
        cards: [
          { id: 'delivery-total', titleKey: 'reports.metrics.deliveryTotal', value: Number(deliverySummary.total_deliveries ?? 0), format: 'number', tone: 'info', target: { kind: 'report', reportId: 'delivery' } },
          { id: 'delivery-fees', titleKey: 'reports.metrics.deliveryFees', value: Number(deliverySummary.total_fees ?? 0), format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'delivery' } },
          { id: 'delivery-avg-fee', titleKey: 'reports.metrics.deliveryAvgFee', value: Number(deliverySummary.avg_fee ?? 0), format: 'money', target: { kind: 'report', reportId: 'delivery' } },
          { id: 'delivery-pending', titleKey: 'reports.metrics.deliveryPending', value: pendingDeliveries, format: 'number', tone: 'warning', target: { kind: 'report', reportId: 'delivery' } },
        ],
      },
      {
        id: 'cust-aging',
        titleKey: 'reports.sections.custAging',
        cards: [
          { id: 'cust-debt-total', titleKey: 'reports.metrics.custDebtTotal', value: Number(custAgingSummary.total_debt ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'customers-aging' } },
          { id: 'cust-debtors', titleKey: 'reports.metrics.custDebtors', value: Number(custAgingSummary.total_customers ?? 0), format: 'number', target: { kind: 'report', reportId: 'customers-aging' } },
          { id: 'cust-current', titleKey: 'reports.metrics.agingCurrent', value: Number(custAgingSummary.current ?? 0), format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'customers-aging' } },
          { id: 'cust-30', titleKey: 'reports.metrics.agingDays1to30', value: Number(custAgingSummary.days_30 ?? 0), format: 'money', tone: 'info', target: { kind: 'report', reportId: 'customers-aging' } },
          { id: 'cust-60', titleKey: 'reports.metrics.agingDays31to60', value: Number(custAgingSummary.days_60 ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'customers-aging' } },
          { id: 'cust-90-plus', titleKey: 'reports.metrics.agingDays60Plus', value: Number(custAgingSummary.days_90_plus ?? 0), format: 'money', tone: 'negative', target: { kind: 'report', reportId: 'customers-aging' } },
        ],
      },
      {
        id: 'supp-aging',
        titleKey: 'reports.sections.suppAging',
        cards: [
          { id: 'supp-balance-total', titleKey: 'reports.metrics.suppBalanceTotal', value: Number(suppAgingSummary.total_balance ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'suppliers-aging' } },
          { id: 'supp-count', titleKey: 'reports.metrics.suppCount', value: Number(suppAgingSummary.total_suppliers ?? 0), format: 'number', target: { kind: 'report', reportId: 'suppliers-aging' } },
          { id: 'supp-current', titleKey: 'reports.metrics.agingCurrent', value: Number(suppAgingSummary.current ?? 0), format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'suppliers-aging' } },
          { id: 'supp-30', titleKey: 'reports.metrics.agingDays1to30', value: Number(suppAgingSummary.days_30 ?? 0), format: 'money', tone: 'info', target: { kind: 'report', reportId: 'suppliers-aging' } },
          { id: 'supp-60', titleKey: 'reports.metrics.agingDays31to60', value: Number(suppAgingSummary.days_60 ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'suppliers-aging' } },
          { id: 'supp-90-plus', titleKey: 'reports.metrics.agingDays60Plus', value: Number(suppAgingSummary.days_90_plus ?? 0), format: 'money', tone: 'negative', target: { kind: 'report', reportId: 'suppliers-aging' } },
        ],
      },
      {
        id: 'loyalty-gift',
        titleKey: 'reports.sections.loyaltyGift',
        cards: [
          { id: 'loyalty-earned', titleKey: 'reports.metrics.loyaltyEarned', value: Number(loyaltySummary.total_earned ?? 0), format: 'number', tone: 'positive', target: { kind: 'report', reportId: 'customers-loyalty' } },
          { id: 'loyalty-redeemed', titleKey: 'reports.metrics.loyaltyRedeemed', value: Number(loyaltySummary.total_redeemed ?? 0), format: 'number', tone: 'info', target: { kind: 'report', reportId: 'customers-loyalty' } },
          { id: 'loyalty-customers', titleKey: 'reports.metrics.loyaltyCustomers', value: Number(loyaltySummary.unique_customers ?? 0), format: 'number', target: { kind: 'report', reportId: 'customers-loyalty' } },
          { id: 'gift-issued', titleKey: 'reports.metrics.giftIssued', value: Number(giftCardsSummary.total_issued ?? 0), format: 'money', tone: 'info', target: { kind: 'report', reportId: 'gift-cards' } },
          { id: 'gift-used', titleKey: 'reports.metrics.giftUsed', value: Number(giftCardsSummary.total_used ?? 0), format: 'money', tone: 'warning', target: { kind: 'report', reportId: 'gift-cards' } },
          { id: 'gift-remaining', titleKey: 'reports.metrics.giftRemaining', value: Number(giftCardsSummary.total_remaining ?? 0), format: 'money', tone: 'positive', target: { kind: 'report', reportId: 'gift-cards' } },
          { id: 'gift-active', titleKey: 'reports.metrics.giftActive', value: Number(giftCardsSummary.active_cards ?? 0), format: 'number', target: { kind: 'report', reportId: 'gift-cards' } },
        ],
      },
    ];
  }, [
    comprehensive,
    customerAgingData,
    debtsData,
    deliveryData,
    expenses,
    giftCardsData,
    inventoryVal,
    lowStockCount,
    loyaltyData,
    paymentBreakdown,
    purchasesDetail,
    refundsData,
    salesDash,
    shifts,
    supplierAgingData,
    taxData,
    treasury,
  ]);

  const heroMetrics = useMemo(() => {
    const profit = comprehensive?.profit ?? {};
    const sales = comprehensive?.sales ?? {};
    const salesKpis = salesDash?.kpis ?? {};
    const salesSummary = salesDash?.sales_summary?.summary ?? {};
    const profitUnavailable =
      profit.profitability_status === 'unavailable' ||
      profit.cogs_status === 'unavailable' ||
      profit.amount === null;
    return {
      netRevenue: Number(profit.revenue ?? salesKpis.net_revenue ?? sales.total ?? 0),
      netProfit: profitUnavailable ? null : Number(profit.amount ?? 0),
      orders: Number(salesKpis.orders_count ?? salesSummary.orders_count ?? sales.count ?? 0),
      margin: profitUnavailable && profit.margin == null ? null : Number(profit.margin ?? 0),
    };
  }, [comprehensive, salesDash]);

  const dailyRevenueRows = useMemo(
    () => (Array.isArray(salesDash?.daily_revenue) ? salesDash.daily_revenue : []),
    [salesDash],
  );
  const topProductsRows = useMemo(
    () => (Array.isArray(salesDash?.top_products) ? salesDash.top_products.slice(0, 10) : []),
    [salesDash],
  );
  const expensesCategoryRows = useMemo(
    () => (Array.isArray(expenses?.by_category) ? expenses.by_category : []),
    [expenses],
  );
  const dailyCashFlowRows = useMemo(
    () => (Array.isArray(treasury?.daily_cash_flow) ? treasury.daily_cash_flow : []),
    [treasury],
  );

  const unavailableLabel = t('reports.metrics.unavailable', { defaultValue: 'غير متاح' });

  const formatCardValue = useCallback(
    (card: OverviewCard): string => {
      if (card.value === null) return unavailableLabel;
      if (card.format === 'money') return money(card.value);
      if (card.format === 'percent') {
        const sign = card.value < 0 ? '-' : '';
        return `\u2066${sign}${numberText(Math.abs(card.value))}%\u2069`;
      }
      return `\u2066${numberText(card.value)}\u2069`;
    },
    [unavailableLabel],
  );

  const openDrillDown = useCallback(
    (target?: OverviewDrillTarget) => {
      if (!target || !navigation.navigate) return;
      const drillFilters: Record<string, string | number | boolean | undefined> = {
        branch_id: filters.branch_id || undefined,
        from_date: filters.all_time ? undefined : filters.from_date,
        to_date: filters.all_time ? undefined : filters.to_date,
      };
      if (target.kind === 'legacy') {
        navigation.navigate('LegacyReports', { initialTab: target.tab, initialFilters: drillFilters });
        return;
      }
      if (target.reportId === 'financial-accounts') {
        navigation.navigate('FinancialAccountsReport', { initialFilters: drillFilters });
        return;
      }
      if (target.reportId === 'raw-materials') {
        navigation.navigate('RawMaterialsReport');
        return;
      }
      navigation.navigate('ReportViewer', { reportId: target.reportId, initialFilters: drillFilters });
    },
    [filters.all_time, filters.branch_id, filters.from_date, filters.to_date, navigation],
  );

  const handleExport = async (format: 'excel' | 'pdf') => {
    setExporting(true);
    try {
      const exportParams: ReportQueryParams = {
        branch_id: filters.branch_id || undefined,
        from_date: filters.all_time ? undefined : filters.from_date,
        to_date: filters.all_time ? undefined : filters.to_date,
      };
      const blob = await reportsAPI.exportReport('comprehensive', format, exportParams);
      const ext = format === 'pdf' ? 'pdf' : 'xlsx';
      const stamp = filters.to_date || new Date().toISOString().slice(0, 10);
      await saveBlobToDevice(blob, `reports-overview-${stamp}.${ext}`, {
        mimeType:
          format === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: t('reports.overview.title'),
      });
      toast.success('تم تصدير التقرير بنجاح');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  const handleSavePreset = async () => {
    if (!savedName.trim()) {
      toast.error(t('reports.saved.nameRequired', { defaultValue: 'أدخل اسم التقرير المحفوظ' }));
      return;
    }
    setSavingPreset(true);
    try {
      await reportsAPI.savedCreate({
        type: 'overview',
        name: savedName.trim(),
        branch_id: filters.branch_id || undefined,
        filters: {
          branch_id: filters.branch_id || undefined,
          from_date: filters.all_time ? '' : filters.from_date,
          to_date: filters.all_time ? '' : filters.to_date,
          all_time: filters.all_time,
        },
        is_shared: savedShared,
      });
      toast.success(t('reports.saved.createSuccess', { defaultValue: 'تم حفظ التقرير بنجاح' }));
      setSaveOpen(false);
      setSavedName('');
      setSavedShared(false);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSavingPreset(false);
    }
  };

  if (!allowed) {
    return (
      <AppScreen title={t('reports.overview.title')} onBack={navigation.goBack}>
        <AppErrorState message={t('reports.common.noPermission', { defaultValue: 'ليس لديك صلاحية لعرض التقارير.' })} />
      </AppScreen>
    );
  }

  const hasData = comprehensive != null;
  const periodLabel =
    filters.all_time || (!filters.from_date && !filters.to_date)
      ? t('reports.common.allPeriods', { defaultValue: 'كل الفترات' })
      : `${calendarDateText(filters.from_date)} → ${calendarDateText(filters.to_date)}`;

  const headerRight = (
    <View style={styles.headerActions}>
      <AppIconButton
        icon="bookmark-border"
        variant="default"
        accessibilityLabel={t('reports.saved.saveTitle', { defaultValue: 'حفظ التقرير' })}
        onPress={() => {
          setSavedName(`${t('reports.overview.nav')} (${filters.all_time ? 'All' : filters.to_date})`);
          setSaveOpen(true);
        }}
      />
      <AppButton
        title={t('reports.common.filters', { defaultValue: 'تصفية' })}
        variant="secondary"
        size="sm"
        leftIcon="tune"
        onPress={() => setFilterOpen(true)}
      />
      <AppIconButton
        icon="refresh"
        variant="default"
        accessibilityLabel={t('reports.common.refresh', { defaultValue: 'تحديث' })}
        onPress={() => void load()}
      />
    </View>
  );

  const exportActions = canExport ? (
    <View style={{ ...flexRow, gap: spacing.xs, flexWrap: 'wrap' }}>
      <AppButton
        title="Excel"
        variant="secondary"
        size="sm"
        leftIcon="table-view"
        loading={exporting}
        disabled={exporting || !hasData}
        onPress={() => void handleExport('excel')}
      />
      <AppButton
        title="PDF"
        variant="secondary"
        size="sm"
        leftIcon="picture-as-pdf"
        loading={exporting}
        disabled={exporting || !hasData}
        onPress={() => void handleExport('pdf')}
      />
    </View>
  ) : undefined;

  return (
    <ReportScreenLayout
      title={t('reports.overview.title')}
      subtitle={`${t('reports.overview.description')} · ${periodLabel}`}
      onBack={navigation.goBack}
      headerRight={headerRight}
      exportActions={exportActions}
      filters={
        <View style={[styles.filterBar, tablet && styles.filterBarTablet]}>
          {!filters.all_time ? (
            <View style={tablet ? styles.datePickerTablet : styles.datePickerPhone}>
              <AppDateRangePicker
                fromDate={filters.from_date}
                toDate={filters.to_date}
                onChangeFrom={(from_date) => setFilters((prev) => ({ ...prev, from_date }))}
                onChangeTo={(to_date) => setFilters((prev) => ({ ...prev, to_date }))}
                onApplyRange={(from_date, to_date) => setFilters((prev) => ({ ...prev, from_date, to_date }))}
                clearable={false}
              />
            </View>
          ) : null}
          <View style={styles.filterChips}>
            <AppChip
              label={t('reports.common.allPeriods', { defaultValue: 'كل الفترات' })}
              active={filters.all_time}
              onPress={() => setFilters((prev) => ({ ...prev, all_time: !prev.all_time }))}
            />
            <AppBadge
              label={
                filters.branch_id
                  ? `\u2068${activeBranch?.name ?? t('reports.common.branch', { defaultValue: 'فرع محدد' })}\u2069`
                  : t('reports.overview.allBranches')
              }
              tone="neutral"
            />
          </View>
        </View>
      }
    >
      {loading && !hasData ? <AppLoadingState /> : null}
      {error && !hasData ? <AppErrorState message={error} onRetry={() => void load()} /> : null}
      {!loading && !error && !hasData ? (
        <AppEmptyState
          title={t('reports.overview.noData')}
          message={t('reports.overview.noDataDesc')}
        />
      ) : null}

      {hasData ? (
        <View style={{ gap: spacing.xl }}>
          {/* 4 Executive Hero KPIs matching Web ReportInsightHeader */}
          <View style={styles.grid}>
            <MetricBlock
              label={t('reports.metrics.netRevenue')}
              value={heroMetrics.netRevenue}
              currency="ج.م"
              level="C"
              tone="positive"
              style={styles.heroCell}
            />
            <MetricBlock
              label={t('reports.metrics.netProfit')}
              value={heroMetrics.netProfit === null ? unavailableLabel : heroMetrics.netProfit}
              currency={heroMetrics.netProfit === null ? undefined : 'ج.م'}
              level="C"
              tone={heroMetrics.netProfit !== null && heroMetrics.netProfit < 0 ? 'negative' : 'positive'}
              style={styles.heroCell}
            />
            <MetricBlock
              label={t('reports.metrics.salesCount')}
              value={`\u2066${numberText(heroMetrics.orders)}\u2069`}
              level="C"
              tone="info"
              style={styles.heroCell}
            />
            <MetricBlock
              label={t('reports.metrics.profitMargin')}
              value={
                heroMetrics.margin === null
                  ? unavailableLabel
                  : `\u2066${heroMetrics.margin < 0 ? '-' : ''}${Math.abs(heroMetrics.margin).toFixed(1)}%\u2069`
              }
              level="C"
              tone="info"
              style={styles.heroCell}
            />
          </View>

          {sections.map((section) => {
            const sectionBasis = resolveReportKpiBasis(section.cards.length, width);
            return (
              <View key={section.id} style={{ gap: spacing.md }}>
                <View style={{ gap: spacing.sm }}>
                  <AppSectionHeader
                    title={t(section.titleKey)}
                    action={<AppBadge label={numberText(section.cards.length)} tone="neutral" />}
                  />
                  <View style={styles.grid}>
                    {section.cards.map((card) => {
                      const isMoney = card.format === 'money' && card.value !== null && Number.isFinite(card.value);
                      return (
                        <Pressable
                          key={card.id}
                          accessibilityRole={card.target ? 'button' : undefined}
                          onPress={card.target ? () => openDrillDown(card.target) : undefined}
                          style={{
                            flexBasis: sectionBasis,
                            flexGrow: 1,
                            minWidth: tablet ? 168 : 140,
                          }}
                        >
                          <MetricBlock
                            label={t(card.titleKey)}
                            value={isMoney ? (card.value as number) : formatCardValue(card)}
                            currency={isMoney ? 'ج.م' : undefined}
                            level="C"
                            tone={card.tone ?? 'neutral'}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Sales Payment Mix & Sales Charts */}
                {section.id === 'sales' && paymentBreakdown.length > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    <AppSectionHeader title={t('reports.salesDashboard.paymentMix')} />
                    <MadarSurface>
                      <View style={{ gap: spacing.sm }}>
                        {paymentBreakdown.map((pm) => (
                          <View key={pm.payment_type} style={styles.pmRow}>
                            <AppText style={styles.pmName}>
                              {t(`financialReports.paymentMethods.${pm.payment_type}`, {
                                defaultValue: pm.payment_type,
                              })}
                            </AppText>
                            <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm }}>
                              <AppBadge label={`\u2066${pm.pct}%\u2069 (\u2066${numberText(pm.count)}\u2069)`} tone="info" />
                              <FinancialValue amount={pm.amount} currency="ج.م" level="inline" />
                            </View>
                          </View>
                        ))}
                      </View>
                    </MadarSurface>
                  </View>
                ) : null}

                {section.id === 'sales' && dailyRevenueRows.length > 0 ? (
                  <ReportBarChart
                    title={t('reports.charts.dailyRevenueTrend')}
                    rows={dailyRevenueRows}
                    labelKey="date"
                    valueKey="revenue"
                    valueFormat="money"
                  />
                ) : null}

                {section.id === 'sales' && topProductsRows.length > 0 ? (
                  <ReportBarChart
                    title={t('reports.charts.top10Products')}
                    rows={topProductsRows}
                    labelKey="product_name"
                    valueKey="revenue"
                    valueFormat="money"
                  />
                ) : null}

                {section.id === 'profit' && expensesCategoryRows.length > 0 ? (
                  <ReportBarChart
                    title={t('reports.charts.expensesByCategory')}
                    rows={expensesCategoryRows}
                    labelKey="category_name"
                    valueKey="total"
                    valueFormat="money"
                  />
                ) : null}

                {section.id === 'finance' && dailyCashFlowRows.length > 0 ? (
                  <ReportBarChart
                    title={t('reports.charts.dailyCashFlow')}
                    rows={dailyCashFlowRows}
                    labelKey="date"
                    valueKey="cash_in"
                    valueFormat="money"
                  />
                ) : null}
              </View>
            );
          })}

          {comprehensive?.period ? (
            <AppText translate={false} style={styles.periodFooter}>
              {t('reports.overview.period')}:{' '}
              {comprehensive.period.from_date || comprehensive.period.to_date
                ? `${calendarDateText(String(comprehensive.period.from_date ?? ''))} — ${calendarDateText(String(comprehensive.period.to_date ?? ''))}`
                : t('reports.common.allPeriods', { defaultValue: 'كل الفترات' })}
              {comprehensive.branch_id ? '' : ` · ${t('reports.overview.allBranches')}`}
            </AppText>
          ) : null}
        </View>
      ) : null}

      <AppBottomSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title={t('reports.common.filters', { defaultValue: 'تصفية نظرة عامة التقارير' })}
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title={t('common.reset', { defaultValue: 'إعادة ضبط' })}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                const base = defaultReportFilters();
                setFilters({
                  from_date: base.from_date,
                  to_date: base.to_date,
                  branch_id: viewMode === 'branch' && activeBranch?.id ? activeBranch.id : '',
                  all_time: false,
                });
                setFilterOpen(false);
              }}
            />
            <AppButton
              title={t('common.apply', { defaultValue: 'تطبيق' })}
              variant="primary"
              style={{ flex: 1 }}
              onPress={() => setFilterOpen(false)}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <SwitchRow
            label={t('reports.common.allPeriods', { defaultValue: 'كل الفترات' })}
            value={filters.all_time}
            onValueChange={(all_time) => setFilters((prev) => ({ ...prev, all_time }))}
          />
          {!filters.all_time ? (
            <AppDateRangePicker
              fromDate={filters.from_date}
              toDate={filters.to_date}
              onChangeFrom={(from_date) => setFilters((prev) => ({ ...prev, from_date }))}
              onChangeTo={(to_date) => setFilters((prev) => ({ ...prev, to_date }))}
              onApplyRange={(from_date, to_date) => setFilters((prev) => ({ ...prev, from_date, to_date }))}
              clearable={false}
            />
          ) : null}
          <ReportBranchFilter
            branchId={filters.branch_id}
            onChange={(branch_id) => setFilters((prev) => ({ ...prev, branch_id }))}
          />
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={saveOpen}
        onClose={() => setSaveOpen(false)}
        title={t('reports.saved.saveTitle', { defaultValue: 'حفظ التقرير والفلاتر' })}
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title={t('common.cancel', { defaultValue: 'إلغاء' })}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => setSaveOpen(false)}
            />
            <AppButton
              title={t('common.save', { defaultValue: 'حفظ' })}
              variant="primary"
              style={{ flex: 1 }}
              loading={savingPreset}
              onPress={() => void handleSavePreset()}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label={`${t('reports.common.name', { defaultValue: 'اسم التقرير' })} *`}
            value={savedName}
            onChangeText={setSavedName}
          />
          <SwitchRow
            label={t('reports.saved.sharedLabel', { defaultValue: 'مشاركة التقرير مع الفريق' })}
            value={savedShared}
            onValueChange={setSavedShared}
          />
        </View>
      </AppBottomSheet>
    </ReportScreenLayout>
  );
}

function createStyles(c: AppColors, tablet: boolean) {
  return StyleSheet.create({
    headerActions: {
      ...flexRow,
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.xs + 2,
    },
    filterBar: {
      gap: spacing.sm,
    },
    filterBarTablet: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
    },
    datePickerPhone: { width: '100%' },
    datePickerTablet: { minWidth: 280, maxWidth: 340 },
    filterChips: {
      ...flexRow,
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.xs + 2,
    },
    grid: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.md,
    },
    heroCell: {
      flexBasis: (tablet ? '23.5%' : '47.5%') as `${number}%`,
      flexGrow: 1,
      minWidth: tablet ? 200 : 145,
    },
    pmRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    pmName: {
      ...textStart,
      flex: 1,
      color: c.text,
      fontFamily: fonts.medium,
      fontSize: typography.small,
    },
    pmAmount: {
      ...textLtr,
      color: c.text,
      fontFamily: fonts.bold,
      fontSize: typography.small,
    },
    periodFooter: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.regular,
      fontSize: typography.caption,
    },
  });
}

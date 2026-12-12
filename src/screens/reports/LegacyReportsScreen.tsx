import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet, AppScreen, ReportScreenLayout } from '@/components/layout';
import {
  AppButton,
  AppChip,
  AppDateRangePicker,
  AppIconButton,
  AppInput,
  AppSelect,
} from '@/components/ui';
import { SwitchRow } from '@/components/forms/FormSection';
import { AppBanner, AppEmptyState, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { reportsAPI } from '@/api/reports';
import { defaultReportFilters, useReport } from '@/hooks/useReport';
import { usePermissions } from '@/hooks/usePermissions';
import type { ReportDefinition, ReportFilters } from '@/reports/types';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money, numberText } from '@/utils/format';
import { reportRows } from '@/utils/reportNormalizers';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { ReportBarChart } from './ReportBarChart';
import { ReportExportActions } from './ReportExportActions';
import { ReportFilterChips } from './ReportFilterChips';
import { ReportFilterSheet } from './ReportFilterSheet';
import { ReportListCards } from './ReportListCards';
import { ReportSummaryCards } from './ReportSummaryCards';

export type LegacyTab =
  | 'comprehensive-sales'
  | 'comprehensive-purchases'
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'employees'
  | 'payments'
  | 'profit-loss'
  | 'inventory'
  | 'comprehensive';

const TABS: { id: LegacyTab; labelKey: string; fallbackLabel: string; apiMethod: keyof typeof reportsAPI }[] = [
  { id: 'comprehensive-sales', labelKey: 'reports.list.tabs.comprehensiveSales', fallbackLabel: 'مبيعات شاملة', apiMethod: 'comprehensiveSales' },
  { id: 'comprehensive-purchases', labelKey: 'reports.list.tabs.comprehensivePurchases', fallbackLabel: 'مشتريات شاملة', apiMethod: 'comprehensivePurchases' },
  { id: 'products', labelKey: 'reports.list.tabs.products', fallbackLabel: 'المنتجات', apiMethod: 'products' },
  { id: 'customers', labelKey: 'reports.list.tabs.customers', fallbackLabel: 'العملاء', apiMethod: 'customers' },
  { id: 'suppliers', labelKey: 'reports.list.tabs.suppliers', fallbackLabel: 'الموردون', apiMethod: 'suppliers' },
  { id: 'employees', labelKey: 'reports.list.tabs.employees', fallbackLabel: 'الموظفون', apiMethod: 'employees' },
  { id: 'payments', labelKey: 'reports.list.tabs.payments', fallbackLabel: 'المدفوعات', apiMethod: 'payments' },
  { id: 'profit-loss', labelKey: 'reports.list.tabs.profitLoss', fallbackLabel: 'الأرباح والخسائر', apiMethod: 'profitLoss' },
  { id: 'inventory', labelKey: 'reports.list.tabs.inventory', fallbackLabel: 'المخزون', apiMethod: 'inventory' },
  { id: 'comprehensive', labelKey: 'reports.list.tabs.comprehensive', fallbackLabel: 'التقرير الشامل', apiMethod: 'comprehensive' },
];

const VALID_TABS = new Set<string>(TABS.map((t) => t.id));

const LEGACY_TAB_ALIASES: Record<string, LegacyTab> = {
  sales: 'comprehensive-sales',
  purchases: 'comprehensive-purchases',
  profit_loss: 'profit-loss',
};

function resolveLegacyTab(raw?: string): LegacyTab {
  if (!raw) return 'comprehensive-sales';
  if (VALID_TABS.has(raw)) return raw as LegacyTab;
  return LEGACY_TAB_ALIASES[raw] ?? 'comprehensive-sales';
}

const LEGACY_EXPORT_TYPES: Record<LegacyTab, string> = {
  'comprehensive-sales': 'sales',
  'comprehensive-purchases': 'purchases',
  products: 'products',
  customers: 'customers',
  suppliers: 'suppliers',
  employees: 'employees',
  payments: 'payments',
  'profit-loss': 'profit-loss',
  inventory: 'inventory',
  comprehensive: 'comprehensive',
};

function extractComprehensiveSections(payload: unknown, unavailableLabel: string): Record<string, unknown>[] {
  const data = extractData<Record<string, any>>(payload as never) ?? (payload as Record<string, any>) ?? {};
  if (!data || typeof data !== 'object') return [];
  const sales = data.sales ?? {};
  const purchases = data.purchases ?? {};
  const products = data.products ?? {};
  const customers = data.customers ?? {};
  const suppliers = data.suppliers ?? {};
  const employees = data.employees ?? {};
  const profit = data.profit ?? {};
  const profitAvail =
    profit.profitability_status === 'available' ||
    (profit.profitability_status === undefined && profit.cogs_status !== 'unavailable' && profit.amount !== null);

  return [
    {
      domain: 'المبيعات',
      primary_value: money(sales.total ?? 0),
      count_value: numberText(sales.count ?? 0),
      detail: `المدفوع: ${money(sales.paid ?? sales.total_paid ?? 0)} • المرتجعات: ${money(sales.refunds_total ?? 0)}`,
    },
    {
      domain: 'المشتريات',
      primary_value: money(purchases.total ?? 0),
      count_value: numberText(purchases.count ?? 0),
      detail: `المدفوع: ${money(purchases.paid ?? 0)} • صافي المشتريات: ${money(purchases.net_total ?? purchases.total ?? 0)}`,
    },
    {
      domain: 'الأرباح والخسائر',
      primary_value: profitAvail ? money(profit.amount ?? 0) : unavailableLabel,
      count_value: profitAvail && profit.margin != null ? `${numberText(profit.margin)}%` : unavailableLabel,
      detail: `الإيرادات: ${money(profit.revenue ?? 0)} • المصروفات: ${money(profit.expenses ?? 0)}`,
    },
    {
      domain: 'المنتجات والمخزون',
      primary_value: money(products.inventory_value ?? 0),
      count_value: numberText(products.total ?? 0),
      detail: `نشط: ${numberText(products.active ?? 0)} • منخفض المخزون: ${numberText(products.low_stock ?? 0)}`,
    },
    {
      domain: 'العملاء والذمم',
      primary_value: money(customers.total_debts ?? 0),
      count_value: numberText(customers.total ?? 0),
      detail: `عملاء جدد: ${numberText(customers.new ?? 0)}`,
    },
    {
      domain: 'الموردون والموظفون',
      primary_value: `${numberText(suppliers.total ?? 0)} مورد`,
      count_value: `${numberText(employees.total ?? 0)} موظف`,
      detail: `نشط من الموردين: ${numberText(suppliers.active ?? suppliers.total ?? 0)}`,
    },
  ];
}

function buildLegacyDefinition(tab: LegacyTab, t: (k: string, opts?: any) => string, langCode = 'ar'): ReportDefinition {
  const L = (ar: string, en: string, fr: string) => (langCode === 'fr' ? fr : langCode === 'en' ? en : ar);
  const unavailableLabel = t('reports.metrics.unavailable', { defaultValue: 'غير متاح' });
  const tabMeta = TABS.find((item) => item.id === tab) ?? TABS[0]!;
  const title = t(tabMeta.labelKey, { defaultValue: tabMeta.fallbackLabel });

  const metrics: ReportDefinition['metrics'] =
    tab === 'comprehensive-sales'
      ? [
          { key: 'total_sales', label: t('reports.metrics.salesTotal', { defaultValue: 'إجمالي المبيعات' }), format: 'money', tone: 'primary' },
          { key: 'total_refunds', label: t('reports.common.totalRefunds', { defaultValue: 'إجمالي المرتجعات' }), format: 'money', tone: 'danger' },
          { key: 'total_paid', label: t('reports.list.paidAfterRefunds', { defaultValue: 'المدفوع بعد المرتجعات' }), format: 'money', tone: 'success' },
          { key: 'total_remaining', label: t('reports.common.remaining', { defaultValue: 'المتبقي' }), format: 'money', tone: 'warning' },
          { key: 'total_transactions', label: t('reports.common.invoiceCount', { defaultValue: 'عدد الفواتير' }), format: 'number', tone: 'info' },
          { key: 'average_sale', label: t('reports.metrics.avgOrder', { defaultValue: 'متوسط الفاتورة' }), format: 'money', tone: 'primary' },
        ]
      : tab === 'comprehensive-purchases'
        ? [
            { key: 'total_purchases', label: t('reports.common.totalPurchases', { defaultValue: 'إجمالي المشتريات' }), format: 'money', tone: 'primary' },
            { key: 'total_paid', label: t('reports.common.paid', { defaultValue: 'المدفوع' }), format: 'money', tone: 'success' },
            { key: 'total_remaining', label: t('reports.common.remaining', { defaultValue: 'المتبقي' }), format: 'money', tone: 'warning' },
            { key: 'total_transactions', label: t('reports.common.invoiceCount', { defaultValue: 'عدد الفواتير' }), format: 'number', tone: 'info' },
          ]
        : tab === 'products'
          ? [
              { key: 'total_products', label: t('reports.metrics.productsTotal', { defaultValue: 'إجمالي المنتجات' }), format: 'number', tone: 'primary' },
              { key: 'active_products', label: t('reports.common.activeProducts', { defaultValue: 'منتجات نشطة' }), format: 'number', tone: 'success' },
              { key: 'inactive_products', label: t('reports.common.inactiveProducts', { defaultValue: 'غير نشطة' }), format: 'number', tone: 'danger' },
              { key: 'inventory_value', label: t('reports.common.inventoryValue', { defaultValue: 'قيمة المخزون' }), format: 'money', tone: 'info' },
            ]
          : tab === 'customers'
            ? [
                { key: 'total_customers', label: t('reports.metrics.customersTotal', { defaultValue: 'إجمالي العملاء' }), format: 'number', tone: 'primary' },
                { key: 'new_customers', label: t('reports.common.newCustomers', { defaultValue: 'عملاء جدد' }), format: 'number', tone: 'success' },
                { key: 'total_debts', label: t('reports.common.totalDebt', { defaultValue: 'إجمالي المديونية' }), format: 'money', tone: 'danger' },
              ]
            : tab === 'suppliers'
              ? [
                  { key: 'total_suppliers', label: t('reports.metrics.suppliersTotal', { defaultValue: 'إجمالي الموردين' }), format: 'number', tone: 'primary' },
                  { key: 'active_suppliers', label: t('reports.common.activeSuppliers', { defaultValue: 'الموردون النشطون' }), format: 'number', tone: 'success' },
                ]
              : tab === 'employees'
                ? [
                    { key: 'total_employees', label: t('reports.metrics.employeesTotal', { defaultValue: 'إجمالي الموظفين' }), format: 'number', tone: 'primary' },
                    { key: 'admin_count', label: t('reports.common.managers', { defaultValue: 'المديرون' }), format: 'number', tone: 'info' },
                    { key: 'cashier_count', label: t('reports.common.cashiers', { defaultValue: 'الكاشير' }), format: 'number', tone: 'success' },
                  ]
                : tab === 'payments'
                  ? [
                      { key: 'total_payments', label: t('reports.common.totalPayments', { defaultValue: 'إجمالي المدفوعات' }), format: 'money', tone: 'primary' },
                      { key: 'cash_payments', label: t('reports.common.cashPayments', { defaultValue: 'المدفوعات النقدية' }), format: 'money', tone: 'success' },
                      { key: 'non_cash_payments', label: t('reports.common.nonCashPayments', { defaultValue: 'مدفوعات غير نقدية' }), format: 'money', tone: 'warning' },
                    ]
                  : tab === 'profit-loss'
                    ? [
                        { key: 'revenue', label: t('reports.common.revenue', { defaultValue: 'الإيرادات' }), format: 'money', tone: 'success' },
                        { key: 'cost', label: t('reports.common.costs', { defaultValue: 'التكاليف' }), format: 'money', tone: 'danger' },
                        { key: 'expenses', label: t('reports.common.expenses', { defaultValue: 'المصروفات' }), format: 'money', tone: 'warning' },
                        { key: 'profit', label: t('reports.common.profit', { defaultValue: 'صافي الربح' }), format: 'money', tone: 'success' },
                        { key: 'profit_margin', label: t('reports.common.marginPercentage', { defaultValue: 'نسبة الهامش' }), format: 'percent', tone: 'info' },
                      ]
                    : tab === 'inventory'
                      ? [
                          { key: 'total_inventory_value', label: t('reports.common.totalInventoryValue', { defaultValue: 'إجمالي قيمة المخزون' }), format: 'money', tone: 'primary' },
                          { key: 'low_stock_count', label: t('reports.common.lowStockProducts', { defaultValue: 'منتجات منخفضة' }), format: 'number', tone: 'warning' },
                          { key: 'out_of_stock_count', label: t('reports.common.outOfStockProducts', { defaultValue: 'منتجات نافدة' }), format: 'number', tone: 'danger' },
                          { key: 'total_products', label: t('reports.metrics.productsTotal', { defaultValue: 'إجمالي المنتجات' }), format: 'number', tone: 'info' },
                        ]
                      : [
                          { key: 'sales.total', label: t('reports.metrics.salesTotal', { defaultValue: 'إجمالي المبيعات' }), format: 'money', tone: 'primary' },
                          { key: 'purchases.total', label: t('reports.common.totalPurchases', { defaultValue: 'إجمالي المشتريات' }), format: 'money', tone: 'info' },
                          { key: 'profit.amount', label: t('reports.common.profit', { defaultValue: 'الربح' }), format: 'money', tone: 'success' },
                          { key: 'products.inventory_value', label: t('reports.common.inventoryValue', { defaultValue: 'قيمة المخزون' }), format: 'money', tone: 'warning' },
                          { key: 'customers.total', label: t('reports.metrics.customersTotal', { defaultValue: 'إجمالي العملاء' }), format: 'number', tone: 'primary' },
                          { key: 'customers.total_debts', label: t('reports.common.totalDebt', { defaultValue: 'مديونية العملاء' }), format: 'money', tone: 'danger' },
                          { key: 'suppliers.total', label: t('reports.metrics.suppliersTotal', { defaultValue: 'إجمالي الموردين' }), format: 'number', tone: 'info' },
                          { key: 'employees.total', label: t('reports.metrics.employeesTotal', { defaultValue: 'إجمالي الموظفين' }), format: 'number', tone: 'success' },
                        ];

  const filters: ReportDefinition['filters'] =
    tab === 'comprehensive-sales'
      ? ['dateRange', 'branch', 'customer', 'cashier', 'status', 'paymentMethod', 'perPage']
      : tab === 'comprehensive-purchases'
        ? ['dateRange', 'branch', 'supplier', 'cashier', 'status', 'perPage']
        : tab === 'products' || tab === 'inventory'
          ? ['branch', 'category']
          : tab === 'customers'
            ? ['dateRange', 'branch']
            : tab === 'suppliers' || tab === 'employees'
              ? ['branch']
              : tab === 'payments'
                ? ['dateRange', 'branch', 'paymentMethod']
                : ['dateRange', 'branch'];

  const sections: ReportDefinition['sections'] =
    tab === 'comprehensive-sales'
      ? [
          {
            id: 'daily-sales',
            title: t('reports.list.dailySales', { defaultValue: 'المبيعات اليومية' }),
            extractRows: (p) => reportRows(p, ['daily_sales']),
            fields: [
              { key: 'date', label: 'التاريخ', format: 'date', primary: true },
              { key: 'total', label: 'المبيعات', format: 'money' },
            ],
          },
          {
            id: 'by-employee',
            title: t('reports.list.salesByEmployee', { defaultValue: 'المبيعات حسب الموظف' }),
            extractRows: (p) => reportRows(p, ['sales_by_employee']),
            fields: [
              { key: 'user_name', label: 'الموظف', format: 'text', primary: true },
              { key: 'total_sales', label: 'إجمالي المبيعات', format: 'money' },
            ],
          },
          {
            id: 'by-channel',
            title: t('reports.salesChannels.byChannel', { defaultValue: 'المبيعات حسب قناة البيع' }),
            extractRows: (p) => reportRows(p, ['sales_by_channel']),
            fields: [
              { key: 'channel_name', label: L('القناة', 'Channel', 'Canal'), format: 'text', primary: true },
              { key: 'order_count', label: L('الطلبات', 'Orders', 'Commandes'), format: 'number' },
              { key: 'quantity_sold', label: L('الكمية', 'Quantity', 'Quantité'), format: 'number' },
              { key: 'gross_sales', label: L('الإجمالي', 'Gross sales', 'Ventes brutes'), format: 'money' },
              { key: 'refunds', label: L('المرتجعات', 'Refunds', 'Remboursements'), format: 'money' },
              { key: 'net_sales', label: L('الصافي', 'Net', 'Net'), format: 'money' },
              { key: 'cogs_total', label: L('التكلفة', 'COGS', 'Coût'), format: 'money' },
              { key: 'channel_price_uplift', label: L('فارق تسعير القناة', 'Channel price uplift', 'Écart tarifaire canal'), format: 'money' },
            ],
          },
          {
            id: 'products-by-channel',
            title: t('reports.salesChannels.productsByChannel', { defaultValue: 'الأصناف المباعة حسب القناة' }),
            extractRows: (p) => reportRows(p, ['products_sold_by_channel']),
            fields: [
              { key: 'product_name', label: L('المنتج', 'Product', 'Produit'), format: 'text', primary: true },
              { key: 'channel_name', label: L('القناة', 'Channel', 'Canal'), format: 'text' },
              { key: 'quantity_sold', label: L('الكمية', 'Quantity', 'Quantité'), format: 'number' },
              { key: 'line_sales', label: L('مبيعات الصنف', 'Line sales', 'Ventes ligne'), format: 'money' },
              { key: 'cogs_total', label: L('التكلفة', 'COGS', 'Coût'), format: 'money' },
              { key: 'channel_price_uplift', label: L('فارق السعر', 'Price uplift', 'Écart de prix'), format: 'money' },
            ],
          },
          {
            id: 'rows',
            title: t('reports.common.sales', { defaultValue: 'فواتير المبيعات' }),
            extractRows: (p) => reportRows(p, ['sales', 'items', 'data']),
            fields: [
              { key: 'invoice_number', label: 'رقم الفاتورة', format: 'text', primary: true },
              { key: 'sale_date', label: 'التاريخ', format: 'date' },
              { key: 'customer_name', label: 'العميل', format: 'text' },
              { key: 'user_name', label: 'الموظف', format: 'text' },
              { key: 'total', label: 'الإجمالي', format: 'money' },
              { key: 'paid', label: 'المدفوع', format: 'money' },
              { key: 'status', label: 'الحالة', format: 'badge' },
            ],
            drillDown: (row) => (row.id ? { screen: 'SaleDetail', params: { id: Number(row.id) } } : null),
          },
        ]
      : tab === 'comprehensive-purchases'
        ? [
            {
              id: 'daily-purchases',
              title: t('reports.list.dailyPurchases', { defaultValue: 'المشتريات اليومية' }),
              extractRows: (p) => reportRows(p, ['daily_purchases']),
              fields: [
                { key: 'date', label: 'التاريخ', format: 'date', primary: true },
                { key: 'total', label: 'المشتريات', format: 'money' },
              ],
            },
            {
              id: 'by-supplier',
              title: 'المشتريات حسب المورد',
              extractRows: (p) => reportRows(p, ['purchases_by_supplier']),
              fields: [
                { key: 'supplier_name', label: 'المورد', format: 'text', primary: true },
                { key: 'total_purchases', label: 'إجمالي المشتريات', format: 'money' },
                { key: 'total_paid', label: 'المدفوع', format: 'money' },
                { key: 'total_remaining', label: 'المتبقي', format: 'money' },
              ],
            },
            {
              id: 'rows',
              title: 'فواتير المشتريات',
              extractRows: (p) => reportRows(p, ['purchases', 'items', 'data']),
              fields: [
                { key: 'invoice_number', label: 'رقم الفاتورة', format: 'text', primary: true },
                { key: 'purchase_date', label: 'التاريخ', format: 'date' },
                { key: 'supplier_name', label: 'المورد', format: 'text' },
                { key: 'user_name', label: 'الموظف', format: 'text' },
                { key: 'total', label: 'الإجمالي', format: 'money' },
                { key: 'paid', label: 'المدفوع', format: 'money' },
                { key: 'status', label: 'الحالة', format: 'badge' },
              ],
              drillDown: (row) => (row.id ? { screen: 'PurchaseDetail', params: { id: Number(row.id) } } : null),
            },
          ]
        : tab === 'products'
          ? [
              {
                id: 'by-category',
                title: t('reports.common.productsByCategory', { defaultValue: 'المنتجات حسب التصنيف' }),
                extractRows: (p) => reportRows(p, ['products_by_category']),
                fields: [
                  { key: 'category_name', label: 'التصنيف', format: 'text', primary: true },
                  { key: 'count', label: 'عدد المنتجات', format: 'number' },
                ],
              },
              {
                id: 'rows',
                title: 'المنتجات',
                extractRows: (p) => reportRows(p, ['products', 'data', 'rows']),
                fields: [
                  { key: 'name', label: 'المنتج', format: 'text', primary: true },
                  { key: 'barcode', label: 'الباركود', format: 'text' },
                  { key: 'category', label: 'التصنيف', format: 'text' },
                  { key: 'stock_quantity', label: 'المخزون', format: 'number' },
                  { key: 'selling_price', label: 'سعر البيع', format: 'money' },
                  { key: 'total_sold', label: 'الكمية المباعة', format: 'number' },
                  { key: 'total_revenue', label: 'الإيراد', format: 'money' },
                  { key: 'inventory_value', label: 'قيمة المخزون', format: 'money' },
                ],
              },
            ]
          : tab === 'customers'
            ? [
                {
                  id: 'rows',
                  title: 'العملاء',
                  extractRows: (p) => reportRows(p, ['customers', 'data']),
                  fields: [
                    { key: 'name', label: 'العميل', format: 'text', primary: true },
                    { key: 'phone', label: 'الهاتف', format: 'text' },
                    { key: 'total_spent', label: 'إجمالي المشتريات', format: 'money' },
                    { key: 'total_orders', label: 'عدد الطلبات', format: 'number' },
                    { key: 'average_order', label: 'متوسط الطلب', format: 'money' },
                    { key: 'debt', label: 'المديونية', format: 'money' },
                  ],
                  drillDown: (row) =>
                    row.id ? { screen: 'CustomerDetail', params: { id: Number(row.id), name: String(row.name ?? '') } } : null,
                },
              ]
            : tab === 'suppliers'
              ? [
                  {
                    id: 'rows',
                    title: 'الموردون',
                    extractRows: (p) => reportRows(p, ['suppliers', 'data']),
                    fields: [
                      { key: 'name', label: 'المورد', format: 'text', primary: true },
                      { key: 'phone', label: 'الهاتف', format: 'text' },
                      { key: 'total_purchases', label: 'إجمالي المشتريات', format: 'money' },
                      { key: 'total_orders', label: 'عدد الفواتير', format: 'number' },
                      { key: 'average_order', label: 'متوسط الفاتورة', format: 'money' },
                      { key: 'active', label: 'الحالة', format: 'badge' },
                    ],
                    drillDown: (row) =>
                      row.id ? { screen: 'SupplierReport', params: { id: Number(row.id), name: String(row.name ?? '') } } : null,
                  },
                ]
              : tab === 'employees'
                ? [
                    {
                      id: 'rows',
                      title: 'الموظفون',
                      extractRows: (p) => reportRows(p, ['employees', 'data']),
                      fields: [
                        { key: 'name', label: 'الموظف', format: 'text', primary: true },
                        { key: 'email', label: 'البريد', format: 'text' },
                        { key: 'phone', label: 'الهاتف', format: 'text' },
                        { key: 'role', label: 'الدور', format: 'badge' },
                        { key: 'total_sales', label: 'إجمالي المبيعات', format: 'money' },
                        { key: 'total_transactions', label: 'عدد العمليات', format: 'number' },
                        { key: 'active', label: 'الحالة', format: 'badge' },
                      ],
                    },
                  ]
                : tab === 'payments'
                  ? [
                      {
                        id: 'daily-payments',
                        title: t('reports.common.dailyPayments', { defaultValue: 'المدفوعات اليومية' }),
                        extractRows: (p) => reportRows(p, ['daily_payments']),
                        fields: [
                          { key: 'date', label: 'التاريخ', format: 'date', primary: true },
                          { key: 'total', label: 'المبلغ', format: 'money' },
                        ],
                      },
                      {
                        id: 'rows',
                        title: 'سجل المدفوعات',
                        extractRows: (p) => reportRows(p, ['payments', 'data']),
                        fields: [
                          { key: 'payment_date', label: 'التاريخ', format: 'date', primary: true },
                          { key: 'amount', label: 'المبلغ', format: 'money' },
                          { key: 'payment_method', label: 'طريقة الدفع', format: 'badge' },
                          { key: 'type', label: 'النوع', format: 'badge' },
                          { key: 'customer_name', label: 'العميل', format: 'text' },
                        ],
                      },
                    ]
                  : tab === 'profit-loss'
                    ? [
                        {
                          id: 'daily-pnl',
                          title: t('reports.common.revenueCostsProfit', { defaultValue: 'الإيرادات والتكاليف والأرباح اليومية' }),
                          extractRows: (p) => reportRows(p, ['daily_data', 'lines', 'items']),
                          fields: [
                            { key: 'date', label: 'التاريخ', format: 'date', primary: true },
                            { key: 'revenue', label: 'الإيرادات', format: 'money' },
                            { key: 'cost', label: 'التكاليف', format: 'money' },
                            { key: 'expenses', label: 'المصروفات', format: 'money' },
                            { key: 'profit', label: 'الربح', format: 'money' },
                          ],
                        },
                      ]
                    : tab === 'inventory'
                      ? [
                          {
                            id: 'by-category',
                            title: t('reports.common.inventoryByCategory', { defaultValue: 'قيمة المخزون حسب التصنيف' }),
                            extractRows: (p) => reportRows(p, ['inventory_by_category']),
                            fields: [
                              { key: 'category_name', label: 'التصنيف', format: 'text', primary: true },
                              { key: 'total_value', label: 'قيمة المخزون', format: 'money' },
                            ],
                          },
                          {
                            id: 'rows',
                            title: 'أرصدة المخزون',
                            extractRows: (p) => reportRows(p, ['products', 'items', 'data']),
                            fields: [
                              { key: 'name', label: 'المنتج', format: 'text', primary: true },
                              { key: 'barcode', label: 'الباركود', format: 'text' },
                              { key: 'category', label: 'التصنيف', format: 'text' },
                              { key: 'stock_quantity', label: 'الكمية', format: 'number' },
                              { key: 'cost_price', label: 'سعر التكلفة', format: 'money' },
                              { key: 'inventory_value', label: 'قيمة المخزون', format: 'money' },
                              { key: 'status', label: 'الحالة', format: 'badge' },
                            ],
                          },
                        ]
                      : [
                          {
                            id: 'comprehensive-domains',
                            title: 'ملخص القطاعات الشامل',
                            extractRows: (p) => extractComprehensiveSections(p, unavailableLabel),
                            fields: [
                              { key: 'domain', label: 'القطاع', format: 'text', primary: true },
                              { key: 'primary_value', label: 'القيمة الرئيسية', format: 'text' },
                              { key: 'count_value', label: 'العدد / النسبة', format: 'text' },
                              { key: 'detail', label: 'التفاصيل', format: 'text' },
                            ],
                          },
                        ];

  const chart: ReportDefinition['chart'] =
    tab === 'comprehensive-sales'
      ? { sectionId: 'daily-sales', labelKey: 'date', valueKey: 'total', valueFormat: 'money' }
      : tab === 'comprehensive-purchases'
        ? { sectionId: 'daily-purchases', labelKey: 'date', valueKey: 'total', valueFormat: 'money' }
        : tab === 'products'
          ? { sectionId: 'by-category', labelKey: 'category_name', valueKey: 'count', valueFormat: 'number' }
          : tab === 'employees'
            ? { sectionId: 'rows', labelKey: 'name', valueKey: 'total_sales', valueFormat: 'money' }
            : tab === 'payments'
              ? { sectionId: 'daily-payments', labelKey: 'date', valueKey: 'total', valueFormat: 'money' }
              : tab === 'profit-loss'
                ? { sectionId: 'daily-pnl', labelKey: 'date', valueKey: 'revenue', valueFormat: 'money' }
                : tab === 'inventory'
                  ? { sectionId: 'by-category', labelKey: 'category_name', valueKey: 'total_value', valueFormat: 'money' }
                  : undefined;

  return {
    id: 'legacy-comprehensive',
    title,
    description: t('reports.list.pageDescription', { defaultValue: 'تقرير كلاسيكي متوافق مع الويب' }),
    group: 'other',
    icon: 'assessment',
    webRoute: '/reports/legacy',
    permission: 'view_reports',
    feature: 'reports',
    apiMethod: tabMeta.apiMethod,
    defaultDatePreset: 'allTime',
    savedReportType: tab,
    filters,
    paginated: tab === 'comprehensive-sales' || tab === 'comprehensive-purchases',
    exportSupported: true,
    exportType: LEGACY_EXPORT_TYPES[tab],
    exportFormats: ['xlsx', 'pdf'],
    chart,
    metrics,
    sections,
  };
}

type Props = {
  navigation: {
    goBack: () => void;
    navigate?: (screen: string, params?: Record<string, unknown>) => void;
  };
  route?: {
    params?: {
      initialTab?: string;
      initialFilters?: Record<string, string | number | boolean | undefined>;
    };
  };
};

export function LegacyReportsScreen({ navigation, route }: Props) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const { can, hasFeature } = usePermissions();

  const [tab, setTab] = useState<LegacyTab>(() => resolveLegacyTab(route?.params?.initialTab));
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);

  useEffect(() => {
    if (route?.params?.initialTab) {
      setTab(resolveLegacyTab(route.params.initialTab));
    }
  }, [route?.params?.initialTab]);

  const activeLang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const definition = useMemo(() => buildLegacyDefinition(tab, t, activeLang), [activeLang, t, tab]);

  const [filters, setFilters] = useState<ReportFilters>(() => {
    const f = defaultReportFilters(definition);
    if (viewMode === 'branch' && activeBranch?.id) f.branch_id = activeBranch.id;
    return { ...f, ...(route?.params?.initialFilters ?? {}) };
  });

  const [extraFilters, setExtraFilters] = useState<{
    active: string;
    stock_status: string;
    has_debt: string;
    role: string;
  }>({
    active: '',
    stock_status: '',
    has_debt: '',
    role: '',
  });

  const [filterOpen, setFilterOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [savedShared, setSavedShared] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);

  useEffect(() => {
    if (route?.params?.initialFilters?.branch_id !== undefined) return;
    if (viewMode === 'global') {
      setFilters((prev) => (prev.branch_id ? { ...prev, branch_id: '' } : prev));
    } else if (viewMode === 'branch' && activeBranch?.id) {
      setFilters((prev) => (prev.branch_id === activeBranch.id ? prev : { ...prev, branch_id: activeBranch.id }));
    }
  }, [activeBranch?.id, route?.params?.initialFilters?.branch_id, viewMode]);

  const effectiveDefinition = useMemo<ReportDefinition>(() => {
    const baseMethod = definition.apiMethod;
    return {
      ...definition,
      apiMethod: baseMethod,
    };
  }, [definition]);

  const mergedFilters = useMemo(() => {
    const next = { ...filters } as ReportFilters & Record<string, unknown>;
    if (extraFilters.active !== '') next.active = extraFilters.active;
    if (extraFilters.stock_status) next.stock_status = extraFilters.stock_status;
    if (extraFilters.has_debt !== '') next.has_debt = extraFilters.has_debt;
    if (extraFilters.role) next.role = extraFilters.role;
    return next as ReportFilters;
  }, [extraFilters, filters]);

  const { payload, metrics, loading, loadingMore, error, refresh, loadMore, hasMore } = useReport(
    effectiveDefinition,
    mergedFilters,
  );

  const rawData = useMemo(
    () => extractData<Record<string, any>>(payload as never) ?? (payload as Record<string, any>) ?? {},
    [payload],
  );

  const mergedMetrics = useMemo(() => {
    if (tab === 'comprehensive') {
      return { ...metrics, ...rawData };
    }
    if (tab === 'profit-loss') {
      const profStatus =
        rawData.profitability_status ?? (rawData.cogs_status === 'available' ? 'available' : 'unavailable');
      const avail = profStatus === 'available';
      return {
        ...metrics,
        ...rawData,
        revenue: rawData.revenue ?? 0,
        expenses: rawData.expenses ?? 0,
        cost: avail ? (rawData.cost ?? 0) : null,
        profit: avail ? (rawData.profit ?? 0) : null,
        profit_margin: avail ? (rawData.profit_margin ?? null) : null,
      };
    }
    if (tab === 'payments') {
      const s = rawData.summary ?? {};
      return {
        ...metrics,
        ...s,
        non_cash_payments: s.non_cash_payments ?? s.credit_payments ?? 0,
      };
    }
    return { ...metrics, ...(rawData.summary ?? {}) };
  }, [metrics, rawData, tab]);

  const profitabilityWarning = useMemo(() => {
    if (tab !== 'profit-loss' || !payload) return null;
    const status =
      rawData.profitability_status ?? (rawData.cogs_status === 'available' ? 'available' : 'unavailable');
    if (status === 'available') return null;
    return status === 'unverified'
      ? t('reports.profitLoss.profitabilityUnverified', {
          defaultValue: 'بيانات تكلفة البضاعة المباعة غير محققة بالكامل لهذه الفترة.',
        })
      : t('reports.profitLoss.profitabilityUnavailable', {
          defaultValue: 'تكلفة البضاعة المباعة وصافي الربح غير متاحين لعدم اكتمال تكاليف بعض الأصناف.',
        });
  }, [payload, rawData.cogs_status, rawData.profitability_status, t, tab]);

  const sectionsContent = useMemo(
    () => (payload ? definition.sections.map((section) => ({ section, rows: section.extractRows(payload) })) : []),
    [definition.sections, payload],
  );
  const hasAnyRows = sectionsContent.some((s) => s.rows.length > 0);
  const hasDateRange = definition.filters.includes('dateRange');
  const allowed = can('view_reports') && hasFeature('reports');

  const handleSavePreset = async () => {
    if (!savedName.trim()) {
      toast.error(t('reports.saved.nameRequired', { defaultValue: 'أدخل اسم التقرير المحفوظ' }));
      return;
    }
    setSavingPreset(true);
    try {
      await reportsAPI.savedCreate({
        type: tab,
        name: savedName.trim(),
        branch_id: filters.branch_id || undefined,
        filters: mergedFilters as unknown as Record<string, unknown>,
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
      <AppScreen title={t('reports.list.pageTitle', { defaultValue: 'التقارير الكلاسيكية' })} onBack={navigation.goBack}>
        <AppErrorState message={t('reports.common.noPermission', { defaultValue: 'ليس لديك صلاحية لعرض التقارير.' })} />
      </AppScreen>
    );
  }

  const allPeriodsFallback =
    i18n.language?.startsWith('fr')
      ? 'Toutes les périodes'
      : i18n.language?.startsWith('en')
        ? 'All periods'
        : 'كل الفترات';
  const periodText =
    filters.from_date && filters.to_date
      ? `${filters.from_date} → ${filters.to_date}`
      : allPeriodsFallback;

  const headerRight = (
    <View style={styles.headerActions}>
      <AppIconButton
        icon="bookmark-border"
        variant="default"
        accessibilityLabel={t('reports.saved.saveTitle', { defaultValue: 'حفظ التقرير' })}
        onPress={() => {
          setSavedName(`${definition.title} (${filters.to_date || 'All'})`);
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
        onPress={() => void refresh()}
      />
    </View>
  );

  return (
    <ReportScreenLayout
      title={t('reports.list.pageTitle', { defaultValue: 'التقارير الكلاسيكية' })}
      subtitle={`${definition.title} · ${periodText}`}
      onBack={navigation.goBack}
      headerRight={headerRight}
      exportActions={<ReportExportActions definition={definition} filters={mergedFilters} />}
      filters={
        <View style={{ gap: spacing.sm }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabStrip}>
            {TABS.map((item) => (
              <AppChip
                key={item.id}
                label={t(item.labelKey, { defaultValue: item.fallbackLabel })}
                active={tab === item.id}
                onPress={() => setTab(item.id)}
              />
            ))}
          </ScrollView>

          <View style={[styles.filterBar, tablet && styles.filterBarTablet]}>
            {hasDateRange ? (
              <View style={tablet ? styles.datePickerTablet : styles.datePickerPhone}>
                <AppDateRangePicker
                  fromDate={filters.from_date}
                  toDate={filters.to_date}
                  onChangeFrom={(from_date) => setFilters((prev) => ({ ...prev, from_date }))}
                  onChangeTo={(to_date) => setFilters((prev) => ({ ...prev, to_date }))}
                  onApplyRange={(from_date, to_date) => setFilters((prev) => ({ ...prev, from_date, to_date }))}
                  clearable
                />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <ReportFilterChips definition={definition} filters={mergedFilters} />
            </View>
          </View>

          {/* Tab-specific quick filters matching Web Reports/list/index.tsx */}
          {tab === 'products' || tab === 'inventory' ? (
            <View style={styles.extraFilterRow}>
              <View style={{ flex: 1, minWidth: 140 }}>
                <AppSelect
                  label="حالة المخزون"
                  value={extraFilters.stock_status}
                  options={[
                    { value: '', label: 'الكل' },
                    { value: 'normal', label: 'طبيعي' },
                    { value: 'low', label: 'منخفض' },
                    { value: 'out', label: 'نافد' },
                  ]}
                  onChange={(stock_status) => setExtraFilters((prev) => ({ ...prev, stock_status }))}
                />
              </View>
              {tab === 'products' ? (
                <View style={{ flex: 1, minWidth: 140 }}>
                  <AppSelect
                    label="التفعيل"
                    value={extraFilters.active}
                    options={[
                      { value: '', label: 'الكل' },
                      { value: '1', label: 'نشط' },
                      { value: '0', label: 'غير نشط' },
                    ]}
                    onChange={(active) => setExtraFilters((prev) => ({ ...prev, active }))}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {tab === 'customers' ? (
            <View style={styles.extraFilterRow}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <AppSelect
                  label="حالة المديونية"
                  value={extraFilters.has_debt}
                  options={[
                    { value: '', label: 'الكل' },
                    { value: '1', label: 'عليه مديونية فقط' },
                    { value: '0', label: 'بدون مديونية' },
                  ]}
                  onChange={(has_debt) => setExtraFilters((prev) => ({ ...prev, has_debt }))}
                />
              </View>
            </View>
          ) : null}

          {tab === 'suppliers' || tab === 'employees' ? (
            <View style={styles.extraFilterRow}>
              <View style={{ flex: 1, minWidth: 140 }}>
                <AppSelect
                  label="الحالة"
                  value={extraFilters.active}
                  options={[
                    { value: '', label: 'الكل' },
                    { value: '1', label: 'نشط' },
                    { value: '0', label: 'غير نشط' },
                  ]}
                  onChange={(active) => setExtraFilters((prev) => ({ ...prev, active }))}
                />
              </View>
              {tab === 'employees' ? (
                <View style={{ flex: 1, minWidth: 140 }}>
                  <AppSelect
                    label="الدور"
                    value={extraFilters.role}
                    options={[
                      { value: '', label: 'الكل' },
                      { value: 'admin', label: 'مدير' },
                      { value: 'cashier', label: 'كاشير' },
                    ]}
                    onChange={(role) => setExtraFilters((prev) => ({ ...prev, role }))}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      }
    >
      <AppBanner
        tone="info"
        message={`${t('reports.legacy.deprecatedBanner', {
          defaultValue: 'هذه الواجهة الكلاسيكية للتقارير متاحة للتوافق، ويمكنك استخدام مركز التقارير الحديث للتحليلات المتقدمة.',
        })}`}
      />

      {loading && !payload ? <AppLoadingState /> : null}
      {error && !payload ? <AppErrorState message={error} onRetry={() => void refresh()} /> : null}

      {payload ? (
        <View style={{ gap: spacing.md }}>
          {profitabilityWarning ? <AppBanner tone="warning" message={profitabilityWarning} /> : null}

          <ReportSummaryCards definition={definition} metrics={mergedMetrics} />

          {definition.chart
            ? (() => {
                const chartSection = sectionsContent.find((s) => s.section.id === definition.chart!.sectionId);
                if (!chartSection?.rows.length) return null;
                return (
                  <ReportBarChart
                    title={chartSection.section.title}
                    rows={chartSection.rows}
                    labelKey={definition.chart.labelKey}
                    valueKey={definition.chart.valueKey}
                    valueFormat={definition.chart.valueFormat}
                  />
                );
              })()
            : null}

          {hasAnyRows ? (
            sectionsContent.map(({ section, rows }) =>
              rows.length ? (
                <ReportListCards
                  key={section.id}
                  section={section}
                  rows={rows}
                  onNavigate={navigation.navigate}
                />
              ) : null,
            )
          ) : tab !== 'profit-loss' && tab !== 'comprehensive' ? (
            <AppEmptyState
              title={
                i18n.language?.startsWith('fr')
                  ? 'Aucune donnée disponible pour cette période.'
                  : i18n.language?.startsWith('en')
                    ? 'No data available for the selected period.'
                    : 'لا توجد بيانات لهذا التقرير في الفترة المحددة.'
              }
            />
          ) : null}

          {hasMore ? (
            <AppButton
              title={
                loadingMore
                  ? i18n.language?.startsWith('fr')
                    ? 'Chargement...'
                    : i18n.language?.startsWith('en')
                      ? 'Loading...'
                      : 'جاري التحميل...'
                  : i18n.language?.startsWith('fr')
                    ? 'Charger plus'
                    : i18n.language?.startsWith('en')
                      ? 'Load more'
                      : 'تحميل المزيد'
              }
              variant="secondary"
              disabled={loadingMore}
              onPress={() => void loadMore()}
            />
          ) : null}
        </View>
      ) : null}

      <ReportFilterSheet
        visible={filterOpen}
        definition={definition}
        filters={filters}
        onClose={() => setFilterOpen(false)}
        onApply={setFilters}
      />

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

const styles = StyleSheet.create({
  headerActions: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  tabStrip: {
    ...flexRow,
    gap: spacing.xs + 2,
    paddingVertical: 2,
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
  extraFilterRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});

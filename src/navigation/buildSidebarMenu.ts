/**
 * Sidebar menu builder — mirrored from `front/src/Layouts/buildSidebarMenu.ts` (12-group taxonomy).
 * Web paths are mapped to mobile navigation via `sidebarNavMap.ts`.
 * Template `label` values are i18n keys (same as web `nav.*`), translated at build time.
 */

import { i18n } from '@/i18n';
import { webLinkToNav, type SidebarNavAction } from './sidebarNavMap';

type PlanFeatureKey = string;

export type SidebarMenuItem = {
  id?: string;
  label: string;
  icon?: string;
  link?: string;
  type?: 'section';
  /** Single permission, or OR-list (matches `PermissionGuard` behavior). */
  perm?: string | string[];
  preload?: string;
  subItems?: SidebarMenuItem[];
  branchOnly?: boolean;
  globalOnly?: boolean;
  /** SaaS plan feature key — hidden when not included in tenant plan. */
  feature?: PlanFeatureKey;
  /** Fall back to this item's authorized link when all optional children are hidden. */
  fallbackToLinkWhenChildrenHidden?: boolean;
};

type HasPermission = (permission: string) => boolean;
type ViewMode = 'global' | 'branch';
type HasFeature = (feature: PlanFeatureKey) => boolean;

function normalizeViewMode(viewMode?: string): ViewMode {
  return viewMode === 'global' ? 'global' : 'branch';
}

function permAllows(
  isSuperAdmin: boolean,
  hasPermission: HasPermission,
  perm?: string | string[],
): boolean {
  if (isSuperAdmin) return true;
  if (perm === undefined) return true;
  const list = Array.isArray(perm) ? perm : [perm];
  return list.some((p) => hasPermission(p));
}

function viewAllows(item: SidebarMenuItem, mode: ViewMode): boolean {
  if (item.branchOnly && mode !== 'branch') return false;
  if (item.globalOnly && mode !== 'global') return false;
  return true;
}

function featureAllows(hasFeature: HasFeature, feature?: PlanFeatureKey): boolean {
  if (!feature) return true;
  return hasFeature(feature);
}

const filterItems = (
  items: SidebarMenuItem[],
  isSuperAdmin: boolean,
  hasPermission: HasPermission,
  hasFeature: HasFeature,
  mode: ViewMode,
): SidebarMenuItem[] => {
  const filtered = items.map((item) => {
    if (item.type === 'section') {
      return item;
    }
    if (!viewAllows(item, mode)) {
      return null;
    }
    if (!featureAllows(hasFeature, item.feature)) {
      return null;
    }

    const subItems = item.subItems
      ? filterItems(item.subItems, isSuperAdmin, hasPermission, hasFeature, mode)
      : undefined;

    const hasDirectAccess = permAllows(isSuperAdmin, hasPermission, item.perm);
    const hasChildren = Boolean(subItems && subItems.length > 0);

    if (!hasDirectAccess && !hasChildren) {
      return null;
    }

    const childrenHidden = Boolean(item.subItems && !hasChildren);
    if (childrenHidden && !item.fallbackToLinkWhenChildrenHidden) {
      return null;
    }

    return {
      ...item,
      subItems: childrenHidden ? undefined : subItems,
    };
  });

  const result: SidebarMenuItem[] = [];
  let pendingSection: SidebarMenuItem | null = null;

  for (const item of filtered) {
    if (!item) continue;
    if (item.type === 'section') {
      pendingSection = item;
      continue;
    }
    if (pendingSection) {
      result.push(pendingSection);
      pendingSection = null;
    }
    result.push(item);
  }

  return result;
};

const MARKETING_PERM: string[] = ['manage_promotions', 'manage_coupons', 'manage_gift_cards'];

const DELIVERY_FINANCE_PERM: string[] = [
  'delivery_view_settlements',
  'delivery_settle',
  'manage_deliveries',
];

/** Unfiltered 12-group sidebar definition — mirrored from Web `front/src/Layouts/buildSidebarMenu.ts`. */
export const SIDEBAR_MENU_TEMPLATE: SidebarMenuItem[] = [
  {
    id: 'nav-dashboard',
    label: 'nav.dashboard',
    icon: 'las la-tachometer-alt',
    link: '/',
  },
  {
    id: 'nav-sales-workspace',
    label: 'nav.salesWorkspace',
    icon: 'ri-shopping-cart-line',
    subItems: [
      {
        id: 'nav-pos-screen',
        label: 'nav.pos.screen',
        icon: 'ri-shopping-cart-line',
        link: '/pos',
        perm: 'process_sales',
        branchOnly: true,
        feature: 'pos',
      },
      {
        id: 'nav-waiter',
        label: 'nav.waiter',
        icon: 'ri-restaurant-line',
        link: '/waiter',
        perm: ['process_sales', 'manage_dining'],
        branchOnly: true,
        feature: 'pos',
      },
      {
        id: 'nav-sales',
        label: 'nav.sales',
        icon: 'ri-receipt-line',
        link: '/sales',
        perm: 'process_sales',
        branchOnly: true,
        feature: 'pos',
      },
      {
        id: 'nav-sales-products',
        label: 'nav.sales.products',
        icon: 'las la-boxes',
        link: '/sales/products',
        perm: 'process_sales',
        branchOnly: true,
        feature: 'pos',
      },
      {
        id: 'nav-sales-layaway',
        label: 'nav.sales.layaway',
        icon: 'ri-time-line',
        link: '/sales/layaway',
        perm: ['process_sales', 'manage_layaway'],
        branchOnly: true,
        feature: 'pos',
      },
      {
        id: 'nav-sales-returns',
        label: 'nav.sales.returns',
        icon: 'ri-clipboard-fill',
        link: '/sales/returns',
        perm: 'void_receipt',
        branchOnly: true,
        feature: 'pos',
      },
      {
        id: 'nav-customers-list',
        label: 'nav.customers',
        icon: 'ri-user-line',
        link: '/customers',
        perm: ['manage_customers', 'process_sales'],
      },
    ],
  },
  {
    id: 'nav-purchases',
    label: 'nav.purchases',
    icon: 'ri-truck-line',
    feature: 'purchases',
    subItems: [
      {
        id: 'nav-purchases-list',
        label: 'nav.purchases.invoices',
        icon: 'ri-file-list-line',
        link: '/purchases',
        perm: 'manage_purchases',
      },
      {
        id: 'nav-purchases-returns',
        label: 'nav.purchases.returns',
        icon: 'ri-clipboard-fill',
        link: '/purchases/returns',
        perm: 'manage_purchases',
      },
      {
        id: 'nav-purchases-suppliers-nested',
        label: 'nav.purchases.suppliers',
        icon: 'ri-user-line',
        link: '/purchases/suppliers',
        perm: 'manage_purchases',
      },
      {
        id: 'nav-suppliers',
        label: 'nav.suppliers',
        icon: 'ri-user-line',
        link: '/suppliers',
        perm: 'manage_suppliers',
      },
    ],
  },
  {
    id: 'nav-inventory',
    label: 'nav.inventory',
    icon: 'las la-boxes',
    feature: 'inventory',
    subItems: [
      {
        id: 'nav-products',
        label: 'nav.products',
        icon: 'las la-boxes',
        link: '/products',
        perm: 'manage_products',
      },
      {
        id: 'nav-raw-materials',
        label: 'nav.rawMaterials',
        icon: 'ri-flask-line',
        link: '/raw-materials',
        perm: 'manage_products',
      },
      {
        id: 'nav-production-orders',
        label: 'nav.productionOrders',
        icon: 'ri-hammer-line',
        link: '/inventory/production-orders',
        perm: ['manage_inventory', 'manage_products'],
      },
      {
        id: 'nav-categories',
        label: 'nav.categories',
        icon: 'ri-folder-line',
        link: '/categories',
        perm: 'manage_categories',
      },
      {
        id: 'nav-inventory-main',
        label: 'nav.inventory.overview',
        icon: 'ri-store-2-line',
        link: '/inventory',
        perm: 'manage_inventory',
      },
      {
        id: 'nav-inventory-balances',
        label: 'nav.inventory.balances',
        icon: 'ri-file-list-line',
        link: '/inventory/balances',
        perm: 'manage_inventory',
      },
      {
        id: 'nav-inventory-warehouses',
        label: 'nav.inventory.warehouses',
        icon: 'ri-store-2-line',
        link: '/inventory/warehouses',
        perm: 'manage_inventory',
      },
      {
        id: 'nav-inventory-movements',
        label: 'nav.inventory.movements',
        icon: 'ri-clipboard-fill',
        link: '/inventory/movements',
        perm: 'manage_inventory',
      },
      {
        id: 'nav-inventory-reorder',
        label: 'nav.inventory.reorder',
        icon: 'ri-file-list-3-line',
        link: '/inventory/reorder-rules',
        perm: 'manage_inventory',
      },
      {
        id: 'nav-inventory-requisitions',
        label: 'nav.inventory.requisitions',
        icon: 'ri-shopping-bag-line',
        link: '/inventory/requisitions',
        perm: 'manage_inventory',
      },
      {
        id: 'nav-inventory-stock-counts',
        label: 'nav.inventory.stockCounts',
        icon: 'ri-clipboard-fill',
        link: '/inventory/stock-counts',
        perm: 'manage_inventory',
      },
      {
        id: 'nav-inventory-transfer',
        label: 'nav.inventory.transfers',
        icon: 'ri-node-tree',
        link: '/inventory/transfers',
        perm: 'manage_inventory',
      },
      {
        id: 'nav-inventory-adjustment',
        label: 'nav.inventory.adjustments',
        icon: 'ri-clipboard-fill',
        link: '/inventory/adjustments',
        perm: 'manage_inventory',
      },
    ],
  },
  {
    id: 'nav-delivery',
    label: 'nav.delivery',
    icon: 'ri-truck-line',
    subItems: [
      {
        id: 'nav-delivery-orders',
        label: 'nav.delivery.orders',
        icon: 'ri-truck-line',
        link: '/delivery',
        perm: ['process_sales', 'manage_deliveries'],
      },
      {
        id: 'nav-drivers',
        label: 'nav.drivers',
        icon: 'ri-user-line',
        link: '/drivers',
        perm: 'manage_drivers',
      },
      {
        id: 'nav-delivery-zones',
        label: 'nav.delivery.zones',
        icon: 'ri-layout-grid-line',
        link: '/delivery-zones',
        perm: 'manage_deliveries',
      },
    ],
  },
  {
    id: 'nav-operations',
    label: 'nav.operations',
    icon: 'ri-restaurant-line',
    subItems: [
      {
        id: 'nav-ordering-incoming',
        label: 'nav.orderingIncoming',
        icon: 'ri-qr-code-line',
        link: '/ordering/incoming',
        perm: ['view_ordering_requests', 'manage_ordering', 'process_sales', 'manage_dining'],
        feature: 'qr_table_ordering',
        branchOnly: true,
      },
      {
        id: 'nav-ordering-settings',
        label: 'nav.orderingSettings',
        icon: 'ri-settings-line',
        link: '/ordering/settings',
        perm: 'manage_ordering',
        feature: 'qr_table_ordering',
      },
      {
        id: 'nav-dining-halls',
        label: 'nav.diningHalls',
        icon: 'ri-building-line',
        link: '/dining-halls',
        perm: 'manage_dining',
        branchOnly: true,
      },
      {
        id: 'nav-kitchen-display',
        label: 'nav.kitchen.display',
        icon: 'ri-restaurant-line',
        link: '/kitchen',
        perm: ['view_kitchen', 'manage_kitchen'],
        branchOnly: true,
      },
      {
        id: 'nav-kitchen-print-jobs',
        label: 'nav.kitchen.printJobs',
        icon: 'ri-printer-line',
        link: '/kitchen/print-jobs',
        perm: ['view_kitchen', 'manage_kitchen'],
        branchOnly: true,
      },
      {
        id: 'nav-kitchen-stations',
        label: 'nav.kitchen.stations',
        icon: 'ri-layout-grid-line',
        link: '/kitchen/stations',
        perm: 'manage_kitchen',
        branchOnly: true,
      },
    ],
  },
  {
    id: 'nav-finance',
    label: 'nav.finance',
    icon: 'ri-bank-line',
    subItems: [
      { type: 'section', label: 'nav.finance.sections.planning' },
      {
        id: 'nav-expenses',
        label: 'nav.expenses',
        icon: 'ri-bank-line',
        link: '/expenses',
        perm: ['process_sales', 'manage_expenses', 'pay_expense', 'access_admin_routes'],
      },
      {
        id: 'nav-budgets',
        label: 'nav.budgets',
        icon: 'ri-funds-line',
        link: '/budgets',
        perm: ['view_budgets', 'manage_budgets'],
      },
      { type: 'section', label: 'nav.finance.sections.cash' },
      {
        id: 'nav-shifts',
        label: 'nav.shifts',
        icon: 'ri-time-line',
        link: '/shifts',
        perm: ['manage_shifts', 'open_shift', 'close_shift', 'process_sales', 'access_admin_routes'],
      },
      {
        id: 'nav-vault-transactions',
        label: 'nav.vaultTransactions',
        icon: 'ri-receipt-line',
        link: '/vaults/transactions',
        perm: ['view_account_transactions', 'manage_treasuries', 'access_admin_routes'],
      },
      {
        id: 'nav-register-manager',
        label: 'registerManager.title',
        icon: 'ri-device-line',
        link: '/register-manager',
        perm: ['manage_shifts', 'view_register_session_reconciliation', 'access_admin_routes'],
      },
      {
        id: 'nav-register-reconciliation',
        label: 'registerReconciliation.title',
        icon: 'ri-scales-3-line',
        link: '/register-reconciliation',
        perm: ['manage_shifts', 'view_register_session_reconciliation', 'access_admin_routes'],
      },
      {
        id: 'nav-financial-accounts',
        label: 'nav.financialAccounts',
        icon: 'ri-wallet-3-line',
        link: '/financial-accounts',
        perm: ['view_financial_accounts', 'view_account_balances', 'manage_financial_accounts', 'manage_treasuries', 'access_admin_routes'],
      },
      {
        id: 'nav-payments',
        label: 'nav.payments',
        icon: 'ri-bank-line',
        link: '/payments',
        perm: 'manage_treasuries',
      },
      { type: 'section', label: 'nav.finance.sections.settlements' },
      {
        id: 'nav-supplier-payments',
        label: 'nav.supplierPayments',
        icon: 'ri-money-dollar-circle-line',
        link: '/supplier-payments',
        perm: ['manage_supplier_payments', 'pay_supplier'],
      },
      {
        id: 'nav-driver-settlements',
        label: 'nav.driverSettlements',
        icon: 'ri-receipt-line',
        link: '/driver-settlements',
        perm: DELIVERY_FINANCE_PERM,
      },
      {
        id: 'nav-delivery-finance',
        label: 'nav.deliveryFinance',
        icon: 'ri-file-list-3-line',
        link: '/delivery-finance',
        perm: DELIVERY_FINANCE_PERM,
      },
      {
        id: 'nav-delivery-finance-liabilities',
        label: 'nav.deliveryFinance.liabilities',
        icon: 'ri-bank-line',
        link: '/delivery-finance/liabilities',
        perm: DELIVERY_FINANCE_PERM,
      },
      {
        id: 'nav-delivery-finance-settlements',
        label: 'nav.deliveryFinance.settlements',
        icon: 'ri-receipt-line',
        link: '/delivery-finance/settlements',
        perm: DELIVERY_FINANCE_PERM,
      },
      {
        id: 'nav-delivery-finance-alerts',
        label: 'nav.deliveryFinance.alerts',
        icon: 'ri-file-list-line',
        link: '/delivery-finance/alerts',
        perm: DELIVERY_FINANCE_PERM,
      },
    ],
  },
  {
    id: 'nav-marketing',
    label: 'nav.marketing',
    icon: 'ri-price-tag-3-line',
    perm: MARKETING_PERM,
    subItems: [
      {
        id: 'nav-marketing-promotions',
        label: 'nav.marketing.promotions',
        icon: 'ri-price-tag-3-line',
        link: '/marketing/promotions',
        perm: 'manage_promotions',
      },
      {
        id: 'nav-marketing-coupons',
        label: 'nav.marketing.coupons',
        icon: 'ri-file-list-line',
        link: '/marketing/coupons',
        perm: 'manage_coupons',
        feature: 'coupons',
      },
      {
        id: 'nav-gift-cards',
        label: 'nav.giftCards',
        icon: 'ri-gift-line',
        link: '/gift-cards',
        perm: 'manage_gift_cards',
      },
    ],
  },
  {
    id: 'nav-intelligence',
    label: 'nav.intelligence',
    icon: 'ri-sparkling-line',
    link: '/intelligence',
    perm: 'view_reports',
    fallbackToLinkWhenChildrenHidden: true,
    subItems: [
      {
        id: 'nav-intelligence-overview',
        label: 'nav.intelligence',
        icon: 'ri-sparkling-line',
        link: '/intelligence',
        perm: 'view_reports',
      },
      {
        id: 'nav-intelligence-targets',
        label: 'nav.intelligence.targets',
        icon: 'ri-focus-3-line',
        link: '/intelligence/targets',
        perm: 'view_reports',
        feature: 'intelligence_targets',
      },
    ],
  },
  {
    id: 'nav-reports',
    label: 'nav.reports',
    icon: 'ri-file-list-3-line',
    perm: 'view_reports',
    feature: 'reports',
    subItems: [
      { id: 'nav-reports-hub', label: 'nav.reports.hub', icon: 'ri-file-list-3-line', link: '/reports', perm: 'view_reports' },
      { id: 'nav-rep-saved', label: 'nav.reports.saved', icon: 'ri-clipboard-fill', link: '/reports/saved', perm: 'view_reports' },
      { id: 'nav-reports-legacy', label: 'nav.reports.legacy', icon: 'ri-file-list-line', link: '/reports/legacy', perm: 'view_reports' },
    ],
  },
  {
    id: 'nav-employees',
    label: 'nav.employees',
    icon: 'ri-shield-user-line',
    subItems: [
      {
        id: 'nav-employees-staff',
        label: 'employees.tabs.staff',
        icon: 'ri-shield-user-line',
        link: '/employees',
        perm: ['manage_employees', 'manage_users'],
      },
      {
        id: 'nav-employees-attendance',
        label: 'employees.tabs.attendance',
        icon: 'ri-calendar-check-line',
        link: '/employees?tab=attendance',
        perm: 'manage_attendance',
        branchOnly: true,
      },
      {
        id: 'nav-employees-attendance-records',
        label: 'employees.tabs.attendanceRecords',
        icon: 'ri-file-list-3-line',
        link: '/employees?tab=attendance-records',
        perm: 'manage_attendance',
      },
      {
        id: 'nav-employees-adjustments',
        label: 'employees.tabs.adjustments',
        icon: 'ri-funds-line',
        link: '/employees?tab=adjustments',
        perm: 'manage_payroll_adjustments',
      },
      {
        id: 'nav-employees-payroll',
        label: 'employees.tabs.payroll',
        icon: 'ri-money-dollar-circle-line',
        link: '/employees?tab=payroll',
        perm: ['view_payroll', 'manage_payroll'],
      },
      {
        id: 'nav-employees-commissions',
        label: 'commissions.nav',
        icon: 'ri-percent-line',
        link: '/my-info/staff',
      },
      {
        id: 'nav-employees-access',
        label: 'employees.tabs.access',
        icon: 'ri-user-settings-line',
        link: '/employees?tab=access',
        perm: 'manage_users',
      },
      {
        id: 'nav-employees-roles',
        label: 'employees.tabs.roles',
        icon: 'ri-key-2-line',
        link: '/employees?tab=roles',
        perm: 'manage_users',
      },
    ],
  },
  {
    id: 'nav-system',
    label: 'nav.system',
    icon: 'ri-settings-line',
    subItems: [
      {
        id: 'nav-settings',
        label: 'nav.settings',
        icon: 'ri-settings-line',
        link: '/settings',
        perm: ['manage_users', 'manage_branches', 'manage_settings', 'access_admin_routes'],
      },
      {
        id: 'nav-sync-status',
        label: 'nav.reports.offlineSync',
        icon: 'ri-refresh-line',
        link: '/sync-status',
      },
      {
        id: 'nav-sales-channels',
        label: 'nav.salesChannels',
        icon: 'ri-store-2-line',
        link: '/sales-channels',
        perm: 'manage_sales_channels',
        feature: 'sales_channels',
      },
      {
        id: 'nav-branches',
        label: 'nav.branches',
        icon: 'ri-building-line',
        link: '/branches',
        perm: 'manage_branches',
        globalOnly: true,
        feature: 'branches',
      },
      {
        id: 'nav-activity-logs',
        label: 'nav.activityLogs',
        icon: 'ri-file-list-3-line',
        link: '/activity-logs',
        perm: 'view_activity_logs',
      },
      {
        id: 'nav-client-diagnostics',
        label: 'nav.clientDiagnostics',
        icon: 'ri-bug-line',
        link: '/client-diagnostics',
        perm: ['view_activity_logs', 'access_admin_routes'],
      },
      {
        id: 'nav-settingsBackup',
        label: 'nav.settingsBackup',
        icon: 'ri-database-2-line',
        link: '/backup',
        perm: 'manage_backups',
        globalOnly: true,
      },
      {
        id: 'nav-importExport',
        label: 'nav.importExport',
        icon: 'ri-file-transfer-line',
        link: '/import-export',
        perm: [
          'manage_categories',
          'manage_products',
          'manage_customers',
          'manage_suppliers',
          'manage_expenses',
          'manage_inventory',
          'manage_purchases',
          'import_data',
          'export_data',
          'access_admin_routes',
        ],
      },
    ],
  },
];

function translateMenuLabels(items: SidebarMenuItem[], language?: string): SidebarMenuItem[] {
  return items.map((item) => {
    const label =
      item.id === 'nav-employees-commissions'
        ? language?.startsWith('en')
          ? 'Commissions'
          : language?.startsWith('fr')
            ? 'Commissions'
            : 'العمولات'
        : i18n.t(item.label, language ? { lng: language } : undefined);
    return {
      ...item,
      label,
      subItems: item.subItems ? translateMenuLabels(item.subItems, language) : undefined,
    };
  });
}

export function buildSidebarMenu(
  isSuperAdmin: boolean,
  hasPermission: HasPermission,
  viewMode?: string,
  hasFeature: HasFeature = () => true,
  language?: string,
): SidebarMenuItem[] {
  const mode = normalizeViewMode(viewMode);
  const filtered = filterItems(SIDEBAR_MENU_TEMPLATE, isSuperAdmin, hasPermission, hasFeature, mode);
  return translateMenuLabels(filtered, language);
}

export type MobileSidebarMenuItem = {
  id?: string;
  label: string;
  icon?: string;
  link?: string;
  type?: 'section';
  perm?: string | string[];
  branchOnly?: boolean;
  globalOnly?: boolean;
  feature?: PlanFeatureKey;
  nav?: SidebarNavAction;
  subItems?: MobileSidebarMenuItem[];
};

function toMobileItems(items: SidebarMenuItem[]): MobileSidebarMenuItem[] {
  const out: MobileSidebarMenuItem[] = [];

  for (const item of items) {
    if (item.type === 'section') {
      out.push({ type: 'section', label: item.label });
      continue;
    }

    const subItems = item.subItems ? toMobileItems(item.subItems) : undefined;
    const nav = item.link ? webLinkToNav(item.link, item.label) : undefined;

    if (!nav && (!subItems || subItems.length === 0)) {
      continue;
    }

    out.push({
      id: item.id,
      label: item.label,
      icon: item.icon,
      link: item.link,
      perm: item.perm,
      branchOnly: item.branchOnly,
      globalOnly: item.globalOnly,
      feature: item.feature,
      nav,
      subItems,
    });
  }

  return out;
}

function dropEmptySections(items: MobileSidebarMenuItem[]): MobileSidebarMenuItem[] {
  const result: MobileSidebarMenuItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.type !== 'section') {
      result.push(item);
      continue;
    }
    const nextItems: MobileSidebarMenuItem[] = [];
    let j = i + 1;
    while (j < items.length && items[j].type !== 'section') {
      nextItems.push(items[j]);
      j++;
    }
    if (nextItems.length > 0) {
      result.push(item, ...nextItems);
    }
    i = j - 1;
  }
  return result;
}

/** Same filtering as web, then map links to mobile routes (unmapped web-only pages are omitted). */
export function buildMobileSidebarMenu(
  isSuperAdmin: boolean,
  hasPermission: HasPermission,
  viewMode?: string,
  hasFeature: HasFeature = () => true,
  language?: string,
): MobileSidebarMenuItem[] {
  const webMenu = buildSidebarMenu(isSuperAdmin, hasPermission, viewMode, hasFeature, language);
  return dropEmptySections(toMobileItems(webMenu));
}

/**
 * Auto-Refresh & Domain Invalidation Coverage Spec:
 * Ensures create/edit/status/payment mutations immediately emit domain
 * invalidations and list/detail/dashboard/store consumers subscribe to them
 * without requiring manual page reloads.
 *
 * Run: npx tsx src/services/cache/domainInvalidationCoverage.spec.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Module from 'node:module';
import {
  emitDomainInvalidation,
  subscribeDomainInvalidation,
} from '@/services/cache/domainInvalidation';

const SRC_ROOT = resolve(__dirname, '../..');
const readSrc = (rel: string): string => readFileSync(resolve(SRC_ROOT, rel), 'utf8');

// 1. Behavioral test for emitDomainInvalidation / subscribeDomainInvalidation deduplication & unsubscribe
{
  let inventoryHits = 0;
  let employeesHits = 0;
  const unsubInv = subscribeDomainInvalidation(['inventory', 'purchases'], () => {
    inventoryHits += 1;
  });
  const unsubEmp = subscribeDomainInvalidation(['employees', 'vaults'], () => {
    employeesHits += 1;
  });

  emitDomainInvalidation('inventory', 'purchases', 'products');
  assert.equal(inventoryHits, 1, 'Multi-domain emit should invoke matching listener once');
  assert.equal(employeesHits, 0, 'Unrelated domain listener should not fire');

  emitDomainInvalidation('employees', 'vaults', 'shifts');
  assert.equal(employeesHits, 1, 'Employees/vaults emit should fire matching listener once');

  unsubInv();
  unsubEmp();
  emitDomainInvalidation('inventory', 'employees', 'vaults');
  assert.equal(inventoryHits, 1);
  assert.equal(employeesHits, 1);
}

// 2. Behavioral test for useAuthStore.updateUser updating in-memory user & persisted storage
async function testAuthStoreUpdateUser(): Promise<void> {
  const kv = new Map<string, string>();
  const mod = Module as unknown as { _load: (r: string, p: unknown, m: boolean) => unknown };
  const origLoad = mod._load;
  mod._load = function (req: string, parent: unknown, isMain: boolean) {
    if (req === '@react-native-async-storage/async-storage') {
      return {
        getItem: async (k: string) => kv.get(k) ?? null,
        setItem: async (k: string, v: string) => {
          kv.set(k, v);
        },
        removeItem: async (k: string) => {
          kv.delete(k);
        },
      };
    }
    if (req === 'expo-secure-store') {
      return {
        getItemAsync: async (k: string) => kv.get(k) ?? null,
        setItemAsync: async (k: string, v: string) => {
          kv.set(k, v);
        },
        deleteItemAsync: async (k: string) => {
          kv.delete(k);
        },
      };
    }
    if (req === 'react-native') {
      return { Platform: { OS: 'web' }, Alert: { alert: () => undefined } };
    }
    if (req === 'expo-constants') {
      return { default: { expoConfig: { extra: {} } } };
    }
    if (req === '@react-native-community/netinfo') {
      return {
        default: {
          addEventListener: () => () => undefined,
          fetch: async () => ({ isConnected: true, isInternetReachable: true }),
        },
        addEventListener: () => () => undefined,
      };
    }
    return origLoad.apply(this, [req, parent, isMain]);
  };

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useAuthStore } = require('@/store/authStore') as typeof import('@/store/authStore');
    const store = useAuthStore;
    store.setState({
      token: 'test-token-1',
      tenantSlug: 'omega-x-grill',
      isAuthenticated: true,
      user: {
        id: 1,
        name: 'Initial Owner',
        email: 'owner@omegax.local',
        phone: '01000000000',
        roles: ['owner'],
        permissions: ['*'],
      },
    });

    await store.getState().updateUser({
      id: 1,
      name: 'Updated Owner Name',
      email: 'owner@omegax.local',
      phone: '01001234567',
      roles: ['owner'],
      permissions: ['*'],
    });

    const updated = store.getState().user;
    assert.equal(updated?.name, 'Updated Owner Name');
    assert.equal(updated?.phone, '01001234567');
  } finally {
    mod._load = origLoad;
  }
}

// 3. Structural contracts across stores, hooks, layouts, lists, and forms
const coreContracts: Array<[string, RegExp[]]> = [
  ['store/authStore.ts', [/updateUser\s*:/]],
  ['screens/settings/SettingsScreen.tsx', [/updateUser\(/]],
  ['store/branchStore.ts', [/subscribeDomainInvalidation\s*\(\s*\['branches'\]/]],
  [
    'store/posStore.ts',
    [
      /subscribeDomainInvalidation\s*\(\s*\[\s*'products'\s*,\s*'marketing'\s*,\s*'branches'\s*,\s*'customers'\s*\]/,
      /loadCatalog\(\{\s*silent:\s*true\s*\}\)/,
    ],
  ],
  ['hooks/useAsyncResource.ts', [/invalidateDomains/, /refreshOnFocus/, /subscribeDomainInvalidation/]],
  ['components/layout/DetailScreenLayout.tsx', [/invalidateDomains/, /subscribeDomainInvalidation/]],
  ['screens/shared/DetailScreen.tsx', [/invalidateDomains/]],
  ['screens/dashboard/DashboardScreen.tsx', [/subscribeDomainInvalidation\s*\(\s*DASHBOARD_INVALIDATE_DOMAINS/]],
];

for (const [rel, patterns] of coreContracts) {
  const src = readSrc(rel);
  for (const re of patterns) {
    assert.match(src, re, `Missing core auto-refresh contract ${re} in ${rel}`);
  }
}

const listContracts: Array<[string, RegExp]> = [
  ['screens/employees/EmployeesScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'employees'/s],
  ['screens/settings/UsersScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'employees'/s],
  ['screens/coupons/CouponsScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'marketing'/s],
  ['screens/settings/PromotionsScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'marketing'/s],
  ['screens/refunds/RefundsScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'sales'/s],
  ['screens/delivery/DriversListScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'delivery'/s],
  ['screens/delivery/DeliveryZonesListScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'delivery'/s],
  ['screens/products/ProductsScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'products'/s],
  ['screens/expenses/ExpensesScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'expenses'/s],
  ['screens/settings/FinancialAccountsScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'vaults'/s],
  ['components/inventory/InventoryListShell.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'inventory'/s],
  ['screens/suppliers/SupplierPaymentsScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'suppliers'/s],
  ['screens/sales/LayawayScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'sales'/s],
  ['screens/settings/GiftCardsScreen.tsx', /invalidateDomains(?::|=\s*\{)\s*\[[^\]]*'marketing'/s],
];

for (const [rel, re] of listContracts) {
  assert.match(readSrc(rel), re, `Missing list invalidateDomains contract ${re} in ${rel}`);
}

const mutationContracts: Array<[string, RegExp[]]> = [
  ['screens/coupons/CouponFormScreen.tsx', [/emitDomainInvalidation\('marketing'/]],
  ['screens/products/CategoriesReorderScreen.tsx', [/emitDomainInvalidation\('products'/]],
  ['screens/products/ProductsReorderScreen.tsx', [/emitDomainInvalidation\('products'/]],
  ['screens/products/CategoryDetailScreen.tsx', [/emitDomainInvalidation\('products'/, /useFocusReload/]],
  ['screens/purchases/PurchaseDetailScreen.tsx', [/emitDomainInvalidation\('purchases'/, /invalidateDomains=/]],
  ['screens/purchases/CreatePurchaseReturnScreen.tsx', [/emitDomainInvalidation\('purchases'/]],
  ['screens/suppliers/SuppliersScreen.tsx', [/emitDomainInvalidation\('suppliers'/]],
  ['screens/suppliers/SupplierPaymentsScreen.tsx', [/emitDomainInvalidation\('suppliers'/]],
  ['screens/customers/CustomersScreen.tsx', [/emitDomainInvalidation\('customers'/]],
  ['screens/customers/CustomerDetailScreen.tsx', [/emitDomainInvalidation\('customers'/, /invalidateDomains=/]],
  ['screens/expenses/ExpenseDetailScreen.tsx', [/emitDomainInvalidation\('expenses'/, /invalidateDomains=/]],
  ['screens/expenses/ExpenseCategoriesScreen.tsx', [/emitDomainInvalidation\('expenses'/, /invalidateDomains:\s*\['expenses'\]/]],
  ['screens/expenses/RecurringExpensesScreen.tsx', [/emitDomainInvalidation\('expenses'/, /invalidateDomains:\s*\['expenses'\]/]],
  ['screens/delivery/DeliveryScreen.tsx', [/invalidateDomains:\s*\['delivery'/]],
  ['screens/delivery/DeliveryDetailScreen.tsx', [/emitDomainInvalidation\('delivery'/, /invalidateDomains=/]],
  ['screens/refunds/PartialRefundScreen.tsx', [/invalidateDomains:\s*\['sales'\]/]],
  ['screens/sales/SaleDetailScreen.tsx', [/invalidateDomains=/]],
  ['screens/vaults/VaultTransactionDetailScreen.tsx', [/invalidateDomains=\{\['vaults'\]\}/]],
  ['screens/sales/LayawayScreen.tsx', [/emitDomainInvalidation\('sales'/]],
  ['screens/settings/BudgetsScreen.tsx', [/emitDomainInvalidation\('budgets'/]],
  ['screens/settings/GiftCardsScreen.tsx', [/emitDomainInvalidation\('marketing'/]],
  ['screens/settings/GiftCardDetailScreen.tsx', [/emitDomainInvalidation\('marketing'/]],
  ['screens/settings/SalesChannelsScreen.tsx', [/emitDomainInvalidation\('branches'/]],
  ['screens/settings/branches/BranchPosSettingsScreen.tsx', [/emitDomainInvalidation\('branches'/]],
  ['screens/settings/branches/BranchRegistersScreen.tsx', [/emitDomainInvalidation\('branches'/]],
  ['screens/inventory/ReorderRuleFormScreen.tsx', [/emitDomainInvalidation\('inventory'/]],
  ['screens/inventory/RequisitionCreateScreen.tsx', [/emitDomainInvalidation\('inventory'/]],
  ['screens/inventory/RequisitionDetailScreen.tsx', [/emitDomainInvalidation\('inventory'/, /invalidateDomains=/]],
  ['screens/inventory/StockCountCreateScreen.tsx', [/emitDomainInvalidation\('inventory'/]],
  ['screens/inventory/StockCountDetailScreen.tsx', [/emitDomainInvalidation\('inventory'/, /invalidateDomains=/]],
  ['screens/inventory/StockAdjustmentDetailScreen.tsx', [/emitDomainInvalidation\('inventory'/, /invalidateDomains=/]],
  ['screens/inventory/StockTransferDetailScreen.tsx', [/emitDomainInvalidation\('inventory'/, /invalidateDomains=/]],
  ['screens/inventory/ProductionOrdersScreen.tsx', [/emitDomainInvalidation\('inventory',\s*'products'/]],
  ['screens/inventory/WarehousesScreen.tsx', [/emitDomainInvalidation\('inventory',\s*'branches'/]],
  ['screens/inventory/WarehouseDetailScreen.tsx', [/emitDomainInvalidation\('inventory',\s*'branches'/, /subscribeDomainInvalidation/]],
  ['screens/employees/AttendanceTodayScreen.tsx', [/emitDomainInvalidation\('employees'/, /subscribeDomainInvalidation/]],
  ['screens/employees/PayrollAdjustmentsScreen.tsx', [/emitDomainInvalidation\('employees'/, /subscribeDomainInvalidation/]],
  ['screens/employees/PayrollRunsScreen.tsx', [/emitDomainInvalidation\('employees'/, /subscribeDomainInvalidation/]],
  ['screens/employees/PayrollRunDetailScreen.tsx', [/emitDomainInvalidation\('employees'/, /subscribeDomainInvalidation/]],
];

for (const [rel, patterns] of mutationContracts) {
  const src = readSrc(rel);
  for (const re of patterns) {
    assert.match(src, re, `Missing mutation auto-refresh contract ${re} in ${rel}`);
  }
}

void testAuthStoreUpdateUser()
  .then(() => {
    console.log('domainInvalidationCoverage.spec.ts: OK');
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

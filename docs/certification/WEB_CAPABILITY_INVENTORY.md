# WEB CAPABILITY INVENTORY (Independent rediscovery)

_Generated: 2026-11-10 UTC from front HEAD `7771a489`_

All certification statuses start as **UNVERIFIED**. Prior matrix values are hypotheses only.

## Summary

- Applicable expanded routes: **148**
- Not applicable: **7**
- Report routes: **53**

## Not applicable / out of mobile production scope

- `*` — error/catch-all
- `/404` — error/catch-all
- `/500` — error/catch-all
- `/dev/intelligence-design-lab` — dev-only prototype
- `/dev/intelligence-final-candidate` — dev-only prototype
- `/dev/intelligence-rebirth` — dev-only prototype
- `/dev/intelligence-visual` — dev-only prototype

## Applicable expanded routes

| Web route | Prior hypothesis | Certification status |
|---|---|---|
| `/` | PARTIAL | **UNVERIFIED** |
| `/activity-logs` | PARTIAL | **UNVERIFIED** |
| `/backup` | BLOCKED | **UNVERIFIED** |
| `/barcode-print` | BarcodePrintInfoScreen (search+print) | **UNVERIFIED** |
| `/branches` | PARTIAL | **UNVERIFIED** |
| `/branches/:id` | BranchDetail deep-nav | **UNVERIFIED** |
| `/branches/:id/multi-register-upgrade` | screen+nav added (cert) | **UNVERIFIED** |
| `/branches/:id/register-cutover` | screen+nav added (cert) | **UNVERIFIED** |
| `/branches/:id/registers` | BranchRegistersScreen | **UNVERIFIED** |
| `/budgets` | PARTIAL | **UNVERIFIED** |
| `/categories` | PARTIAL | **UNVERIFIED** |
| `/client-diagnostics` | IMPLEMENTED | **UNVERIFIED** |
| `/customers` | PARTIAL | **UNVERIFIED** |
| `/customers/:id` | PARTIAL (family) | **UNVERIFIED** |
| `/delivery` | PARTIAL | **UNVERIFIED** |
| `/delivery-finance` | DeliveryFinanceDashboard | **UNVERIFIED** |
| `/delivery-finance/alerts` | DeliveryFinanceAlerts | **UNVERIFIED** |
| `/delivery-finance/drivers/:driverId` | DeliveryFinanceDriverDetail | **UNVERIFIED** |
| `/delivery-finance/liabilities` | DeliveryFinanceLiabilities | **UNVERIFIED** |
| `/delivery-finance/settlements` | DeliveryFinanceSettlements | **UNVERIFIED** |
| `/delivery-zones` | PARTIAL | **UNVERIFIED** |
| `/dining-halls` | PARTIAL | **UNVERIFIED** |
| `/driver-settlements` | PARTIAL | **UNVERIFIED** |
| `/drivers` | PARTIAL | **UNVERIFIED** |
| `/employees` | Users (+ attendance/payroll tab maps) | **UNVERIFIED** |
| `/expenses` | PARTIAL | **UNVERIFIED** |
| `/financial-accounts` | PARTIAL | **UNVERIFIED** |
| `/gift-cards` | PARTIAL | **UNVERIFIED** |
| `/hardware-settings` | PARTIAL | **UNVERIFIED** |
| `/import-export` | IMPLEMENTED | **UNVERIFIED** |
| `/intelligence` | IMPLEMENTED | **UNVERIFIED** |
| `/intelligence/targets` | IMPLEMENTED | **UNVERIFIED** |
| `/inventory` | PARTIAL | **UNVERIFIED** |
| `/inventory/adjustments` | PARTIAL (family) | **UNVERIFIED** |
| `/inventory/adjustments/create` | PARTIAL (family) | **UNVERIFIED** |
| `/inventory/balances` | PARTIAL (family) | **UNVERIFIED** |
| `/inventory/movements` | PARTIAL (family) | **UNVERIFIED** |
| `/inventory/reorder-rules` | PARTIAL (family) | **UNVERIFIED** |
| `/inventory/requisitions` | PARTIAL (family) | **UNVERIFIED** |
| `/inventory/stock-counts` | PARTIAL (family) | **UNVERIFIED** |
| `/inventory/transfers` | PARTIAL (family) | **UNVERIFIED** |
| `/inventory/transfers/create` | PARTIAL (family) | **UNVERIFIED** |
| `/inventory/warehouses` | PARTIAL (family) | **UNVERIFIED** |
| `/kitchen` | PARTIAL | **UNVERIFIED** |
| `/kitchen/print-jobs` | KitchenPrintJobs | **UNVERIFIED** |
| `/kitchen/stations` | KitchenStationsList | **UNVERIFIED** |
| `/kitchen/ticket/:id` | KitchenTicketPreview deep-nav (CERT-GAP-006 fix) | **UNVERIFIED** |
| `/login` | AuthStack (not More deep-nav) | **NOT APPLICABLE WITH JUSTIFICATION** (auth shell) |
| `/logout` | AuthStack sign-out | **NOT APPLICABLE WITH JUSTIFICATION** (auth shell) |
| `/marketing` | → Promotions (web index redirect parity) | **UNVERIFIED** |
| `/marketing/coupons` | PARTIAL | **UNVERIFIED** |
| `/marketing/coupons/:id/edit` | CouponForm deep-nav | **UNVERIFIED** |
| `/marketing/coupons/create` | CouponForm deep-nav | **UNVERIFIED** |
| `/marketing/promotions` | PARTIAL | **UNVERIFIED** |
| `/marketing/promotions/:id/edit` | PromotionForm deep-nav | **UNVERIFIED** |
| `/marketing/promotions/create` | PromotionForm deep-nav | **UNVERIFIED** |
| `/my-info/admin` | AdminCommissions | **UNVERIFIED** |
| `/my-info/staff` | StaffCommissions | **UNVERIFIED** |
| `/notifications` | PARTIAL | **UNVERIFIED** |
| `/payments` | PARTIAL | **UNVERIFIED** |
| `/pos` | PARTIAL | **UNVERIFIED** |
| `/products` | PARTIAL | **UNVERIFIED** |
| `/products/:id/insights` | ProductInsights deep-nav | **UNVERIFIED** |
| `/profile` | IMPLEMENTED | **UNVERIFIED** |
| `/purchases` | PARTIAL | **UNVERIFIED** |
| `/purchases/:id` | PARTIAL (family) | **UNVERIFIED** |
| `/purchases/create` | PARTIAL (family) | **UNVERIFIED** |
| `/purchases/edit/:id` | PARTIAL (family) | **UNVERIFIED** |
| `/purchases/returns` | PARTIAL (family) | **UNVERIFIED** |
| `/purchases/returns/:id` | PARTIAL (family) | **UNVERIFIED** |
| `/purchases/returns/create` | PARTIAL (family) | **UNVERIFIED** |
| `/purchases/suppliers` | PARTIAL (family) | **UNVERIFIED** |
| `/purchases/suppliers/:id/statement` | PARTIAL (family) | **UNVERIFIED** |
| `/raw-materials` | IMPLEMENTED | **UNVERIFIED** |
| `/register-manager` | IMPLEMENTED | **UNVERIFIED** |
| `/register-reconciliation` | IMPLEMENTED | **UNVERIFIED** |
| `/register-sessions/:id` | RegisterSessionDetail deep-nav | **UNVERIFIED** |
| `/report/:id` | SupplierReport deep-nav | **UNVERIFIED** |
| `/reports` | PARTIAL | **UNVERIFIED** |
| `/reports/budget-vs-actual` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/customers/aging` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/customers/loyalty` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/customers/wallet` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/delivery` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/dining` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/dining/reservations` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/expenses` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/expenses/detail` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/financial-accounts` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/gift-cards` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/inventory/expiry` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/inventory/movements` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/inventory/raw-materials` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/inventory/stock-adjustments` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/inventory/stock-counts` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/inventory/stock-transfers` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/inventory/valuation` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/inventory/warehouse-utilization` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/legacy` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/marketing/coupons` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/marketing/promotions` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/operations/cash-drawer` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/operations/device-sync-manifest` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/operations/drawer-reconciliation` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/operations/driver-settlements` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/operations/kitchen-performance` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/operations/multi-register-rollout` | IMPLEMENTED | **UNVERIFIED** |
| `/reports/operations/offline-sync` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/overview` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/partner` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/products/variants` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/profit-loss` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/purchase-returns-by-category` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/purchase-returns-by-product` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/recipes` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales-returns-by-category` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales-returns-by-product` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales/by-category` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales/by-product` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales/category-detail` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales/dashboard` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales/hourly` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales/layaway` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales/product-detail` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales/refunds` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/sales/tax` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/saved` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/shifts` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/suppliers/aging` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/suppliers/payments` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/suppliers/requisitions` | PARTIAL (family) | **UNVERIFIED** |
| `/reports/treasury` | PARTIAL (family) | **UNVERIFIED** |
| `/sales` | PARTIAL | **UNVERIFIED** |
| `/sales-channels` | IMPLEMENTED | **UNVERIFIED** |
| `/sales/:id` | PARTIAL (family) | **UNVERIFIED** |
| `/sales/layaway` | IMPLEMENTED | **UNVERIFIED** |
| `/sales/products` | IMPLEMENTED | **UNVERIFIED** |
| `/sales/returns` | PARTIAL | **UNVERIFIED** |
| `/sales/returns/create` | PARTIAL (family) | **UNVERIFIED** |
| `/settings` | PARTIAL | **UNVERIFIED** |
| `/shifts` | PARTIAL | **UNVERIFIED** |
| `/supplier-payments` | PARTIAL | **UNVERIFIED** |
| `/suppliers` | PARTIAL | **UNVERIFIED** |
| `/vaults` | PARTIAL | **UNVERIFIED** |
| `/vaults/archive` | BLOCKED | **UNVERIFIED** |
| `/vaults/transactions` | VaultTransactions | **UNVERIFIED** |
| `/vaults/transactions/:id` | VaultTransactionDetail (dynamic?) | **UNVERIFIED** |
| `/waiter` | PARTIAL | **UNVERIFIED** |

## Independent gap flags vs prior claims

- Prior matrix contains **0 VERIFIED** rows — cannot inherit PASS.
- Deep routes previously missing from prior matrix (now mapped, still live-UNVERIFIED): `/branches/:id/registers`, upgrade/cutover, `/register-sessions/:id`, entity detail deep-links (CERT-GAP-008).
- Independent nav recount after CERT-GAP-008: **0** inventory routes resolve to `ParityModule`; `/login`+`/logout` intentionally unmapped (AuthStack).
- Report nested paths were collapsed into one PARTIAL hub row previously; each must be certified separately.
- `ParityModule` fallback remains for any unmapped deep link — not full functional parity.

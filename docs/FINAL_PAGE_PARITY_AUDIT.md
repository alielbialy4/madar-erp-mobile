# FINAL PAGE PARITY AUDIT

_Independent zero-gap re-audit — started 2026-11-10 06:34 UTC_  
_Audit branch: `audit/mobile-zero-gap-page-parity` @ `5aa12bcb`_  
_Web reference: `front/` @ `7771a489` (local Intelligence WIP present — not modified)_  
_Backend (READ ONLY): `madar-back/` @ `8fb5d22`_  
_Prior cert/parity docs: HYPOTHESES ONLY — every row starts NOT AUDITED._

Statuses: `NOT AUDITED` / `MISSING` / `PARTIAL` / `IMPLEMENTED BUT UNVERIFIED` / `VERIFIED` / `BLOCKED` / `NOT APPLICABLE — JUSTIFIED`

## Inventory method (independent)

- Parsed `front/src/Routes/**/*.tsx` path literals
- Expanded nested splat mounts (`customers`, `products`, `suppliers`, `purchases`, `sales`, `marketing`, `inventory`, `reports`, `intelligence`)
- Fixed supplier report path to `/suppliers/report/:id` (relative absolute under splat)
- Excluded `/dev/intelligence-*`, `/404`, `/500` as N/A prototypes/errors
- Sidebar `buildSidebarMenu.ts` used as cross-check (not sole source)
- Prior `docs/certification/*` and `FRONTEND_MOBILE_PARITY_MATRIX.md` treated as hypotheses only

## Quantified baseline

| Metric | Value |
|---|---|
| Applicable web routes rediscovered | **149** |
| N/A (dev/error) | **6** |
| Report nested routes | **53** |
| Rows VERIFIED | **0** |
| Rows PARTIAL | **11** (`…` + `/customers`, `/purchases*`) |
| Rows IMPLEMENTED BUT UNVERIFIED | **13** (inventory suite + products) |
| Rows NOT AUDITED | **~118** |
| Evidence-backed functional parity % | **0%** = 0 VERIFIED / 149 applicable |

## External blockers (carry-forward hypotheses to re-verify)

| ID | Note |
|---|---|
| LIVE-API | Empty `EXPO_PUBLIC_DEFAULT_TENANT_SLUG` → `tenant_not_found`; live E2E blocked until isolated tenant |
| DEVICE | simctl/adb historically unavailable — re-check this audit |
| P1-V2 | Unmerged `fix/p1-pos-v2-containment-*` — do not activate unapproved V2 pricing |

## Route matrix (seed)

| Web route | Mobile hint (nav map) | Web sources | Mobile sources | Status |
|---|---|---|---|---|
| `/` | DashboardTab | — | — | NOT AUDITED |
| `/activity-logs` | mapped `/activity-logs` | — | — | NOT AUDITED |
| `/backup` | mapped `/backup` | — | — | NOT AUDITED |
| `/barcode-print` | mapped `/barcode-print` | — | — | NOT AUDITED |
| `/branches` | mapped `/branches` | — | — | NOT AUDITED |
| `/branches/:id` | UNMAPPED — investigate | — | — | NOT AUDITED |
| `/branches/:id/multi-register-upgrade` | UNMAPPED — investigate | — | — | NOT AUDITED |
| `/branches/:id/register-cutover` | UNMAPPED — investigate | — | — | NOT AUDITED |
| `/branches/:id/registers` | UNMAPPED — investigate | — | — | NOT AUDITED |
| `/budgets` | mapped `/budgets` | — | — | NOT AUDITED |
| `/categories` | mapped `/categories` | — | — | NOT AUDITED |
| `/client-diagnostics` | mapped `/client-diagnostics` | — | — | NOT AUDITED |
| `/customers` | mapped `/customers` | `Customers/list` | `CustomersScreen` | PARTIAL |
| `/customers/:id` | mapped CustomerDetail | `CustomerProfile` | `CustomerDetailScreen` | PARTIAL |
| `/delivery` | mapped `/delivery` | `front/src/pages/Delivery/tracking/**` | `screens/delivery/DeliveryScreen.tsx`, `DeliveryDetailScreen.tsx` | PARTIAL |
| `/delivery-finance` | mapped `/delivery-finance` | — | — | NOT AUDITED |
| `/delivery-finance/alerts` | mapped `/delivery-finance/alerts` | — | — | NOT AUDITED |
| `/delivery-finance/drivers/:driverId` | mapped `/delivery-finance/drivers/:driverId` | — | — | NOT AUDITED |
| `/delivery-finance/liabilities` | mapped `/delivery-finance/liabilities` | — | — | NOT AUDITED |
| `/delivery-finance/settlements` | mapped `/delivery-finance/settlements` | — | — | NOT AUDITED |
| `/delivery-zones` | mapped `/delivery-zones` | — | — | NOT AUDITED |
| `/dining-halls` | mapped `/dining-halls` | `pages/DiningHalls` | `DiningScreen`, hall/table forms | PARTIAL |
| `/driver-settlements` | mapped `/driver-settlements` | — | — | NOT AUDITED |
| `/drivers` | mapped `/drivers` | — | — | NOT AUDITED |
| `/employees` | mapped `/employees` → Employees | `Employees/list` + Create/Update modals | `EmployeesScreen` + `EmployeeFormScreen` | PARTIAL |
| `/expenses` | mapped `/expenses` | `pages/Expenses/list` + Create/Detail/Category | `ExpensesScreen`, create/detail/categories/recurring | PARTIAL |
| `/financial-accounts` | mapped `/financial-accounts` | — | — | NOT AUDITED |
| `/gift-cards` | mapped `/gift-cards` | `pages/GiftCards/list` | `GiftCardsScreen` + `GiftCardDetailScreen` | PARTIAL |
| `/hardware-settings` | mapped `/hardware-settings` | — | — | NOT AUDITED |
| `/import-export` | mapped `/import-export` | — | — | NOT AUDITED |
| `/intelligence` | mapped `/intelligence` | — | — | NOT AUDITED |
| `/intelligence/targets` | mapped `/intelligence/targets` | — | — | NOT AUDITED |
| `/inventory` | mapped `/inventory` | `InventoryPage` | `InventoryScreen` hub | IMPLEMENTED BUT UNVERIFIED |
| `/inventory/adjustments` | mapped `/inventory/adjustments` | `StockAdjustments` | `StockAdjustmentsListScreen` + detail post | IMPLEMENTED BUT UNVERIFIED |
| `/inventory/adjustments/create` | mapped `/inventory/adjustments/create` | `CreateAdjustment` | `StockAdjustmentScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/inventory/balances` | mapped `/inventory/balances` | `Balances` | `InventoryList` preset balances | IMPLEMENTED BUT UNVERIFIED |
| `/inventory/movements` | mapped `/inventory/movements` | `Movements` | `InventoryList` preset movements + detail | IMPLEMENTED BUT UNVERIFIED |
| `/inventory/reorder-rules` | mapped `/inventory/reorder-rules` | `ReorderRules` | `ReorderRulesList` + form | IMPLEMENTED BUT UNVERIFIED |
| `/inventory/requisitions` | mapped `/inventory/requisitions` | `Requisitions` | list/create/detail status machine | IMPLEMENTED BUT UNVERIFIED |
| `/inventory/stock-counts` | mapped `/inventory/stock-counts` | `StockCounts` | list/create/detail + post | IMPLEMENTED BUT UNVERIFIED |
| `/inventory/transfers` | mapped `/inventory/transfers` | `StockTransfers` | list + detail complete | IMPLEMENTED BUT UNVERIFIED |
| `/inventory/transfers/create` | mapped `/inventory/transfers/create` | `CreateTransfer` | `StockTransferScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/inventory/warehouses` | mapped `/inventory/warehouses` | `Warehouses` | list/form/detail | IMPLEMENTED BUT UNVERIFIED |
| `/kitchen` | mapped `/kitchen` | `pages/Kitchen/KitchenDisplay` | `KitchenScreen`, `KitchenOrderScreen` | PARTIAL |
| `/kitchen/print-jobs` | mapped `/kitchen/print-jobs` | `KitchenPrintJobs` | `KitchenPrintJobsScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/kitchen/stations` | mapped `/kitchen/stations` | `KitchenStations` | `KitchenStationsListScreen` + form | IMPLEMENTED BUT UNVERIFIED |
| `/kitchen/ticket/:id` | mapped ticket preview | `KitchenTicketPrint` | `KitchenTicketPreviewScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/login` | AuthStack (intentional) | — | — | NOT AUDITED |
| `/logout` | AuthStack (intentional) | — | — | NOT AUDITED |
| `/marketing` | mapped → Promotions | web index → promotions | `PromotionsScreen` | PARTIAL |
| `/marketing/coupons` | mapped `/marketing/coupons` | `Coupons/CouponsList` | `CouponsScreen` | PARTIAL |
| `/marketing/coupons/:id/edit` | mapped CouponForm | `Coupons/CouponForm` | `CouponFormScreen` | PARTIAL |
| `/marketing/coupons/create` | mapped CouponForm | `Coupons/CouponForm` | `CouponFormScreen` | PARTIAL |
| `/marketing/promotions` | mapped `/marketing/promotions` | `Marketing/Promotions/PromotionList` | `PromotionsScreen` | PARTIAL |
| `/marketing/promotions/:id/edit` | mapped PromotionForm | `CreatePromotion` edit | `PromotionFormScreen` | PARTIAL |
| `/marketing/promotions/create` | mapped PromotionForm | `CreatePromotion` | `PromotionFormScreen` | PARTIAL |
| `/my-info/admin` | mapped `/my-info/admin` | — | — | NOT AUDITED |
| `/my-info/staff` | mapped `/my-info/staff` | — | — | NOT AUDITED |
| `/notifications` | mapped `/notifications` | — | — | NOT AUDITED |
| `/payments` | mapped `/payments` | — | — | NOT AUDITED |
| `/pos` | mapped `/pos` | `front/src/pages/POS/**` | `madar-erp-mobile/src/screens/pos/**`, `store/posStore.ts` | PARTIAL |
| `/products` | mapped `/products` | `Products/list` + create/update modals | `ProductsScreen` + `ProductFormScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/products/:id/insights` | mapped ProductInsights | `ProductInsights` | `ProductInsightsScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/profile` | mapped `/profile` | — | — | NOT AUDITED |
| `/purchases` | mapped `/purchases` | `Purchases/list` | `PurchasesScreen` | PARTIAL |
| `/purchases/:id` | mapped PurchaseDetail | `PurchaseDetails` | `PurchaseDetailScreen` | PARTIAL |
| `/purchases/create` | mapped CreatePurchase | `PurchaseForm` | `CreatePurchaseScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/purchases/edit/:id` | mapped EditPurchase | `PurchaseForm` edit | `EditPurchaseScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/purchases/returns` | mapped list | returns list | `PurchaseReturnsListScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/purchases/returns/:id` | mapped detail | return details | `PurchaseReturnDetailScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/purchases/returns/create` | mapped CreatePurchaseReturn | return form + purchase picker | `CreatePurchaseReturnScreen` | PARTIAL |
| `/purchases/suppliers` | mapped Suppliers | supplier list | `SuppliersScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/purchases/suppliers/:id/statement` | mapped statement | supplier statement | `SupplierStatementScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/raw-materials` | mapped `/raw-materials` | — | — | NOT AUDITED |
| `/register-manager` | mapped `/register-manager` | — | — | NOT AUDITED |
| `/register-reconciliation` | mapped `/register-reconciliation` | — | — | NOT AUDITED |
| `/register-sessions/:id` | UNMAPPED — investigate | — | — | NOT AUDITED |
| `/reports` | mapped `/reports` | — | — | NOT AUDITED |
| `/reports/budget-vs-actual` | mapped `/reports/budget-vs-actual` | — | — | NOT AUDITED |
| `/reports/customers/aging` | mapped `/reports/customers/aging` | — | — | NOT AUDITED |
| `/reports/customers/loyalty` | mapped `/reports/customers/loyalty` | — | — | NOT AUDITED |
| `/reports/customers/wallet` | mapped `/reports/customers/wallet` | — | — | NOT AUDITED |
| `/reports/delivery` | mapped `/reports/delivery` | — | — | NOT AUDITED |
| `/reports/dining` | mapped `/reports/dining` | — | — | NOT AUDITED |
| `/reports/dining/reservations` | mapped `/reports/dining/reservations` | — | — | NOT AUDITED |
| `/reports/expenses` | mapped `/reports/expenses` | — | — | NOT AUDITED |
| `/reports/expenses/detail` | mapped `/reports/expenses/detail` | — | — | NOT AUDITED |
| `/reports/financial-accounts` | mapped `/reports/financial-accounts` | — | — | NOT AUDITED |
| `/reports/gift-cards` | mapped `/reports/gift-cards` | — | — | NOT AUDITED |
| `/reports/inventory/expiry` | mapped `/reports/inventory/expiry` | — | — | NOT AUDITED |
| `/reports/inventory/movements` | mapped `/reports/inventory/movements` | — | — | NOT AUDITED |
| `/reports/inventory/raw-materials` | mapped `/reports/inventory/raw-materials` | — | — | NOT AUDITED |
| `/reports/inventory/stock-adjustments` | mapped `/reports/inventory/stock-adjustments` | — | — | NOT AUDITED |
| `/reports/inventory/stock-counts` | mapped `/reports/inventory/stock-counts` | — | — | NOT AUDITED |
| `/reports/inventory/stock-transfers` | mapped `/reports/inventory/stock-transfers` | — | — | NOT AUDITED |
| `/reports/inventory/valuation` | mapped `/reports/inventory/valuation` | — | — | NOT AUDITED |
| `/reports/inventory/warehouse-utilization` | mapped `/reports/inventory/warehouse-utilization` | — | — | NOT AUDITED |
| `/reports/legacy` | mapped `/reports/legacy` | — | — | NOT AUDITED |
| `/reports/marketing/coupons` | mapped `/reports/marketing/coupons` | — | — | NOT AUDITED |
| `/reports/marketing/promotions` | mapped `/reports/marketing/promotions` | — | — | NOT AUDITED |
| `/reports/operations/cash-drawer` | mapped `/reports/operations/cash-drawer` | — | — | NOT AUDITED |
| `/reports/operations/device-sync-manifest` | mapped `/reports/operations/device-sync-manifest` | — | — | NOT AUDITED |
| `/reports/operations/drawer-reconciliation` | mapped `/reports/operations/drawer-reconciliation` | — | — | NOT AUDITED |
| `/reports/operations/driver-settlements` | mapped `/reports/operations/driver-settlements` | — | — | NOT AUDITED |
| `/reports/operations/kitchen-performance` | mapped `/reports/operations/kitchen-performance` | — | — | NOT AUDITED |
| `/reports/operations/multi-register-rollout` | mapped `/reports/operations/multi-register-rollout` | — | — | NOT AUDITED |
| `/reports/operations/offline-sync` | mapped `/reports/operations/offline-sync` | — | — | NOT AUDITED |
| `/reports/overview` | mapped `/reports/overview` | — | — | NOT AUDITED |
| `/reports/partner` | mapped `/reports/partner` | — | — | NOT AUDITED |
| `/reports/products/variants` | mapped `/reports/products/variants` | — | — | NOT AUDITED |
| `/reports/profit-loss` | mapped `/reports/profit-loss` | — | — | NOT AUDITED |
| `/reports/purchase-returns-by-category` | mapped `/reports/purchase-returns-by-category` | — | — | NOT AUDITED |
| `/reports/purchase-returns-by-product` | mapped `/reports/purchase-returns-by-product` | — | — | NOT AUDITED |
| `/reports/recipes` | mapped `/reports/recipes` | — | — | NOT AUDITED |
| `/reports/sales-returns-by-category` | mapped `/reports/sales-returns-by-category` | — | — | NOT AUDITED |
| `/reports/sales-returns-by-product` | mapped `/reports/sales-returns-by-product` | — | — | NOT AUDITED |
| `/reports/sales/by-category` | mapped `/reports/sales/by-category` | — | — | NOT AUDITED |
| `/reports/sales/by-product` | mapped `/reports/sales/by-product` | — | — | NOT AUDITED |
| `/reports/sales/category-detail` | mapped `/reports/sales/category-detail` | — | — | NOT AUDITED |
| `/reports/sales/dashboard` | mapped `/reports/sales/dashboard` | — | — | NOT AUDITED |
| `/reports/sales/hourly` | mapped `/reports/sales/hourly` | — | — | NOT AUDITED |
| `/reports/sales/layaway` | mapped `/reports/sales/layaway` | — | — | NOT AUDITED |
| `/reports/sales/product-detail` | mapped `/reports/sales/product-detail` | — | — | NOT AUDITED |
| `/reports/sales/refunds` | mapped `/reports/sales/refunds` | — | — | NOT AUDITED |
| `/reports/sales/tax` | mapped `/reports/sales/tax` | — | — | NOT AUDITED |
| `/reports/saved` | mapped `/reports/saved` | — | — | NOT AUDITED |
| `/reports/shifts` | mapped `/reports/shifts` | — | — | NOT AUDITED |
| `/reports/suppliers/aging` | mapped `/reports/suppliers/aging` | — | — | NOT AUDITED |
| `/reports/suppliers/payments` | mapped `/reports/suppliers/payments` | — | — | NOT AUDITED |
| `/reports/suppliers/requisitions` | mapped `/reports/suppliers/requisitions` | — | — | NOT AUDITED |
| `/reports/treasury` | mapped `/reports/treasury` | — | — | NOT AUDITED |
| `/sales` | mapped `/sales` | `front/src/pages/Sales/list` | `screens/sales/SalesScreen.tsx`, `SaleDetailScreen.tsx` | PARTIAL |
| `/sales-channels` | mapped `/sales-channels` | `pages/SalesChannels` | `SalesChannelsScreen` V1 settings | PARTIAL |
| `/sales/:id` | UNMAPPED — investigate | — | — | NOT AUDITED |
| `/sales/layaway` | mapped `/sales/layaway` | — | — | NOT AUDITED |
| `/sales/products` | mapped `/sales/products` | — | — | NOT AUDITED |
| `/sales/returns` | mapped `/sales/returns` → Refunds | `Sales/Returns/list` | `screens/refunds/RefundsScreen.tsx` | PARTIAL |
| `/sales/returns/create` | maps to Refunds; create via SaleDetail | `Sales/Returns/form` | `PartialRefundScreen` + full refund on detail | PARTIAL |
| `/settings` | mapped `/settings` | — | — | NOT AUDITED |
| `/shifts` | mapped `/shifts` | `pages/POS/components/OpenShiftModal`, `CloseShiftModal`, vaults ShiftManagement | `ShiftScreen`, `OpenShiftSheet`, `CloseShiftSheet` | PARTIAL |
| `/supplier-payments` | mapped `/supplier-payments` | — | — | NOT AUDITED |
| `/suppliers` | mapped `/suppliers` | suppliers list | `SuppliersScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/suppliers/` | alias of `/suppliers` | — | `SuppliersScreen` | NOT APPLICABLE — JUSTIFIED |
| `/suppliers/report/:id` | mapped SupplierReport | SupplierReport | `SupplierReport` screen | IMPLEMENTED BUT UNVERIFIED |
| `/vaults` | mapped `/vaults` | `pages/Vaults` | `VaultsScreen` deposit/withdraw/transfer | PARTIAL |
| `/vaults/archive` | mapped `/vaults/archive` → FinancialAccounts | archive retired on web | FinancialAccounts | NOT APPLICABLE — JUSTIFIED |
| `/vaults/transactions` | mapped `/vaults/transactions` | `VaultTransactions` | `VaultTransactionsScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/vaults/transactions/:id` | mapped detail | `VaultTransactionDetails` | `VaultTransactionDetailScreen` | IMPLEMENTED BUT UNVERIFIED |
| `/waiter` | mapped `/waiter` | `pages/Waiter/WaiterPOS` | `WaiterPosScreen` + settle sheet | PARTIAL |

## Deep-audit log

_Entries appended as pages are opened, compared, fixed, and evidenced._

### `/pos` — PARTIAL (2026-11-10)

**Web sources:** `front/src/pages/POS/**` (PaymentModal, DeliveryCheckoutPanel, useCartPayment, paymentAvailability, deliveryCheckout types)  
**Mobile sources:** `src/screens/pos/POSScreen.tsx`, `PosPaymentModal.tsx`, `PosPaymentDeliverySection.tsx`, `store/posStore.ts`, `utils/posDeliveryFee.ts`, `utils/paymentAvailability.ts`  
**APIs:** POS sale create/sync (`delivery_fee`, `delivery_collection_method`, `delivery_contract_version`, payment_type credit for driver COD)

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | Delivery fee was zone-read-only; web allows cashier editable fee | Financial (wrong fee / no override audit path) | **FIXED** — editable fee + `resolvePosDeliveryFee`; zone change reseeds fee |
| 2 | Saved address did not apply `delivery_zone_id` / fee | Wrong zone/fee | **FIXED** — address select stamps zone+fee; `CustomerAddress.delivery_zone_id` typed |
| 3 | Missing `delivery_collection_method` (cashier vs driver) | COD misclassification / wrong paid | **FIXED** — UI + payload stamp; default `driver` matches web |
| 4 | Driver COD did not force credit/paid=0 or hide cashier methods | Financial integrity | **FIXED** — `resolveDeliveryCollectionPayment`, `driverCod` empties methods, COD banner |
| 5 | Live API + device E2E | Cannot VERIFIED | **BLOCKED** — empty tenant slug; no adb/sim |
| 6 | Full button/action inventory of hold carts, kitchen, multi-register, sales channels, promotions | Remaining | **IN PROGRESS** — prior cert code treated as hypothesis only |
| 7 | Optional `delivery_fee_override_reason` text field | Web UI clears reason on edit; backend can stamp actor without reason | Deferred — not required for current cashier policy |
| 8 | Platform-managed sales-channel delivery still used restaurant fee/COD draft | Wrong fee + COD when channel owns delivery | **FIXED** — `isPlatformManagedDelivery` + zero fee / skip draft when `delivery_responsibility !== 'restaurant'` |
| 9 | Zone not required when catalog has zones | Incomplete delivery / backend reject | **FIXED** — `isDeliveryZoneRequirementMet` blocks checkout without zone when zones exist |
| 10 | Barcode scan Enter / scan button was no-op (filter-only search) | Ops friction / missed wedge scan | **FIXED** — `findProductByScan` + `onSubmitEditing` / scan button add-to-cart (camera hardware still UNVERIFIED) |
| 11 | `POS_HOLD_CARTS_ENABLED=false` hid HoldCartModal parity | Missing save/restore carts | **FIXED** — flag enabled; channel Direct-only guard retained |
| 12 | No cart-panel kitchen **reprint** (web RefreshCw) | Ops cannot reprint dine-in/pending tickets from cart | **FIXED** — `onReprintKitchen` via server dine-in reprint + pending takeaway reprint |

**Tests executed:** `posDeliveryFee.spec.ts`, `posBarcodeScan.spec.ts`, `posFeatures.spec.ts`, `paymentAvailability.spec.ts`, `salePayloadContracts.spec.ts`, `tsc --noEmit`  
**Screenshots / device:** none (BLOCKED — empty tenant slug; Android assemble missing expo.modules.font/securestore on classpath)  
**Final status:** **PARTIAL** — not VERIFIED until live checkout + remaining POS action audit

### `/delivery` — PARTIAL (2026-11-10)

**Web sources:** `DeliveryTrackingPage`, `DeliveryListView`, `DeliveryDetailDrawer`, `CollectAmountDialog`, `deliveryStatusConfig`, `deliveryWorkflow`  
**Mobile sources:** `DeliveryScreen`, `DeliveryDetailScreen`, `utils/deliveryStatus`, `utils/deliveryCodCollect`  
**APIs:** `GET /deliveries/tracking`, `GET /deliveries/:id`, `POST .../assign`, `PATCH .../status` (+ COD fields)

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | Next-status map forced linear picked_up→in_transit; web/backend allow deliver/fail from assigned/picked_up | Ops workflow | **FIXED** — `DELIVERY_NEXT_STATUS` aligned to backend `canTransitionTo` + web map |
| 2 | COD collect missing driver-net mistake guard + explicit partial confirmation | Financial COD mis-post | **FIXED** — `validateDeliveryCodCollect` + UI checkbox/handover preview |
| 3 | List missing collection_method / collection_status / unassigned filters | Ops filtering | **FIXED** — query params + filters on `DeliveryScreen` |
| 4 | History missing cancelled | Coverage | **FIXED** |
| 5 | Live poll (~25s) / offline cache | Freshness | Remaining — pull-to-refresh only |
| 6 | Board/KPI lane UX | Visual | N/A mobile list adaptation |

**Tests:** `deliveryCodCollect.spec.ts`, `deliveryStatus.spec.ts`, `tsc --noEmit`  
**Final status:** **PARTIAL**

### `/sales` — PARTIAL (2026-11-10)

**Web:** `pages/Sales/list`, `details`, Returns form  
**Mobile:** `SalesScreen`, `SaleDetailScreen`, `PartialRefundScreen`, `RefundsScreen`  
**APIs:** `GET /sales`, sale detail/timeline, `POST /pos/sales/:id/refund`, partial-refund + preview

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | Sales list lacked status/payment/order/date filters | Ops can't find invoices | **FIXED** — `buildSalesListParams` + filters UI |
| 2 | Partial refund path exists with preview/register/source | — | Present (prior); not live-verified |
| 3 | Full refund was client_uuid-only (no source/register picker) | Financial UX | **FIXED** — `FullRefundSheet` mirrors web `useFullRefund` (original / drawer / alternative + driver-cash block) |
| 4 | `/sales/returns/create` maps to Refunds list only | Entry UX | Documented — create via sale detail; empty CTA → SalesTab |
| 5 | Advanced filters (customer/user/shift/branch global) | Ops | Remaining |
| 6 | Live/device refund posting | Financial | UNVERIFIED — tenant/device BLOCKED |

**Tests:** `salesListFilters.spec.ts`, `fullRefundContract.spec.ts`, `tsc --noEmit`  
**Final status:** **PARTIAL** (source picker implemented; live refund UNVERIFIED)

### `/expenses` — PARTIAL (2026-11-10)

**Web:** `pages/Expenses/list`, `CreateModal`, `ExpenseDetailModal`, `CategoryManager`  
**Mobile:** `ExpensesScreen`, `ExpenseCreateScreen`, `ExpenseDetailScreen`, `ExpenseCategoriesScreen`, `RecurringExpensesScreen`  
**APIs:** `GET/POST /expenses`, pay/cancel/reverse payment, categories, recurring-expenses

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | List missing vault/shift/user filters vs web | Ops filtering | **FIXED** — `buildExpenseListParams` + filter sheet options |
| 2 | Create: drawer/vault/split/register session/client_uuid | Financial | Present (prior); not live-verified |
| 3 | Detail: pay + cancel + reverse payment | Financial | Present (mobile reverse ahead of web UI); live UNVERIFIED |
| 4 | Offline durable create queue (web) | Offline ops | Remaining — mobile blocks offline create |
| 5 | Recurring expenses screen | Ops | Present on mobile; no dedicated web sidebar route (API-backed) |
| 6 | Live/device expense posting | Financial | UNVERIFIED — tenant/device BLOCKED |

**Tests:** `expenseListFilters.spec.ts`, `expenseFinancials.spec.ts`, `tsc --noEmit`  
**Final status:** **PARTIAL**

### `/dining-halls` — PARTIAL (2026-11-10)

**Web:** `pages/DiningHalls` (halls CRUD, tables CRUD, status/release, reservations tab)  
**Mobile:** `DiningScreen`, `DiningHallFormScreen`, `DiningTableFormScreen`, Waiter/TableOrder  
**APIs:** `/branches/:id/dining-halls`, `/dining-halls/:id/tables`, `/tables/:id`, POS table ops

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | No mobile table create/update UI (hall-only form) | Ops cannot provision tables | **FIXED** — `DiningTableFormScreen` + API create/update |
| 2 | Hall list edit/add-table entry points | Ops | **FIXED** — per-hall manage actions + long-press edit |
| 3 | Table reservations management tab | Ops reservations | Remaining — report route exists; manage panel not ported |
| 4 | Floor DnD layout / closed-status legend | UX | Remaining / mobile grid adaptation |
| 5 | Live/device table ops | Ops | UNVERIFIED — tenant/device BLOCKED |

**Tests:** `diningTableManageContract.spec.ts`, `tsc --noEmit`  
**Final status:** **PARTIAL**

### `/kitchen` — PARTIAL (2026-11-10)

**Web:** `KitchenDisplay` (5s poll, lanes, bulk, sound, item reroute, served board)  
**Mobile:** `KitchenScreen`, `KitchenOrderScreen`, `KitchenItemRerouteSheet`  
**APIs:** `/kitchen/orders*`, bulk-status, item status, item station reroute

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | No auto-poll on mobile KDS list | Stale tickets | **FIXED** — 5s poll while focused |
| 2 | No bulk pending→preparing / preparing→ready | Ops throughput | **FIXED** — bulk actions |
| 3 | No item station reroute UI | Kitchen routing | **FIXED** — long-press + `KitchenItemRerouteSheet` |
| 4 | Sound alerts / density / fullscreen kiosk | UX | Remaining mobile adaptation |
| 5 | Live/device KDS | Ops | UNVERIFIED — BLOCKED |

**Tests:** `kitchenKdsParityContract.spec.ts`, `kitchenWorkflow.spec.ts`, `tsc --noEmit`  
**Final status:** **PARTIAL**

### `/waiter` — PARTIAL (2026-11-10)

**Web:** `WaiterPOS` + `WaiterSettleDialog` (payment sources / credit)  
**Mobile:** `WaiterPosScreen`, tables grid, order sheets, `WaiterSettleSheet`  
**APIs:** `/waiter/tables`, orders create/add/settle

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | Settle was cash-only ConfirmDialog (no payment_lines) | Financial mis-post | **FIXED** — `WaiterSettleSheet` with sources + credit |
| 2 | Tables poll / merge-transfer / kitchen reprint | Ops | Present (prior); not live-verified |
| 3 | Live settle posting | Financial | UNVERIFIED — BLOCKED |

**Tests:** `waiterSettleContract.spec.ts`, `cashTender.spec.ts`, `tsc --noEmit`  
**Final status:** **PARTIAL**

### Inventory suite — IMPLEMENTED BUT UNVERIFIED (2026-11-10)

**Web routes:** `/inventory` + balances/warehouses/movements/reorder-rules/requisitions/stock-counts/transfers(+create)/adjustments(+create)  
**Mobile:** hub + list/create/detail screens; APIs for post/complete/status  
**Audit method:** route map + source presence of create/post/complete/status actions (no live warehouse writes)

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | All 11 web inventory routes mapped with screens | Coverage | Present |
| 2 | Transfer complete / adjustment post / stock-count post / requisition status | Inventory integrity | Present in code; live UNVERIFIED |
| 3 | Device/tenant posting of inventory docs | Integrity | BLOCKED |

**Tests:** `inventoryRouteParityContract.spec.ts`, prior `stockCountQuantity.spec.ts`, `tsc --noEmit`  
**Final status:** **IMPLEMENTED BUT UNVERIFIED** (not VERIFIED)

### `/vaults` — PARTIAL (2026-11-10)

**Web:** vault deposit/withdraw require `classification` + `idempotency_key`; transfer endpoint  
**Mobile:** `VaultsScreen` + `vaultsAPI`

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | Mobile posted deposit/withdraw without classification/idempotency | Financial rejection / duplicates | **FIXED** — typed API + classification UI + UUID key |
| 2 | No vault-to-vault transfer | Ops | **FIXED** — transfer action |
| 3 | Live vault posting | Financial | UNVERIFIED — BLOCKED |

**Tests:** `vaultMovementContract.spec.ts`, `tsc --noEmit`  
**Final status:** **PARTIAL**

### `/customers` + `/customers/:id` — PARTIAL (2026-11-10)

**Web:** list + profile with wallet PaymentSourceSelector (`financial_account_id` + `client_uuid`), debt, loyalty, addresses  
**Mobile:** `CustomersScreen`, `CustomerDetailScreen`

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | Wallet deposit/withdraw omitted required `financial_account_id` / `client_uuid` | Financial rejection / silent mis-post | **FIXED** — payment source picker + UUID + drawer session |
| 2 | Create/edit/addresses/debt/loyalty present | Ops | Present (prior); live UNVERIFIED |
| 3 | Multi-phone CRUD (web phones API) | Ops | Remaining |
| 4 | Live wallet/debt posting | Financial | UNVERIFIED — BLOCKED |

**Tests:** `customerWalletContract.spec.ts`, `walletWithdrawal.spec.ts`, `tsc --noEmit`  
**Final status:** **PARTIAL**

### Products suite — IMPLEMENTED BUT UNVERIFIED (2026-11-10)

**Web:** `/products`, `/products/:id/insights` (+ modal create/update with barcodes/units/options/recipes)  
**Mobile:** products stack form/detail/insights/modifiers/recipe/barcode-print  
**Audit method:** nav map + `useProductForm` payload fields + insights API presence

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | List/create/update/insights mapped | Coverage | Present |
| 2 | Form stamps barcodes/units/option_groups/inventory_mode | Catalog integrity | Present in `useProductForm` |
| 3 | Live create/update/insights | Catalog | UNVERIFIED — BLOCKED |

**Tests:** `productsRouteParityContract.spec.ts`, `tsc --noEmit`  
**Final status:** **IMPLEMENTED BUT UNVERIFIED**

### Purchases suite — PARTIAL (2026-11-10)

**Web:** purchases CRUD + payments with `client_uuid`, returns create with purchase picker, suppliers/statement  
**Mobile:** purchases/returns/suppliers screens

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | Detail payment omitted `client_uuid` | Duplicate/mis-post risk | **FIXED** — UUID stamped on addPayment |
| 2 | `/purchases/returns/create` landed on list only | Entry UX | **FIXED** — maps to create + purchase picker |
| 3 | Create purchase already stamps client_uuid + financial account | Financial | Present (prior) |
| 4 | Live purchase/return posting | Financial | UNVERIFIED — BLOCKED |

**Tests:** `purchasePaymentContract.spec.ts`, `tsc --noEmit`  
**Final status:** **PARTIAL**

### `/shifts` — PARTIAL (2026-11-10)

**Web:** `OpenShiftModal` (retained_in_drawer / internal_transfer / zero + source FA + reference + for_user_id + print_sequence_start), `CloseShiftModal` (preview, actual_cash, deposit_amount, vault_settlement_direction deposit, open-next with `opening_cash_source: 'manual'`)  
**Mobile:** `ShiftScreen`, `OpenShiftSheet`, `CloseShiftSheet`  
**APIs:** `POST /shifts/open`, `GET /shifts/{id}/preview-close`, `POST /shifts/{id}/close`, summary/print

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | Open omitted `opening_cash_source` / transfer source / reference (backend defaulted to `manual` only) | Wrong float provenance / blocked transfer opens | **FIXED** — source chips + FA picker + `buildShiftOpenPayload` |
| 2 | Open-next after close omitted `opening_cash_source: 'manual'` | Contract drift vs web | **FIXED** — `buildOpenNextShiftPayload` |
| 3 | Close deposit path already mirrors web deposit-only settlement | Financial | Present (prior) |
| 4 | Live open/close posting + device | Financial | UNVERIFIED — BLOCKED (empty tenant / no device) |
| 5 | Register-manager nested flows | Ops | Separate route — still shallow |

**Tests:** `shiftOpenPayload.spec.ts` (tsx EXIT:0), `tsc --noEmit`  
**Final status:** **PARTIAL**
**Commit:** `bdc94e32`

### Marketing suite — PARTIAL (2026-11-10)

**Web:** promotions CRUD+delete, coupons CRUD+delete with usage/date windows, gift cards create (expires/notes) + cancel + status filters  
**Mobile:** `PromotionsScreen`/`PromotionFormScreen`, `CouponsScreen`/`CouponFormScreen`, `GiftCardsScreen`/`GiftCardDetailScreen`

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | Coupon form omitted description, max_uses, max_uses_per_customer, starts_at, expires_at | Wrong coupon economics / unlimited use | **FIXED** — `buildCouponFormPayload` + form fields + delete |
| 2 | Gift card create omitted expires_at / notes; no status filter | Ops / expiry control | **FIXED** — create fields + status chips |
| 3 | Promotion delete missing on form | Ops | **FIXED** — delete confirm on form |
| 4 | Product/category scope picker still read-only on mobile | Scope editing limited | Remaining — legacy complex scopes require web |
| 5 | Live create/update/cancel + POS redeem | Financial/ops | UNVERIFIED — BLOCKED |

**Tests:** `couponFormPayload.spec.ts` (tsx EXIT:0), `tsc --noEmit`  
**Final status:** **PARTIAL**
**Commit:** `384fa695`

### Employees / HR suite — PARTIAL (2026-11-10)

**Web:** staff CRUD via `/mcp/employees` (salary/commission/shift rules), attendance, adjustments, payroll pay with FA + idempotency, access/roles tabs  
**Mobile:** was routing staff → settings `Users` only; attendance/payroll/adjustments already present

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | `/employees` opened Users (login accounts) instead of HR staff profiles | Payroll/attendance profiles missing | **FIXED** — `EmployeesScreen`/`EmployeeFormScreen` + `/mcp/employees` API; access tab still Users |
| 2 | Salary/commission/late/absence fields absent on mobile | Wrong payroll economics | **FIXED** — create/update payload mirrors web CreateModal |
| 3 | Attendance/payroll/adjustments screens | Financial | Present (prior); live UNVERIFIED |
| 4 | Live employee CRUD + payroll pay | Financial | UNVERIFIED — BLOCKED |

**Tests:** `employeeFormPayload.spec.ts`, `employeesRouteParityContract.spec.ts`, `tsc --noEmit`  
**Final status:** **PARTIAL**
**Commit:** `4f00e5c0`

### `/sales-channels` — PARTIAL (2026-11-10)

**Web:** V1 channel create + per-branch settings (markup/rounding/external ref/delivery responsibility) + product exact prices; multi-branch only in global view  
**Mobile:** branch-scoped `SalesChannelsScreen` (forces active branch — intentional mobile constraint)

| # | Finding | Risk | Status |
|---|---|---|---|
| 1 | Product exact price used raw product id field only | Ops / wrong product | **FIXED** — product select from `/products` list |
| 2 | V1 settings CRUD present; no V2 pricing | Pricing integrity | Present — V2 not activated |
| 3 | Multi-branch simultaneous edit (web global) | Ops | Deferred — mobile requires branch context |
| 4 | Live settings save | Pricing | UNVERIFIED — BLOCKED |

**Final status:** **PARTIAL**

### Resume checkpoint

Next unaudited clusters: `/reports/*` (~40+), `/settings` + branches, `/intelligence`, layaway, payments ledger. Live device still BLOCKED.


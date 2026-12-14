# FRONTEND ↔ MOBILE PARITY MATRIX

_Generated: 2026-11-10 04:37 UTC_

Source of truth: `front/`. Target: `madar-erp-mobile/`. Backend: `madar-back/` (read-only).

Statuses: `MISSING` / `PARTIAL` / `IMPLEMENTED` / `VERIFIED` / `BLOCKED`.
Never mark `VERIFIED` without executable evidence (typecheck/tests/runtime).

| Capability | Web source | API dependencies | Mobile implementation | Missing behavior | Status | Verification evidence |
|---|---|---|---|---|---|---|
| Auth / Login | `/login` | `POST /auth/login` | `auth/LoginScreen` | — | **IMPLEMENTED** | Screen + secure session storage present |
| Auth / Logout | `/logout` | `POST /auth/logout` | `Auth store clear` | — | **IMPLEMENTED** | Existing session teardown |
| Dashboard | `/` | `GET /dashboard/*` | `dashboard/DashboardScreen` | See note / deepen CRUD & edge cases | **PARTIAL** | Branch/global/cashier views exist; widgets vs web still expanding |
| Profile | `/profile` | `GET /auth/me` | `settings/ProfileScreen` | — | **IMPLEMENTED** | Mapped in nav this batch |
| Admin/Staff info | `/my-info/*` | `/mcp/commissions*`, `/employee/commissions*` | `employees/AdminCommissionsScreen`, `StaffCommissionsScreen` | Chart polish vs web | **IMPLEMENTED** | Commission list/history screens + profile shortcuts |
| POS | `/pos` | `/pos/* + sync` | `pos/POSScreen` | Pending-takeaway settle/kitchen/offline journal; promotion UX depth | **PARTIAL** | Channel gates; catalog channel prices; pending takeaway create/list/open/cancel (online) |
| Waiter | `/waiter` | `/waiter/*` | `dining/WaiterPosScreen` | See note / deepen CRUD & edge cases | **PARTIAL** | Present; compare table/order edge cases |
| Sales list/detail | `/sales` | `/sales` | `sales/*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+detail+refunds+layaway exist |
| Sales by product | `/sales/products` | `/sales/products` | `sales/SalesByProductScreen` | — | **IMPLEMENTED** | Nav mapped |
| Layaway | `/sales/layaway` | `/layaway` | `sales/LayawayScreen` | — | **IMPLEMENTED** | Nav mapped |
| Sales returns | `/sales/returns` | `/refunds` | `refunds/*` | See note / deepen CRUD & edge cases | **PARTIAL** | List + partial refund |
| Customers | `/customers` | `/customers` | `customers/*` | Delivery-zone linked address fields polish | **PARTIAL** | List+detail+wallet+debt+loyalty+address add/default/delete |
| Purchases CRUD | `/purchases` | `/purchases` | `purchases/*` | Deeper line/unit/supplier picker parity | **PARTIAL** | List status/payment/warehouse/return filters; create/edit/detail/returns |
| Suppliers | `/suppliers` | `/suppliers` | `suppliers/*` | See note / deepen CRUD & edge cases | **PARTIAL** | List/detail/report/statement/payments |
| Products | `/products` | `/products` | `products/*` | See note / deepen CRUD & edge cases | **PARTIAL** | List/detail/form/insights/categories |
| Raw materials | `/raw-materials` | `/products?scope` | `ProductsHome scope` | — | **IMPLEMENTED** | Nav mapped |
| Categories | `/categories` | `/categories` | `products/Categories*` | See note / deepen CRUD & edge cases | **PARTIAL** | List/detail/form/reorder |
| Inventory hub | `/inventory` | `/inventory` | `inventory/*` | See note / deepen CRUD & edge cases | **PARTIAL** | Balances/warehouses/movements/rules/reqs/counts/transfers/adjustments |
| Delivery ops | `/delivery` | `/deliveries` | `delivery/*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+detail |
| Drivers | `/drivers` | `/drivers` | `delivery/Drivers*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+form |
| Delivery zones | `/delivery-zones` | `/delivery-zones` | `delivery/DeliveryZones*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+form |
| Dining halls | `/dining-halls` | `/dining` | `dining/*` | See note / deepen CRUD & edge cases | **PARTIAL** | Halls/tables/orders |
| Kitchen | `/kitchen` | `/kitchen` | `kitchen/*` | See note / deepen CRUD & edge cases | **PARTIAL** | Board/orders/stations/print jobs |
| Expenses | `/expenses` | `/expenses` | `expenses/*` | See note / deepen CRUD & edge cases | **PARTIAL** | List/create/detail/categories/recurring |
| Budgets | `/budgets` | `/budgets` | `settings/Budgets*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+form |
| Shifts | `/shifts` | `/shifts` | `vaults/ShiftScreen` | See note / deepen CRUD & edge cases | **PARTIAL** | Open/close + register manager wired this batch |
| Register manager | `/register-manager` | `/shifts/:id/register-manager-dashboard` | `shifts/RegisterManager*` | — | **IMPLEMENTED** | Screens existed; registered in MoreStack this batch |
| Register reconciliation | `/register-reconciliation` | `/register-reconciliation-adjustments` | `shifts/RegisterReconciliationScreen` | — | **IMPLEMENTED** | Wired this batch |
| Financial accounts | `/financial-accounts` | `/financial-accounts` | `settings/FinancialAccounts*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+detail |
| Payments ledger | `/payments` | `/payments` | `settings/PaymentsLedgerScreen` | See note / deepen CRUD & edge cases | **PARTIAL** | List view |
| Supplier payments | `/supplier-payments` | `/supplier-payments` | `suppliers/SupplierPaymentsScreen` | See note / deepen CRUD & edge cases | **PARTIAL** | List/actions |
| Driver settlements | `/driver-settlements` | `/driver-settlements` | `delivery/DriverSettlementsScreen` | See note / deepen CRUD & edge cases | **PARTIAL** | List |
| Delivery finance | `/delivery-finance*` | `/delivery-finance/*` | `delivery/DeliveryFinance*` | See note / deepen CRUD & edge cases | **PARTIAL** | Dashboard/liabilities/settlements/alerts/driver |
| Promotions | `/marketing/promotions` | `/promotions` | `settings/Promotions*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+form |
| Coupons | `/marketing/coupons` | `/coupons` | `coupons/*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+form |
| Gift cards | `/gift-cards` | `/gift-cards` | `settings/GiftCards*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+detail+create |
| Intelligence overview | `/intelligence` | `GET /intelligence/overview` | `intelligence/IntelligenceScreen` | — | **IMPLEMENTED** | Added this batch; display-only backend metrics |
| Intelligence targets | `/intelligence/targets` | `/intelligence/targets*` | `intelligence/IntelligenceTargetsScreen` | — | **IMPLEMENTED** | List/performance/create/revise this batch |
| Reports hub | `/reports` | `/reports/*` | `reports/*` | See note / deepen CRUD & edge cases | **PARTIAL** | ~50 report defs; multi-register added this batch |
| Multi-register ops report | `/reports/operations/multi-register-rollout` | `GET /multi-register/operations-report` | `ReportViewer operations-multi-register-rollout` | — | **IMPLEMENTED** | Added definition+API+nav this batch |
| Employees / HR | `/employees*` | `/hr|/users|/roles` | `employees/* + Users/Roles` | See note / deepen CRUD & edge cases | **PARTIAL** | Attendance/payroll/users/roles |
| Settings | `/settings` | `/settings` | `settings/SettingsScreen` | See note / deepen CRUD & edge cases | **PARTIAL** | Tenant/settings hub |
| Sales channels | `/sales-channels` | `/pos/sales-channels*` | `settings/SalesChannelsScreen` | Product picker UX (ID entry vs catalog search) | **IMPLEMENTED** | V1 branch settings + product price set/clear; no V2 markup activation |
| Branches | `/branches` | `/branches` | `settings/Branches*` | See note / deepen CRUD & edge cases | **PARTIAL** | List/detail/form/print/kitchen |
| Activity logs | `/activity-logs` | `/activity-logs` | `settings/ActivityLogs*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+detail read-only |
| Client diagnostics | `/client-diagnostics` | `/client-diagnostics` | `settings/ClientDiagnostics*` | — | **IMPLEMENTED** | List/detail/purge/delete this batch |
| Backup | `/backup` | `admin backup` | `settings/BackupInfoScreen` | — | **BLOCKED** | Intentionally web-only high-risk; honest info screen |
| Import/Export | `/import-export` | `/import-export/*` | `settings/ImportExportScreen` | — | **IMPLEMENTED** | Modules/jobs/export/import via DocumentPicker this batch |
| Barcode print | `/barcode-print` | `print` | `products/BarcodePrintInfoScreen` | See note / deepen CRUD & edge cases | **PARTIAL** | Info/guidance screen |
| Notifications | `/notifications` | `/notifications` | `notifications/NotificationsScreen` | See note / deepen CRUD & edge cases | **PARTIAL** | List |
| Vaults | `/vaults` | `/vaults` | `vaults/*` | See note / deepen CRUD & edge cases | **PARTIAL** | List+transactions |
| Vaults archive | `/vaults/archive` | `retired` | `—` | — | **BLOCKED** | Web marks archive feature retired |
| Hardware settings | `/hardware-settings` | `device` | `PrinterProfiles/Diagnostics` | See note / deepen CRUD & edge cases | **PARTIAL** | Printer profiles/diagnostics/print queue cover device hardware |
| Customer display | `CustomerDisplay` | `local` | `—` | — | **BLOCKED** | Browser/Electron secondary display; no mobile equivalent hardware |
| Offline sync | `POS offline` | `/sync` | `services/offline/*` | See note / deepen CRUD & edge cases | **PARTIAL** | Idempotent order sync present; continuous verification |
| i18n RTL/LTR | `global` | `locales` | `i18n + rtlScreenOptions` | See note / deepen CRUD & edge cases | **PARTIAL** | Arabic primary; EN sync script exists |

## Coverage notes

- Sidebar leaf links previously unmapped (`/intelligence`, `/intelligence/targets`, `/sales-channels`, `/client-diagnostics`, `/import-export`) are now mapped.
- Heuristic audit tool (`tools/mobile-parity-audit`) reported thousands of partial field/action rows; those are candidates, not verdicts.
- POS/Inventory/Reports remain the largest PARTIAL surfaces and continue in subsequent commits.
- Financial integrity rule: mobile displays backend-canonical money; no client-side P&amp;L reinvention.

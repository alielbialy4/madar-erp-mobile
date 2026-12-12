# Madar Mobile polish checkpoint

Updated: 2026-12-12

## Working context

- Active checkout: `/Users/alielmetwaly/.codex/worktrees/phase-01/madar-erp-mobile` on `main`.
- Expo Web is already running at `http://localhost:3001` from this checkout.
- The canonical folder `/Volumes/UGREEN/ERP/madar-erp-mobile` has separate local changes on a certification branch; it was left untouched.
- A broader Royal Navy design batch was present in this checkout and was committed during review; those changes were preserved. This pass added the POS tablet breakpoint correction, inventory filter/count fixes, and this checkpoint.

## Discovered navigation

Registered route families are composed by `MainTabs`, `POSStack`, `ProductsStack`, `SalesStack`, and `MoreStack`, with overlays and conditional states owned by their screens. Review queue:

| Screen family | Status | Next focus |
| --- | --- | --- |
| Global and branch dashboards | Visually reviewed at desktop width with synthetic QA data | Review phone/tablet composition and dashboard interactions |
| POS tablet | Reviewed at 1470 × 738; compact header and action menu verified; reversible cart action exercised | Check additional 1366px and 1536px breakpoints |
| POS phone | Partially reviewed at 440px device emulation; header, catalog, category chips, two-column cards, and bottom navigation inspected; cart-tab click timed out in browser emulation | Verify cart-tab interaction and review 390px / 320px widths |
| POS overlays | Not reviewed | Register gate, pending takeaways, customer, modifiers, variants, cart editor, payment, split payment, tables, held carts, shift sheets, receipt |
| Products and categories | Partial — product catalog, raw-material list, category list, and one read-only recipe configuration reviewed; stock search and filters work | Product create/edit workflows, modifiers, insights, barcode, and remaining recipe/material cases |
| Sales and refunds | Partial — sales list/detail, Sales by Product list/invoice link, returns list/detail reviewed; product search and completed filter work; layaway correctly shows the empty state | Refund and split flows; installment-plan details once QA data includes a plan |
| Purchases and suppliers | Partial — invoice list/search/status filters and detail, return list/detail, supplier balances/statement, payment history/method filter reviewed; purchase edit/create and supplier create forms inspected without saving | Remaining supplier detail/edit, purchase return and payment entry variations; keep reversal actions unopened |
| Inventory and production | Partial — hub, stock products, balances, movements, counts, adjustments, transfers, internal requests, reorder rules, production list/detail, warehouse list/detail reviewed; filters checked; stock-count variance summary corrected and live-verified | Remaining inventory workflows, cross-branch warehouse cases, and additional material/recipe workflows |
| Dining and kitchen | Partial — halls/tables, reservation list, waiter board, KDS tickets, station list, print queue/health, QR orders and self-service settings reviewed | Safely inspect occupied-table and reservation detail, KDS status filters, and printer setup/diagnostics |
| Delivery and drivers | Not reviewed | Orders, zones, driver forms/settlements, delivery finance |
| Finance and shifts | Not reviewed | Expenses, accounts, vaults, payments, budgets, register/shift details |
| Marketing and customer programs | Not reviewed | Promotions, coupons, gift cards, loyalty, customer balances |
| Employees and payroll | Not reviewed | Employee forms, attendance, commissions, adjustments, runs and details |
| Reports and intelligence | Not reviewed | Every report, filters, charts, tables, targets and saved reports |
| Settings and administration | Not reviewed | Settings, branches, roles, users, printers, sync, diagnostics and import/export |
| Authentication and notifications | Not reviewed | Login, notification list/details, loading/error/empty states |

## Completed in this pass

- Captured the actual Global Dashboard and branch dashboard in the running Expo Web app with populated synthetic data.
- Opened the POS from the QA branch and reviewed the rendered tablet layout at the available 1470 × 738 browser viewport.
- Resumed the existing QA register session to inspect the usable POS. No sale or financial transaction was created.
- Changed the tablet top bar's compact-action breakpoint from 1440px to 1536px. At the observed 1470px viewport, the full action set clipped at the leading edge of its horizontal scroller; the compact mode keeps high-frequency actions inline and puts shift/register actions in the existing actions menu.
- Refreshed the Expo app after source changes: the earlier transform/undefined-symbol reports did not recur. The live console still showed Reanimated inline-style and deprecated-prop warnings, an `aria-hidden` focus warning, and two “Could not establish connection” messages from `(index):1`; these remain logged for triage, and no claim of a clean console is made.
- Verified the tablet shift/register menu exposes Cash movement, Shift summary, Close register, and Close shift. Added `QA Simple Product` to the cart and removed it; the cart returned to zero without submitting payment or creating a sale.
- Reviewed the POS at 440px device emulation. The compact navy header, catalog/cart switch, search, category controls, and two-column product cards fit the visible phone width. Switching to the cart tab could not be verified because browser input dispatch timed out during device emulation.
- Reviewed the Inventory Operations Hub and populated stock-products table at desktop size. Product-name search reduced 23 rows to the unique `QA Global Stock Trap Product`; opening `QA Batch Expiry Product` showed available quantity, price, cost, warehouse, batch, and expiry. Fixed the mobile query mapping to send the endpoint's accepted `low`, `out`, `in` values; live QA showed two low rows, one out row, and 18 available rows. The unfiltered summary had counted two zero-quantity non-inventory products as out of stock even though the API marks them `in_stock`; after changing the summary to use API status, the refreshed catalog showed 23 products, 2 low, and 1 out.
- Reviewed the product catalog: 21 products, 2 low, 1 out, and 0 active offers. Search found `QA Simple Product`; low/out filters showed the expected QA rows. Inspected `QA Batch Expiry Product` cost, sale price, barcode, low-stock threshold, basic unit, and expiry tracking in its editor, then canceled without saving.
- Reviewed inventory balances (28 rows, 1 out); product search and low-stock filter returned expected rows. Movement history showed 50 recent entries and the outbound filter included sale and transfer events. Opened a sale movement and checked its operational reference. Reviewed two posted stock counts; corrected a detail summary that reported zero despite line differences totaling 3, and live-verified the summary now reports 3. The zero-difference count still reports 0. Inspected six posted adjustments and a completed transfer detail without reversing or changing inventory.
- Reviewed the reorder rules (one active rule, minimum 15 and target 50), one approved internal purchase request (two items; did not execute it), and six posted production orders. Opened one production detail to inspect consumed recipe ingredients and cost. The raw-material list had three records, category filtering showed zero packaging materials and one semi-finished item, and the catalog showed three active categories. Inspected the recipe's 0.2 kg beef component and canceled the editor without saving.
- Reviewed purchase invoices (14 visible), searched an exact invoice number, and verified the partially paid filter narrowed to three. Inspected a posted invoice's financial totals and protected edit form. Purchase returns showed five completed records; one detail reconciled three returned QA Tax Product units at 48 each to 144. Supplier list showed three vendors; one account statement reconciled invoice, return, paid-on-invoice, and on-account totals to a 1,941 EGP payable. Supplier payments showed two records totaling 1,600; the InstaPay filter isolated the 1,000 EGP on-account payment. Opened blank purchase and supplier forms and canceled without saving. No purchase, return, supplier, or payment was created, edited, posted, or reversed.
- Reviewed dining: eight tables (seven available, one occupied), with one archived reservation. The waiter board reflected the same table states. Reviewed KDS counts and one read-only ticket detail; no ticket status was advanced. The kitchen has one active KDS-only station and the print queue is empty; printer health reports critical with no connected devices. QR orders are empty, and self-service publishing plus all four channels are disabled. Settings and existing orders were left unchanged.
- Reviewed the populated Sales list and selected invoices. Exact invoice search and completed status filters narrowed results as expected; reset the list filters/search afterward. Sales by Product displayed sale lines, product search narrowed to matching lines, and the completed filter updated the result total. An invoice link opened its line-level detail. Sales Returns showed 18 completed returns; opened one read-only return detail and inspected its amount, item, allocation, and reason. Layaway showed a stable empty state with zero plans and exposed status/sort controls. No refund, installment, or other financial action was submitted.
- Ran the lightweight `npm run typecheck` check successfully (`tsc --noEmit`). No CI, test suite, or deployment was run.

## Exact next task

Continue screen-by-screen QA with Delivery and Drivers: order queue and details, zones, driver profiles and settlements, and delivery finance. Keep Sales refund/split, supplier payment reversal, and stock mutation actions pending unless a safe read-only path is available.

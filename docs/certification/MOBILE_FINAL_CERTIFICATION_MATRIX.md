# MADAR MOBILE — FINAL CERTIFICATION MATRIX

_Independent certification — started 2026-11-10_  
_Mobile HEAD: `0e2941b9` on `cert/mobile-final-independent-verification`_ (baseline fork tip `624230b4`)  
_Web HEAD: `7771a489` · Backend HEAD: `8fb5d22` (READ ONLY)_

Statuses: `PASS` / `FAIL` / `BLOCKED` / `UNVERIFIED` / `NOT APPLICABLE WITH JUSTIFICATION`

**Rule:** Prior `IMPLEMENTED` claims are **not** PASS. A screen existing is not evidence.

Full route list: `WEB_CAPABILITY_INVENTORY.md` (148 applicable, all start UNVERIFIED).  
Evidence log: `FINAL_CERTIFICATION_EVIDENCE.md`.

---

## Measurable statistics (denominators explicit)

| Metric | Value | Notes |
|---|---|---|
| Total web top-level + nested applicable routes rediscovered | **148** | Inventory file |
| Dev-only / error routes marked N/A | **7** | `/dev/intelligence-*`, `/404`, `/500`, `*` |
| Routes with Phase-2 live navigation evidence | **0 / 148** | No simulator/API tenant run yet |
| Routes with PASS | **0** | — |
| Routes with FAIL (code-missing after remediation sweep) | **0** tracked as open FAIL; prior 001b FAIL → UNVERIFIED | Remaining risk is live/evidence, not absent screens for known gaps |
| Business actions successfully verified end-to-end | **0** | — |
| API contracts verified against live backend | **0** | CERT-GAP-004: host returns `tenant_not_found` without valid slug/credentials |
| Financial workflows verified against backend records | **0** | Fixture-only (incl. adversarialMoney) — **not** ledger-backed |
| Unit fixture suites executed (`npm run test:unit`) | **exit 0** | Re-run 2026-11-10; TAP `# fail 0` |
| iOS device/simulator certification | **BLOCKED** | `simctl` unavailable (Xcode CLT) |
| Android device/emulator certification | **BLOCKED** | `adb devices` empty |
| Android `assembleDebug` | **PASS** | BUILD SUCCESSFUL after npm ci + ExpoReactHostFactory (local gitignored android/) |
| Evidence-backed functional parity % | **0%** = (0 PASS) / (148 applicable) | Unverified excluded from numerator |

---

## High-risk / adversarial focus rows

| Capability | Web reference | Mobile implementation | API | Executed tests | Runtime evidence | Device | Financial risk | Remaining differences | Status |
|---|---|---|---|---|---|---|---|---|---|
| POS checkout totals | `/pos` | `POSScreen` + `posTotals` | `/pos/sales`, sync | U-FIN-001 `posTotals.spec.ts` exit 0 | Fixture only | — | **Critical** | Live sale + backend ledger assert missing; pending-takeaway kitchen/offline incomplete | **UNVERIFIED** |
| Sales channel V1 pricing | `/pos` + `/sales-channels` | `salesChannelPricing`, chips, tokens | channel catalog fields | U-FIN-002 exit 0 | Fixture only | — | **Critical** | No live channel checkout; V2 must remain inactive | **UNVERIFIED** |
| Hold cart vs channel | `/pos` HoldCartModal | `holdCartChannelGuard` + sheet | hold-cart APIs | U-FIN-003 exit 0 | Fixture + code path | — | High | Live UI not exercised | **UNVERIFIED** |
| Pending takeaway | `/pos` pending takeaways | API + sheet + settle branch | `/pos/takeaway/pending*` | U-FIN-004 exit 0 | Fixture mapping only | — | **Critical** | Kitchen/offline journal absent; settle unproven live | **UNVERIFIED** |
| Idempotent offline orders | POS offline | `coercePendingOrder` etc. | `/sync/offline-orders` | unit in test:unit | Fixture | — | **Critical** | Lost-response reconciliation not chaos-tested | **UNVERIFIED** |
| Branch registers admin | `/branches/:id/registers` | `BranchRegistersScreen` + BranchDetail link | `/pos-registers*` | U-NAV-001 `branchRegistersNav.spec.ts` exit 0 | Code + nav unit only — **no live API** | — | Medium | Live list/create/activate still UNVERIFIED | **UNVERIFIED** (implemented; not live-certified) |
| Multi-register upgrade/cutover | `/branches/:id/multi-register-upgrade`, `register-cutover` | `BranchMultiRegisterUpgradeScreen` + `BranchMultiRegisterCutoverScreen` + nav | preflight/upgrade/adopt/reclassify + readiness/transition | U-NAV-002 / U-API-MR-001 exit 0 | Code + unit/nav only — **no live** | — | Medium | UX simpler than web wizard; live mutation forbidden | **UNVERIFIED** (implemented; not live-certified) |
| Pending takeaway offline journal | POS pending takeaway offline-sync | lean `pendingTakeawayJournal` + `flushPendingTakeawayJournal` in `syncAll` | `/pos/takeaway/pending/offline-sync` | U-FIN-005 journal map exit 0 | Fixture/unit only | — | **Critical** | Kitchen-intent FSM incomplete; no chaos/live ledger | **UNVERIFIED** |
| Register session deep link | `/register-sessions/:id` | `RegisterSessionDetail` + dynamic nav map | session APIs | U-NAV-001 | Nav unit only | — | Medium | Live open unproven | **UNVERIFIED** |
| Backup | `/backup` | `BackupInfoScreen` (info-only; no mutate CTA) | admin backup (web) | code inspect | Explicitly redirects operators to desktop web | — | High if mutable | Mobile intentionally non-executing (safety) | **NOT APPLICABLE WITH JUSTIFICATION** (mutate on web only; mobile info screen verified by code) |
| Android native build | n/a | Expo android project (gitignored) | n/a | `./gradlew :app:assembleDebug` | BUILD SUCCESSFUL; app-debug.apk ~261MB | Android | Tooling | Device install still BLOCKED (adb empty) | **PASS** (assemble) / **BLOCKED** (device) |
| Vaults archive | `/vaults/archive` | maps to `FinancialAccounts` (web redirect parity) | — | U-NAV-001 | Web Navigate→financial-accounts confirmed | — | Low | Redirect parity unit-tested | **NOT APPLICABLE WITH JUSTIFICATION** |
| Customer display | secondary window | none | local | none | — | Hardware | N/A hardware | **NOT APPLICABLE WITH JUSTIFICATION** (no mobile secondary-display hardware path) |
| Intelligence overview sections | `/intelligence` | `IntelligenceScreen` | `/intelligence/overview` | none live | Screen exists; channel/product sections may be WIP in stash | — | Low (display-only) | Must not invent money client-side | **UNVERIFIED** |
| Reports hub (53 nested) | `/reports/*` | `Reports` + `ReportViewer` defs | `/reports/*` | none live | Definitions exist in code | — | Medium | Each report UNVERIFIED individually | **UNVERIFIED** (hub) |

---

## Defect register (certification)

| ID | Status | Summary |
|---|---|---|
| CERT-GAP-001a | **UNVERIFIED** | Branch registers screen added (list/provision/activate) — needs live re-cert |
| CERT-GAP-001b | **UNVERIFIED** | Upgrade/cutover screens + APIs added; live + full vault-adopt wizard not certified |
| CERT-GAP-002 | Open | Prior IMPLEMENTED rows lack runtime evidence → all UNVERIFIED |
| CERT-GAP-003 | **UNVERIFIED** | Offline create journal + flush wired; kitchen FSM / live chaos incomplete |
| CERT-GAP-004 | **BLOCKED** | API host alive but tenant_not_found without valid slug/credentials; no isolated cert tenant |
| CERT-GAP-005 | **UNVERIFIED** | Marketing create/edit + product insights deep-nav mapped; live open unproven |
| CERT-GAP-006 | **UNVERIFIED** | Kitchen ticket deep-link mis-map fixed to KitchenTicketPreview (adversarial nav find) |
| CERT-GAP-007 | **UNVERIFIED** | `/marketing` hub + `/report/:id` supplier report deep-nav mapped |
| CERT-NOTE-002 | **BLOCKED** | No usable iOS simctl / Android adb device for Phase 5 runtime |
| CERT-GAP-008 | **UNVERIFIED** | Entity deep-links no longer fall to ParityModule (0/147 after remap; login/logout AuthStack-only) |
| CERT-GAP-009 | **UNVERIFIED** | Barcode print: search/select/CODE128 + expo-print HTML (was info-only stub) |
| CERT-GAP-010 | **UNVERIFIED** | Delivery sale payload now stamps delivery_pricing_v2 + collection_mode (web parity) |
| CERT-GAP-011 | **UNVERIFIED** | Upgrade/cutover gated by multi_register feature + configure/manage permissions |
| CERT-GAP-012 | **UNVERIFIED** | Cash drawer logOpen failure now surfaced (was silent swallow) |
| CERT-GAP-013 | **UNVERIFIED** | Register pair soft-fail warning surfaced in session gate |
| CERT-GAP-014 | **UNVERIFIED** | Dining table release server failure now notifies via onError |
| CERT-GAP-015 | **UNVERIFIED** | Pending-takeaway settle now sends client_op_id + expected_cart_revision |
| CERT-GAP-016 | **UNVERIFIED** | TableOrderScreen settle sends client_op_id + register context (contract spec) |
| CERT-GAP-017 | **UNVERIFIED** | Waiter settle now attaches register money context |
| CERT-GAP-018 | **UNVERIFIED** | Pending-takeaway kitchen/cancel send stable client_op_id (contract spec) |
| CERT-GAP-019 | **UNVERIFIED** | Table draft now sends cart revision / order id / table generation fences |
| CERT-GAP-020 | **UNVERIFIED** | Dine-in kitchen uses server dispatch (+ local offline fallback) |
| CERT-GAP-021 | **UNVERIFIED** | Pending-takeaway create sends stable client_op_id (+ journal reuse) |
| CERT-GAP-022 | **UNVERIFIED** | Register session open now supports permission-gated cashier assignment |
| CERT-GAP-023 | **UNVERIFIED** | Register resume blocked when session owned by another cashier |
| CERT-GAP-024 | **UNVERIFIED** | Local kitchen print-sequence scope seed on register open/resume |
| CERT-GAP-025 | **UNVERIFIED** | Cash sales/settles now stamp cash_tendered (web parity) |
| CERT-GAP-026 | **UNVERIFIED** | Close register: blind count + force-close + idempotency |
| CERT-GAP-027 | **UNVERIFIED** | allocateNextPrintSequence stamps sale/kitchen/offline labels; sync from server |
| CERT-GAP-028 | **UNVERIFIED** | Hold cart save stamps promotion_discount + tax (was hardcoded 0) |
| CERT-GAP-029 | **UNVERIFIED** | Draft/hold/takeaway stamp inclusive unit_price for paid modifiers |
| CERT-GAP-030 | **UNVERIFIED** | Checkout/draft stamp line notes + client_cart_line_id |
| CERT-GAP-031 | **UNVERIFIED** | Local promo enrich uses inclusive unit_price |
| CERT-GAP-032 | **UNVERIFIED** | Pending takeaway draft stamps client_cart_line_id |
| CERT-GAP-033 | **UNVERIFIED** | Hold restore splits inclusive unit_price vs option snapshots |
| CERT-GAP-034 | **UNVERIFIED** | Kitchen line metadata stamp/hydrate + addProduct route resolve |
| CERT-GAP-035 | **UNVERIFIED** | Local kitchen print marks kitchen_printed_quantity on cart lines |

---

## Running independent verdict

**NOT CERTIFIED — FUNCTIONAL DEFECTS REMAIN**

Secondary blocker classification also applies for live phases:

**BLOCKED — EXTERNAL VERIFICATION DEPENDENCIES** (CERT-GAP-004: configured API returns 404 for `/auth/me`/health; no isolated tenant session)

Rationale:
- CERT-GAP-001b / CERT-GAP-003 moved from missing-code **FAIL** to evidence-backed **UNVERIFIED** (code present; live blocked).
- **0/148** routes have Phase-2 live execution evidence → cannot claim PASS.
- Unit fixtures + static API audit ≠ backend ledger certification.
- ESLint exit 1 with 206 errors recorded honestly (LINT-001).
- Independent challenge: no PASS rows to reopen; prior agent “IMPLEMENTED” ≠ PASS.

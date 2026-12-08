# MADAR Mobile — Phases 01–05 Deep Certification

Date: 2026-12-08
Overall status: **PARTIAL**
Production deployment / store release: **NONE**
Current Mobile source on origin/main: fc523c7f819ae8062d94b4d25c62ef9399681f23. Interactive QA evidence was captured on source 558cef9518dabf06b3355272505d9b7ea4719e60 and evidence commit dc0fd79a002b92e0123885656e9d7961c432a4ed; those prior exact-SHA gates passed. CI for current source fc523c7f819ae8062d94b4d25c62ef9399681f23 was not awaited.

## Executive result

Recovered the local QA Backend and Expo Web runtime, implemented foundational session/branch race protections, and verified them with deterministic store/Axios regressions. Visible Chromium acceptance now covers synthetic cashier login/logout, branch and current-shift bootstrap, Dashboard, and a POS cart at desktop and phone widths. The target branch on shift-opening requests is now explicit and covered by an outbound-request regression.

Phases 01–05 remain **PARTIAL**. The authenticated UI run used one synthetic cashier, one tenant, and one authorized branch; it did not submit checkout or create a business transaction. Two-branch/tenant isolation, broad screen and API acceptance, Android/iOS runtime, and printer verification remain open. Static route/key presence is not contract parity. Full lint and dependency audit remain open. Backend, Web, and Mobile main are synchronized with origin; no deployment occurred.

## Recovered QA and safety boundary

The prior back.test 502 came from environment overrides not reaching the child spawned by artisan serve. A direct local PHP front controller now runs at 127.0.0.1:8082 with APP_ENV=local, separate central/base/tenant schemas, localhost CORS, external HTTP blocked, and live payment-provider settings disabled. Expo Web runs at 127.0.0.1:3001.

The visible UI rejected a synthetic invalid email with 422, then authenticated a synthetic QA cashier. Branch and current-shift reads returned 200; the dashboard and POS opened, and a synthetic item was added to a cart without checkout. Visible UI logout returned to login and a read-only lookup confirmed the issued token row was absent. The optional /api/tenant/theme request returned 403 while the screens continued. No sale, payment, inventory, expense, return, transfer or shift reconciliation was submitted; business transaction identities remain zero. No-bearer /api/auth/me returned 401 and an unknown tenant returned 404.

## Implementation verified on Mobile main

- Shared serialized AsyncStorage/SecureStore transaction boundary; generation-fenced session identity and branch context.
- Logout clears locally immediately, attempts deletion safely, and sends the captured original bearer to revocation even if local storage cleanup fails.
- Invalidation tombstone prevents restoring credentials after partial secure deletion or partial login writes.
- Per-session branch switch queues; same-session bootstrap/list refresh waits and re-reads the committed stored branch/mode; stale sessions cannot strand or overwrite replacement context.
- Axios snapshots fence stale 401/read responses and classify stale mutations as committed, rejected, or outcome-unknown without automatic replay.
- Layout direction uses a valid React Native Web style, i18n/font initialization has safe fallbacks, and print capture no longer expands the browser viewport.
- POS table modal fetch/loading transition avoids synchronous state write from an effect.
- Zod was upgraded from 3.25.76 to patched 4.6.7 after confirming the app uses three small validation schemas and the installed resolver supports Zod 4. TypeScript, unit, and Expo Web bundle checks passed; the audit high finding is cleared.

Independent reviewer checked the session/branch queue edge after fixes and reported no remaining actionable issue in that focused path.

- Product form context now exposes its active nested form from a `useSyncExternalStore` store rather than reading registry refs during render. `ProductFormContext.spec.ts` verifies nested activation, parent restoration after unregister, idempotent registration, and unsubscribe behavior; the context and spec are lint-clean.

## Measured static inventory (not acceptance)

| Measure | Count | Acceptance meaning |
|---|---:|---|
| Backend routes | 724 | AST discovered |
| Web API service candidates | 675 | Static candidate |
| Mobile API service candidates | 466 | Static candidate |
| Routes with Mobile candidate | 369 | Not semantic contract matches |
| Routes with Web and Mobile candidate | 355 | Not semantic contract matches |
| Complete request/response contract matches proven | 0 | None completed |
| Backend validation classes / rule rows | 41 / 451 | Parsed statically |
| Field matrix rows | 657 ({"NOT TESTED":623,"MISSING FIELD":34}) | No behavioral field review |
| Backend response-resource fields | 901 | Parsed statically |
| Mobile / Web response-type fields | 217 / 565 | No full response review |
| Conditional form fields | 812 ({"PARTIAL":411,"NOT TESTED":401}) | Static condition discovery |
| Explicit unresolved static/runtime items | 1,469 | Not a defect count; includes dynamic and unverified behavior |
| Screens discovered | 175 | Inventory only |
| Screens inspected in running app | 3 | Login, Dashboard, POS; partial acceptance |
| Screens fully accepted | 0 | No broad screen acceptance |
| Runtime API endpoints exercised | 6 distinct | Login, logout, branches, current shift, optional theme, /me |
| Authenticated UI role sessions | 1 | Synthetic cashier; full authorization matrix not run |
| Persisted business records verified | 0 | No business write; only logout token deletion checked |
| Native Android/iOS builds or sessions | 0 / 0 | Toolchains absent |

Detailed route/key and screen matrices: MADAR-MOBILE-API-KEY-ACCEPTANCE-MATRIX.json and MADAR-MOBILE-SCREEN-ACCEPTANCE-MATRIX.json.

## Engineering validation

| Check | Result |
|---|---|
| npm run test:unit | PASS — 42 spec files, including nested ProductFormStore lifecycle and explicit global-view shift-open request-scope regressions |
| npm run typecheck | PASS |
| Offline sync safety | PASS |
| Product parity contract | PASS |
| Supplier payment contract/payload permissions | PASS |
| AST parity discovery tests | PASS |
| Expo local-network policy | PASS |
| Colors / UI adoption / locales | PASS |
| Printer mobile inventory | PASS — 26 profile fields, 19 job fields |
| Full ESLint (827 files) | FAIL — 117 errors, 0 warnings (113 `set-state-in-effect`, 2 `refs`, 2 `immutability`; no rule suppression) |
| npm audit | REVIEW REQUIRED — 0 high, 5 moderate, 0 critical |
| Expo Web export | PASS — 5,495 modules bundled with `EXPO_PUBLIC_API_URL=http://back.test/api`; bundle output kept in `/tmp` |
| Native Android/iOS runtime | BLOCKED |
| Physical printer | BLOCKED |

Five moderate findings remain in Expo 57/toolchain and Babel resolver paths. The audit's automatic Expo suggestion would downgrade the framework to Expo 52, so that incompatible major change was not applied. A preinstalled Node 22.23.1 meets the project engine requirement; Java, Android SDK, full Xcode, simulators, and authorized printer hardware remain unavailable.

## Source readiness and CI

- Current Mobile main is fc523c7f819ae8062d94b4d25c62ef9399681f23 and matches origin/main. Interactive smoke evidence remains tied to the earlier source 558cef9518dabf06b3355272505d9b7ea4719e60 and evidence commit dc0fd79a002b92e0123885656e9d7961c432a4ed.
- Backend cce65a8e250d3e270e322c19a442813d066487d8, Web a710c765c6252c25ce8a96b86f6d0f839552294d, and Mobile fc523c7f819ae8062d94b4d25c62ef9399681f23 were verified on origin/main. Fresh discovery and parity checks pass with all repository mains synchronized and zero stale matrices.
- Earlier Mobile source SHA 558cef9518dabf06b3355272505d9b7ea4719e60 passed [Parity Unit Gate](https://github.com/alielbialy4/madar-erp-mobile/actions/runs/48124795106), [Supplier Payment Gate](https://github.com/alielbialy4/madar-erp-mobile/actions/runs/48124795046), and [Financial PR Gate](https://github.com/alielbialy4/madar-erp-mobile/actions/runs/48124795459). Evidence SHA dc0fd79a002b92e0123885656e9d7961c432a4ed passed the same three gates (48126832560, 48126832515, 48126832724). CI for the current Mobile source fc523c7f819ae8062d94b4d25c62ef9399681f23 was not awaited. No production deployment occurred.

## Open acceptance gates

1. Provision a second synthetic branch and restricted test identity; verify A→B→A, revoked-branch denial, tenant isolation, and subscription denial without business writes.
2. Verify a protected request using the revoked bearer is rejected and exercise logout during network failure.
3. Complete request/response/persistence proof for foundational API keys; adjudicate all 34 statically missing field rows.
4. Restore approved native SDK/device runtime; run Android/iOS startup, lifecycle, phone/tablet, theme, accessibility and printer scenarios.
5. Reduce the full ESLint result from 117 errors/0 warnings to zero by addressing the cross-repository effect/ref patterns without weakening rules; review the remaining five moderate Expo/Babel advisories.
6. Record Backend/Web exact-SHA gate outcomes when available; Mobile source and evidence gates passed. Continue representative API/record reconciliation and broad UI acceptance before any Phase 01–05 closure.

Do not begin Phase 06 until these gates are resolved or explicitly accepted.

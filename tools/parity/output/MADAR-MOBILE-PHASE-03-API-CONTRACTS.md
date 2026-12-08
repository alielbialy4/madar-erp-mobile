# MADAR Mobile — Phase 03: API Contracts & Networking Stabilization (Remediated)

Date: 2026-12-08
Status: **PARTIAL** (shared transport, interceptor race guards, error normalization, multipart `_method` deduplication, locale headers, and 438/438 route parity verified against Backend `php artisan route:list`; native Android/iOS runtime acceptance remains blocked by missing local SDK/Xcode/device, and local `http://back.test/api/auth/login` returned HTTP 502).

## Repositories & SHAs
- **Backend**: `42ab5bdc0d4482ed87ca397531881ea7fd7f45ac` (`/Volumes/UGREEN/ERP/madar-back`)
- **Web**: `cdf830d53639e715d5271545dba2cb06ea6cfeff` (`/Volumes/UGREEN/ERP/front`)
- **Mobile**: `/Users/alielmetwaly/.codex/worktrees/phase-01/madar-erp-mobile` (`main`)

## Confirmed & Corrected Defects
1. **Payments ledger & safe-totals endpoints (`src/api/payments.ts`)**:
   - Corrected `/mcp/invoices/payments/list` -> `/invoices/payments/list` and `/mcp/invoices/safe-totals` -> `/invoices/safe-totals` to match Backend `routes/api.php`.
   - Verified all 438 Mobile service calls in `MADAR-MOBILE-API-CONTRACT-MATRIX.json` (432 direct + 6 `/mcp/*` in `settings.ts`) match Backend's 767 `php artisan route:list` routes by HTTP method and normalized path.
2. **Stale HTTP 401 & branch-context interceptor guards (`src/api/client.ts`)**:
   - Error interceptor now compares `_contextSnapshot.token` against current `SecureStore` session token so a delayed 401 from Session A never logs out Session B.
   - Response interceptor tracks `explicitBranch` (`headers['X-Branch-Id']` or `params.branch_id`); only implicit-context `GET`/`HEAD`/`OPTIONS` reads are rejected with `StaleContextError` on branch/Global-View switches, preserving explicit target-branch requests and committed `POST`/`PUT`/`PATCH`/`DELETE` financial mutations.
3. **Multipart `_method` & `Accept-Language` (`src/api/client.ts`)**:
   - Added `hasFormDataKey` (`has()`, RN `_parts`, `WeakSet` fallback) so `putMultipart()` never appends duplicate `_method` keys when `buildProductFormData(data, true)` already added `_method: 'PUT'`.
   - Resolved `Accept-Language` dynamically from `i18n.language` / `I18N_LANGUAGE_STORAGE_KEY` via `normalizeAppLanguage()` (`ar` | `en` | `fr`).
4. **Unified error normalization (`src/utils/errors.ts`)**:
   - Added explicit handling for `400`, `404`, `409` (preserving `data` & `code`), `429`, `5xx`, `ERR_CANCELED`, and `STALE_CONTEXT`.

## Validation Results
- `npm run typecheck`: **PASS**
- `npm run test:unit` (41 suites including `clientAndErrors.spec.ts` and `clientInterceptors.spec.ts`): **PASS**
- Focused ESLint on all modified/added files: **PASS** (0 errors, 0 warnings)

## Deep recovery update — 2026-12-08 (supersedes earlier parity claims)

- Current AST inventory contains 724 Backend routes, 675 Web service candidates, and 466 Mobile service candidates. 369 feature rows have a Mobile route/service candidate; 355 have both Web and Mobile candidates. These are static candidates only: **0 complete request/response contract matches are proven**.
- Static field inventory: 657 field rows (623 NOT TESTED, 34 MISSING FIELD); 812 conditional fields. A route path or key being present is not runtime parity evidence.
- The previous `back.test` 502 was a `php artisan serve` child-process environment propagation issue. A safe local PHP server now listens on `127.0.0.1:8082` with separate local QA base/central/tenant schemas, external HTTP blocked, and live payment variables disabled.
- Runtime evidence now includes synthetic cashier login, authenticated branch/current-shift reads (200), optional tenant-theme denial (403), and visible UI logout with token-row deletion. No business mutation was submitted. Current status remains **PARTIAL**.
- Local Backend and Web `main` worktrees are each one E2E commit ahead of their remotes; those unrelated E2E changes were preserved. This makes full three-repository `main` readiness **BLOCKED** until those sources are reconciled by their owner.

## Continuation update — 2026-12-08

- Current static scan reports 724 Backend routes, 675 Web service candidates, and 466 Mobile service candidates; 369 route candidates include Mobile and 355 include both Web and Mobile. These counts do not prove semantic or persisted parity. The refreshed inventory preserves all 657 field rows, including 34 `MISSING FIELD` findings, and 1,469 unresolved static/runtime items.
- A synthetic cashier authenticated in Chromium; branch and shift reads returned 200. The optional `/api/tenant/theme` endpoint returned 403 and did not block the UI. A global-view shift-open request now carries an explicit `X-Branch-Id` and matching body `branch_id`; the Axios adapter regression verifies the outgoing config. Multi-branch server authorization/persistence remains unverified.
- No business workflow write was issued. Typecheck and unit tests pass; full request/response, persisted record, ledger, inventory and cross-client effect reconciliation remain **PARTIAL**.

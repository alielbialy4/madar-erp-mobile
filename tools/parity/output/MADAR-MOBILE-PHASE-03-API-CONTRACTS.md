# MADAR Mobile — Phase 03: API Contracts & Networking Stabilization

Date: 2026-12-08
Status: **PARTIAL** (shared transport, error normalization, and confirmed endpoint mismatches fixed and unit-tested; native Android/iOS runtime acceptance remains blocked by missing local SDK/Xcode/device).

## Repositories & SHAs
- **Backend**: `42ab5bdc0d4482ed87ca397531881ea7fd7f45ac` (`/Volumes/UGREEN/ERP/madar-back`)
- **Web**: `cdf830d53639e715d5271545dba2cb06ea6cfeff` (`/Volumes/UGREEN/ERP/front`)
- **Mobile**: `/Users/alielmetwaly/.codex/worktrees/phase-01/madar-erp-mobile` (`main`)

## Confirmed & Corrected Mismatches
1. **Payments ledger & safe-totals endpoints (`src/api/payments.ts`)**:
   - Mobile called `/mcp/invoices/payments/list` and `/mcp/invoices/safe-totals`.
   - Backend `routes/api.php` exposes `/invoices/payments/list` and `/invoices/safe-totals`.
   - Corrected both paths in `paymentsAPI`.
2. **Dynamic `Accept-Language` & header hygiene (`src/api/client.ts`)**:
   - `Accept-Language` was hardcoded to `'ar'` at client creation; now resolved dynamically per request from `i18n.language` (`ar` | `en` | `fr`).
   - `X-Tenant-Slug` and `Authorization` are explicitly deleted when unset.
   - `X-Branch-Id` now normalizes `'all'`, `'null'`, `'undefined'`, and `''` via `normalizeBranchId()` (`src/api/context.ts`) and falls back to `session.user.current_branch_id` when `activeBranch` is not yet hydrated.
3. **Stale-response & 401 race-condition guards (`src/api/client.ts`)**:
   - Added per-request context snapshot (`tenantSlug`, `branchId`, `token`); responses arriving after a tenant, branch, or session change are rejected with `StaleContextError` (`code: 'STALE_CONTEXT'`).
   - Deduplicated concurrent 401 `unauthorizedHandler()` invocations and excluded `/auth/login` 401s from triggering session-expiry logout.
   - Added `headers` support to `del()` and guarded `formData.has` in `putMultipart()` for React Native `FormData` compatibility.
4. **Unified HTTP & network error normalization (`src/utils/errors.ts`)**:
   - Added explicit handling for `400`, `404`, `409` (preserving `data` & `code`), `429`, `5xx`, `ERR_CANCELED`, and `STALE_CONTEXT`.

## Validation Results
- `npm run typecheck`: **PASS**
- `npm run test:unit`: **PASS**
- `npx tsx src/api/clientAndErrors.spec.ts`: **PASS**
- Focused ESLint (`src/api/context.ts`, `src/api/client.ts`, `src/api/payments.ts`, `src/utils/errors.ts`, `src/api/clientAndErrors.spec.ts`): **PASS** (0 errors, 0 warnings)
- `npm run test:supplier-payment-contract`: **PASS**
- `npm run test:product-parity-contract`: **PASS**
- `npm run test:offline-sync-safety`: **PASS**
- `npm run check:locales`: **PASS**
- `npm run check:colors`: **PASS**
- `npm run check:ui`: **PASS**

## Remaining Blockers
- Native Android/iOS runtime acceptance (no Java/Android SDK/adb/emulator, no full Xcode/simctl).
- Live QA tenant runtime verification against `mobile-phase02-qa-20261208`.

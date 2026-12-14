# MADAR Mobile — Phase 04: Authentication, Security, Tenant Isolation, Branch Access, Permissions & Subscription Parity (Remediated)

Date: 2026-12-08
Status: **PARTIAL** (serialized session persistence, generation fences, store/interceptor regressions, and one synthetic Chromium cashier session verified; multi-branch/tenant authorization matrix and native runtime acceptance remain open).

## Security & Isolation Fixes
1. **Serialized `SecureStore` persistence & session-epoch guards (`src/store/authStore.ts`)**:
   - Added `enqueueSessionStorage` + `persistSession(session, expectedEpoch)` so overlapping `login()`, `refreshMe()`, `logout()`, and `clearLocalSession()` calls cannot interleave or write stale credentials after a newer login/logout.
   - `logout()` now increments `sessionEpoch` and clears local session storage immediately before firing best-effort `/auth/logout`.
2. **Branch-store epoch & revoked-branch cleanup (`src/store/branchStore.ts`)**:
   - Added `branchEpoch` to `loadBranches()` and `clear()`, reset `autoSingleBranchBootstrapped` on `clear()`, and removed revoked `activeBranch` entries from `AsyncStorage` when no longer present in `branchesAPI.listAccessible()`.
3. **Runtime Race & Permission Regression Suites**:
   - `src/store/authAndBranchRaces.spec.ts`: exercises real `useAuthStore` and `useBranchStore` for overlapping `login` A vs `login` B, `logout` during `refreshMe`, and revoked-branch cleanup in `AsyncStorage`.
   - `src/api/clientInterceptors.spec.ts`: exercises real `apiClient` 401 session-isolation and branch-context guards.
   - `src/utils/permissions.spec.ts`: covers `hasPermission`, `hasRole`, `canUseGlobalView`, `canAccessBranchOperationalDashboard`, and `hasFeature`.
   - All three suites are wired into `package.json` `test:unit` so CI executes them automatically.

## Deep recovery update — 2026-12-08 (supersedes earlier implementation and blocker notes)

- Current code adds generation-fenced credentials/branch context, a shared serialized storage transaction helper, a logout invalidation tombstone for failed SecureStore cleanup, captured-token revocation, stale mutation outcome classification, and authorized-branch fail-closed behavior.
- Deterministic production-store/client regressions cover overlapping login, logout during refresh/network failure, partial AsyncStorage/SecureStore writes, delayed same-token 401 handling, concurrent 401 dedupe, A→B→A branch identity, branch list/switch overlap, and old-session switches racing replacement login. Focused independent review confirmed the branch/bootstrap queue fix.
- Runtime proof is narrower than mocks: one cashier session loaded an authorized branch and current shift; UI logout was confirmed by removal of the issued token row. The full role matrix, denied branch, tenant A→B data boundary, follow-up use of the revoked bearer, and network-loss logout remain unverified. Phase 04 remains **PARTIAL**.

## Continuation update — 2026-12-08

- The isolated local QA Backend and visible Expo Web/Chromium session are available. One synthetic cashier login, authorized branch/current-shift reads, and visible logout were exercised; a read-only lookup confirmed the issued token row was absent after logout. Credentials and token values were not saved in the repository.
- Runtime scope is one tenant and one branch. A second branch, denied-branch attempt, tenant-to-tenant authenticated record isolation, subscription denial matrix, and protected request using the revoked bearer remain unverified. The optional tenant theme endpoint returned 403 during bootstrap.
- Deterministic store/Axios permission and race tests pass, including a global-view shift-open request carrying explicit target branch scope. Phase 04 remains **PARTIAL**; no financial or inventory operation was submitted.

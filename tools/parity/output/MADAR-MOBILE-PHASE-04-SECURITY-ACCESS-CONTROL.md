# MADAR Mobile — Phase 04: Authentication, Security, Tenant Isolation, Branch Access, Permissions & Subscription Parity (Remediated)

Date: 2026-12-08
Status: **PARTIAL** (serialized SecureStore persistence queue, session-epoch race guards, branch-epoch & revoked-branch storage cleanup, and runtime store/interceptor/permission tests verified; native Android/iOS runtime acceptance and live QA Backend verification remain blocked by missing local SDK/Xcode and local `back.test` returning HTTP 502).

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
- Runtime proof is narrower than mocks: valid QA tenant resolution and invalid-login 422; unauthenticated protected route 401; unknown tenant 404. Effective per-role permissions, authenticated branch isolation, tenant A→B data boundaries, and server-side old-token revocation were not exercised. Phase 04 remains **PARTIAL**.

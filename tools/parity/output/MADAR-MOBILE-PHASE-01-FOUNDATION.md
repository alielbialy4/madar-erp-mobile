# MADAR Mobile Phase 01 foundation

Status: **PARTIAL; native and cross-client persistence acceptance is BLOCKED by unavailable test infrastructure.** This is a continuing baseline, not a claim that all future gaps have been discovered.

## Repositories and branch policy

| Platform | Canonical local repository | Branch and source at verification | State |
| --- | --- | --- | --- |
| Backend | `/Volumes/UGREEN/ERP/madar-back` | `main`; see implementation checkpoint | fetched from `origin/main` during parity discovery |
| Web | `/Volumes/UGREEN/ERP/front` | `main`; see implementation checkpoint | fetched from `origin/main` during parity discovery |
| Mobile | `/Volumes/UGREEN/ERP/madar-erp-mobile` | clean original checkout preserved; Phase 01 changes are in the attached `main` worktree | no feature branch created |

Exact SHAs and final validation results are in `MADAR-MOBILE-IMPLEMENTATION-CHECKPOINT.json`. The original Mobile checkout contained unrelated work on `cert/mobile-final-independent-verification`; it was left untouched. Work was performed in `/Users/alielmetwaly/.codex/worktrees/phase-01/madar-erp-mobile`, attached to this chat and checked out on `main`.

## Baseline and focused correction

- Installed the exact lockfile with ordinary `npm ci` under Node `22.13.0`; installation completed successfully. The local default Node runtime is `22.12.0` while the project requires `>=22.13.0`, so reproducible validation used the supported Node version.
- Added AST-based discovery using PHP-Parser and the TypeScript compiler API, machine-readable source fingerprints/drift and key-level registers, an executable `parity:discover` / `parity:check` command, and a focused CI contract gate. See `scripts/parity/README.md` for exact behavior and limitations.
- Product/raw-material pilot: Mobile previously rebuilt the `specs` object from its own visible fields while Backend update replaced the stored JSON object. The Mobile form now preserves unedited scalar/null spec properties and emits intentional clear/zero values. It also supports non-base unit selling prices, which Backend validates/persists and Web submits but Mobile previously omitted.
- Automated request serialization regression covers unknown spec preservation, explicit null, empty, zero, omission, and optional unit price validity. This does not prove the server response or persisted cross-client behavior.
- Additional high-risk containment: POS catalog state now retains the server-signed `service_charge_policy_snapshot`, and the offline checkout path stamps it onto the queued receipt only; online checkout payloads are unchanged. Mobile now retains pending POS/mutation/table queues on logout cleanup, tags new rows with user/tenant ownership, and fails closed for foreign or unowned queue rows when displaying or synchronizing. The FIN-1 shift-close deferred-adjustment response now produces a localized warning. These items remain PARTIAL until native and Backend-effect verification is available.
- Structured offline conflicts now preserve Backend conflict codes/actions and remain ineligible for retry unless the Backend explicitly permits `retry_unchanged`. No historical recovery flag was enabled.
- `tsx` is now a lockfile-pinned development dependency used directly by the existing test scripts, so tests do not rely on an undeclared transient executable.

## Checks and evidence

Final exact check commands and results are in the checkpoint. Node 22.13.0 was selected because the local default is 22.12.0 and the project requires `>=22.13.0`. The complete unit suite (including printing regressions), product, offline-safety, supplier-payment, and parity-discovery tests passed, as did TypeScript, focused ESLint, color tokens, and UI adoption. Full repository ESLint still fails on the pre-existing broad baseline, recorded in the checkpoint. No automatic dependency remediation was applied.

Historical audit at the initial baseline found 33 dependency advisories. The latest compatible lockfile audit reports 6 (1 high, 5 moderate, 0 critical); the direct Zod high advisory and compatible major migration review remain open.

## Explicitly blocked evidence

- No Android SDK/`adb` or native Android project directory was available in the clean Mobile main worktree.
- No usable iOS simulator toolchain was available (`xcrun simctl` was unavailable and `xcodebuild` was not a functioning developer tool); the clean main worktree has no native iOS directory.
- The synthetic local QA tenant and account are available and were exercised through visible UI. No customer or production data was used. Cross-tenant and second-branch denied-access proof remains open.
- No physical QA printer was connected. Printer source/tests were preserved and software regressions are tracked; hardware output remains unverified.
- Printer profiles and print jobs currently do not survive session cleanup. Phase 01 leaves this behavior unchanged pending explicit tenant/device ownership and migration tests; see the printing baseline and defect register.

Therefore native startup/session restore, native navigation/lifecycle, broader device layouts, product create/edit persistence, complete effective permissions, financial/inventory effects, and physical printing remain **BLOCKED or NOT TESTED**, not certified. Re-run full source discovery and phase-specific runtime verification before every later implementation phase.

## Deep recovery update — 2026-12-08 (supersedes earlier runtime/audit notes)

- The session hardening source commit `558cef9518dabf06b3355272505d9b7ea4719e60` was verified on `main`; Mobile main has since advanced to `fc523c7f819ae8062d94b4d25c62ef9399681f23`.
- Session cleanup and auth persistence now share a serialized storage transaction boundary; logout revokes with the captured old bearer even when local secure deletion fails; bootstrap refuses an invalidated persisted token. Deterministic login/logout/refresh and partial-write regressions pass.
- Branch switching is serialized per session generation. Same-session branch loads wait for pending switches and re-read committed stored context; a replacement session is not blocked by old work. The independent focused review found no remaining actionable issue in this path.
- A disposable QA tenant is isolated. Current Chromium evidence includes invalid-login validation (422), a synthetic cashier session with authorized branch/current-shift reads (200), visible Dashboard/POS navigation, and UI logout followed by read-only confirmation that the issued token row was removed. No business transaction or entity write was created; see the security/runtime evidence.
- Current dependency audit is 5 advisories (5 moderate, 0 high, 0 critical). Full lint is 117 errors / 0 warnings across 827 files; changed-source findings are on prior lines. Phase 01 remains **PARTIAL**.

## Continuation update — 2026-12-08

- Current Mobile source commit `fc523c7f819ae8062d94b4d25c62ef9399681f23` is on `main` and was verified on `origin/main`. The original checkout and unrelated work remain preserved.
- Visible Chromium QA now authenticates one synthetic cashier; branch and shift reads returned 200, the Dashboard and POS opened at 1280px/390px, and UI logout removed the issued token row. POS cart was inspected without checkout; no business transaction was created.
- TypeScript and all 42 unit spec files pass. Full ESLint is 117 errors/0 warnings across 827 files; changed-source lint findings are on pre-existing lines, with no findings on added lines.
- Current AST inventory: 724 Backend routes, 675 Web services, 466 Mobile services, 657 field rows (34 statically missing), 812 conditional fields and 1,469 unresolved items. This is still partial evidence, not phase acceptance.
- Cross-tenant and multi-branch authorization, business-record/ledger/inventory reconciliation, all-screen acceptance, native runtime, printer, and dependency audit remain open. See the consolidated report and checkpoint.

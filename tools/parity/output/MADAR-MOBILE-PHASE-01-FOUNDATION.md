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

The final audit found 33 dependency advisories (1 low, 16 moderate, 14 high, and 2 critical), including `cross-spawn` and `shell-quote`. Npm marks several fixes available, but the framework dependency tree was not automatically remediated; review compatibility separately.

## Explicitly blocked evidence

- No Android SDK/`adb` or native Android project directory was available in the clean Mobile main worktree.
- No usable iOS simulator toolchain was available (`xcrun simctl` was unavailable and `xcodebuild` was not a functioning developer tool); the clean main worktree has no native iOS directory.
- No identified disposable QA tenant, authorized test account, or live API host was available for a Web-created, Mobile-edited, independently persisted entity fixture. No customer or production data was used.
- No physical QA printer was connected. Printer source/tests were preserved and software regressions are tracked; hardware output remains unverified.
- Printer profiles and print jobs currently do not survive session cleanup. Phase 01 leaves this behavior unchanged pending explicit tenant/device ownership and migration tests; see the printing baseline and defect register.

Therefore application startup, login, session restore, branch selection, native navigation, keyboard/safe-area/back/background/rotation, device layouts, product create/edit persistence, effective permissions, financial/inventory effects, and physical printing are **BLOCKED or NOT TESTED**, not certified. Re-run full source discovery and phase-specific runtime verification before every later implementation phase.

## Deep recovery update — 2026-12-08 (supersedes earlier runtime/audit notes)

- Validated Mobile source commit: `1d851f8743f18f4d4bebaf462e2c4311dea0a67b` on `main`, verified on `origin/main`.
- Session cleanup and auth persistence now share a serialized storage transaction boundary; logout revokes with the captured old bearer even when local secure deletion fails; bootstrap refuses an invalidated persisted token. Deterministic login/logout/refresh and partial-write regressions pass.
- Branch switching is serialized per session generation. Same-session branch loads wait for pending switches and re-read committed stored context; a replacement session is not blocked by old work. The independent focused review found no remaining actionable issue in this path.
- The disposable QA tenant is now identified and isolated. Runtime evidence is limited to an invalid synthetic login submission (HTTP 422), an unauthenticated protected-route denial (401), and an unknown-tenant denial (404); no successful login or persisted business entity was verified. See `MADAR-MOBILE-SECURITY-RUNTIME-EVIDENCE.json`.
- Current dependency audit is 6 advisories (5 moderate, 1 high, 0 critical) after compatible lockfile updates; the high Zod fix requires a major upgrade. Full lint is 159 errors / 43 warnings across 826 files; changed paths have no lint findings. Phase 01 remains **PARTIAL**.

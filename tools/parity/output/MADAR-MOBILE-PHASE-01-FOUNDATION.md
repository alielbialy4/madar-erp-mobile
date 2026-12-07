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

- Installed the exact lockfile with `npm ci --ignore-scripts`. The local Node runtime was `22.12.0` while the project requires `>=22.13.0`; Metro/RN packages also report engine constraints. Installation completed, but use the supported Node version for reproducible validation.
- Added AST-based discovery using PHP-Parser and the TypeScript compiler API, machine-readable source fingerprints/drift and key-level registers, an executable `parity:discover` / `parity:check` command, and a focused CI contract gate. See `scripts/parity/README.md` for exact behavior and limitations.
- Product/raw-material pilot: Mobile previously rebuilt the `specs` object from its own visible fields while Backend update replaced the stored JSON object. The Mobile form now preserves unedited scalar/null spec properties and emits intentional clear/zero values. It also supports non-base unit selling prices, which Backend validates/persists and Web submits but Mobile previously omitted.
- Automated request serialization regression covers unknown spec preservation, explicit null, empty, zero, omission, and optional unit price validity. This does not prove the server response or persisted cross-client behavior.
- Additional high-risk containment: POS catalog state now retains the server-signed `service_charge_policy_snapshot`, and the offline checkout path stamps it onto the queued receipt only; online checkout payloads are unchanged. Mobile now retains pending POS/mutation/table queues on logout cleanup, tags new rows with user/tenant ownership, and fails closed for foreign or unowned queue rows when displaying or synchronizing. The FIN-1 shift-close deferred-adjustment response now produces a localized warning. These items remain PARTIAL until native and Backend-effect verification is available.
- Structured offline conflicts now preserve Backend conflict codes/actions and remain ineligible for retry unless the Backend explicitly permits `retry_unchanged`. No historical recovery flag was enabled.
- `tsx` is now a lockfile-pinned development dependency used directly by the existing test scripts, so tests do not rely on an undeclared transient executable.

## Checks and evidence

Final exact check commands and results are in the checkpoint. Node 22.13.0 was selected because the local default is 22.12.0 and the project requires `>=22.13.0`. The complete unit suite (including printing regressions), product, offline-safety, supplier-payment, and parity-discovery tests passed, as did TypeScript, focused ESLint, color tokens, and UI adoption. Full repository ESLint still fails on the pre-existing broad baseline, recorded in the checkpoint. No automatic dependency remediation was applied.

The final audit found 32 dependency advisories (1 low, 15 moderate, 14 high, and 2 critical), including `cross-spawn` and `shell-quote`. Npm marks several fixes available, but the framework dependency tree was not automatically remediated; review compatibility separately.

## Explicitly blocked evidence

- No Android SDK/`adb` or native Android project directory was available in the clean Mobile main worktree.
- No usable iOS simulator toolchain was available (`xcrun simctl` was unavailable and `xcodebuild` was not a functioning developer tool); the clean main worktree has no native iOS directory.
- No identified disposable QA tenant, authorized test account, or live API host was available for a Web-created, Mobile-edited, independently persisted entity fixture. No customer or production data was used.
- No physical QA printer was connected. Printer source/tests were preserved and software regressions are tracked; hardware output remains unverified.
- Printer profiles and print jobs currently do not survive session cleanup. Phase 01 leaves this behavior unchanged pending explicit tenant/device ownership and migration tests; see the printing baseline and defect register.

Therefore application startup, login, session restore, branch selection, native navigation, keyboard/safe-area/back/background/rotation, device layouts, product create/edit persistence, effective permissions, financial/inventory effects, and physical printing are **BLOCKED or NOT TESTED**, not certified. Re-run full source discovery and phase-specific runtime verification before every later implementation phase.

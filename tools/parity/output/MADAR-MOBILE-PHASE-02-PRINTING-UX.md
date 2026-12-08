# MADAR Mobile Phase 02 — Printer setup and persistence

## Verdict

**PARTIAL.** The simplified native setup and management source is implemented, the existing output engine is preserved, owner/branch isolation and migration guards have automated regressions, and the validated source commits are on `main`. Native UI, real-store upgrade, Web/Mobile runtime parity, and physical printer acceptance are blocked by the unavailable toolchain and hardware documented in [the native QA baseline](MADAR-MOBILE-NATIVE-QA-BASELINE.md).

Phase 01 remains **PARTIAL**. Its original 1,451 unresolved items remain an active backlog; the latest rediscovery reports 1,464 unresolved items after adding newly detected scope. The latest broad matrices still report structure current and runtime parity partial.

## Repository and source snapshots

| Platform | Repository `main` SHA at verification | Relevant source snapshot | Status |
| --- | --- | --- | --- |
| Backend | `42ab5bdc0d4482ed87ca397531881ea7fd7f45ac` | `16338c560eb2a8bb14741a0cce6e06b5c7bf59c3` | `main`, synchronized, relevant source clean |
| Web | `cdf830d53639e715d5271545dba2cb06ea6cfeff` | `d1b14d0399b9e8f488b3a356d4381e1f191d7f79` | `main`, synchronized, relevant source clean |
| Mobile | `4a83c0acb207554acfc5e9d17d5210075ca301ce` | `4a83c0acb207554acfc5e9d17d5210075ca301ce` | validated source commit on `main`, pushed and verified |

Mobile implementation commits: `f0f2d8a6e717939e2bc511d854cfd67bfbbd6baf` (printer UX and ownership), `2eb3b1f49705918122b2782b8d73cda8d722f24b` (CI runner correction and branch kitchen focus refresh), `c216b89f3436e06d55d92ef8d6102a10050d5ccb` (legacy profile fixture regressions), `6ff8fbfbbeed086a6070fd1177bee81059cad177` (local-only cleartext policy), `a5bdee9791efb4da92ed8337cb51bbde1fd82f38` (include dynamic Expo config in printer fingerprints), and `4a83c0acb207554acfc5e9d17d5210075ca301ce` (persist printer feature/permission/data-preservation evidence in rediscovery). No force push or branch-protection bypass was used. The original dirty UGREEN Mobile checkout and unrelated Backend/Web worktrees were left untouched.

## Previous experience and new flow

The profile editor exposed transport, text/raster, encoding, code-page, and line-width details in the ordinary form. Profiles, queue, troubleshooting, branch settings, and server kitchen-printer records had separate entry points. Session cleanup removed printer profiles and queued jobs because their ownership was not explicit.

The main printer-management screen now links configured profiles, add/test/edit/enable/disable actions, the print queue, and troubleshooting. Empty state has one primary Add printer action. Cards show connection, width, role/purpose, branch/shared scope, enabled state, resolved receipt default where applicable, and stored test/transport evidence. “Sent” and “physical output confirmed” remain distinct. Deactivation retains profile identity and queue references.

Setup uses six native steps: connection; printer selection/details; paper width; supported purpose; user-initiated test; review/save. Network setup uses manual address entry and compatible port 9100. Android Bluetooth uses the supported paired-device path and requests permission only within that path. iOS system printing uses its existing picker. The UI does not claim universal discovery. Existing 58/80 mm selection, branch assignments, role resolution, and safe platform defaults remain in use.

Technical text/raster mode, encoding, code-page values, characters per line, cut behavior, and compatibility details are placed under Advanced Settings. Editing a simple field merges the existing profile; omission keeps existing data, explicit null clears nullable connection details, and unknown stored fields are preserved. Existing shared profiles remain shared. The editor does not rewrite historical profiles to adopt new defaults.

## Field inventory and contract boundary

The generated [printer configuration matrix](MADAR-MOBILE-PRINTER-CONFIGURATION-MATRIX.json) is rebuilt from the current full Mobile and Web TypeScript trees, PHP-Parser Backend validation/resource extraction, current printer form defaults/writes/conditions, and native/config fingerprints. It lists 26 Mobile profile keys, 19 print-job keys, and 22 form conditional branches. These are discovered source counts, not a claim that all dynamic runtime cases have been exercised.

Printer profiles are device-local native transport configuration, not a Backend database DTO. Backend `KitchenPrinter` routing metadata remains a separate branch-scoped contract and maps to a local profile where supported. Static comparison found the eight Web create request properties aligned with Backend store validation; Backend update locks branch ownership and the Web update builder omits `branch_id`. Effective authorization, headers, request/response behavior, and persistence remain untested in live clients.

Per-field source paths, TypeScript type, optional/nullability, enum values, form-state mapping, write expressions, defaults, references, and AST limitations are in the generated matrix. Dynamically selected platform behavior is listed as unresolved until runtime execution.

## Ownership, migration, and queue integrity

Profiles use tenant plus persistent device-installation scope and are shared between authorized employees on that same tenant/device. Jobs and diagnostics add the employee ID because their records contain customer and financial data. Jobs snapshot branch/global-view context and the original receipt payload. Accessible branch checks and owner/branch rechecks guard queued execution.

Ambiguous legacy profiles/jobs remain in their original source keys and are excluded from normal reads. A manager must review and explicitly confirm ownership before claim. Profile claims preserve IDs and unknown/custom fields. Legacy job claims preserve the original payload and business identity, assign the confirmed current scope, mark uncertain work failed, and never print during recovery. Repeated claims are idempotent; same-owner retry handles an interrupted scoped write. Profile “remove” is deactivation.

Queue retry requires explicit duplicate-output confirmation, keeps the original payload and sale ID, and rejects a mismatched branch or owner. Stale “printing” jobs become failed for inspection rather than automatic replay. The application cannot prove exactly-once physical printing over the current printer protocols.

Automated tests cover profile edit preservation, explicit null versus omitted values, false settings, custom TCP/Arabic/code-page values, unknown future fields, five legacy fixture classes (TCP text/raster, Bluetooth, AirPrint, disabled), shared and branch scope, tenant and same-tenant employee behavior, permission denial, interrupted claims, queue payload/business identity preservation, duplicate confirmation, stale delivery quarantine, and execution snapshot changes. These use controlled storage stubs and pure guard tests; they do not substitute for native AsyncStorage or UI acceptance. See [migration evidence](MADAR-MOBILE-PRINTER-MIGRATION-EVIDENCE.json) and [ownership matrix](MADAR-MOBILE-PRINTER-OWNERSHIP-MATRIX.json).

## Engine preservation and regressions

No ESC/POS text/raster builder, Arabic shaping/encoding path, receipt renderer/capture, native printer module, Bluetooth/TCP/AirPrint transport, or printer queue transport implementation was rewritten. Changes around `printEngine` and queueing snapshot owner/branch context; error wrapping preserves socket error codes for localized setup outcomes. Existing role resolution and branch binding remain authoritative. Diagnostics adds concise connection help while retaining technical troubleshooting.

The complete Mobile unit suite passes, including receipt generation, Arabic encoding, raster, TCP queue/write/pool, diagnostics, print-path resolution, profile/queue lifecycle and error classification. No production sale, payment, inventory mutation, or financial reprint effect was run; job retry preserves the existing transaction identity by unit assertion. Physical output and actual printed content remain **BLOCKED**.

## QA and security disposition

An isolated disposable Backend QA tenant and synthetic owner/cashier/branch were provisioned using the established local workflow. It was not used for a native or Web session. macOS resolves `back.test` to loopback and receives HTTP 404 at the API root; emulator mapping, authentication, or business endpoints were not verified. Credentials remain outside the repository. Native Android/iOS toolchains and an authorized printer are unavailable; no SDK download or EAS build was initiated.

The lockfile received narrow compatible updates within existing ranges: Axios 1.16.1 → 1.22.0; `cross-spawn` 7.0.6 → 7.1.2; `shell-quote` 1.8.3 → 1.12.0, plus selected compatible transitive patches. `npm audit fix --force` and an Expo train upgrade were not used. The clean-install audit now reports 17 advisories (0 critical, 2 high, 14 moderate, 1 low); production-scope audit reports 11 (2 high, 8 moderate, 1 low). Remaining high findings are `@expo/cli` 57.0.28 in the Expo toolchain and direct `zod` 3.25.76 with a major-version-only fix; both need separate compatibility work.

The existing Expo config had enabled Android cleartext traffic for every build. It now enables HTTP only for explicit local QA hosts (`back.test`, localhost/loopback, or the Android emulator host gateway). Expo config checks show the EAS preview/production HTTPS URL resolves with `usesCleartextTraffic=false`, while the local dev URL resolves `true`; the regression rejects remote HTTP and fails closed without a URL. Existing iOS local-network ATS scope remains for printer access.

Full ESLint reports 187 errors and 45 warnings across 819 files. The changed printer paths pass focused ESLint; the printing-related unused import and set-state-in-effect issue in the branch kitchen screen were corrected. No broad rule suppression was added.

## Validation and CI

The local clean `npm ci` passed under Node 22.13.0. TypeScript, full unit/printing suite, supplier-payment contract, product parity contract, offline sync safety, parity-discovery specs, locale, color-token, UI adoption, printer mobile field freshness, Expo local-network policy, printer full discovery/check, and full cross-repository `parity:discover`/`parity:check` passed. The full lint exit remains nonzero as reported above. CI initially exposed an existing workflow issue that invoked a global `tsx`; the workflow now invokes `./node_modules/.bin/tsx`. GitHub checks for source SHA `4a83c0ac` completed successfully: Mobile Parity Unit Gate run `47982227815`, Mobile Financial PR Gate run `47982227724`, and Mobile Supplier Payment Gate run `47982227763`. The successful parity gate also ran on `2eb3b1f4` and `a5bdee97`.

The parity command fetches each repository's `origin/main`, discovers AST-visible routes/contracts/forms/permissions/flags/navigation/state/locales, preserves previously missing inventory entries, writes eight broad matrices, then writes the printer matrix. `npm run parity:check` reruns the focused contracts and discovery in read-only check mode; it reports source readiness and unresolved runtime scope. `npm run parity:printing:mobile-check` compares every `PrinterProfile` and `PrintJobRecord` property against the manifest for CI. The printer generator explicitly records dynamic/native gaps; it does not claim complete automation.

## Limitations carried forward

- Android/iOS app startup, login/session restore, branch selection, keyboard, safe areas, back behavior, backgrounding, rotation, phone/tablet layouts, RTL, French/English UI rendering, light/dark mode, and accessibility remain **BLOCKED**.
- Real AsyncStorage/SecureStore migration, account/tenant switch, logout during an active printer job, and job recovery after process termination remain **NOT TESTED**.
- Web-created profile preservation through the rendered native editor and authoritative backend persistence remain **NOT TESTED**; local profiles do not themselves map to a Backend DTO.
- Web/Backend kitchen printer CRUD and branch authorization were statically discovered but not executed against the disposable tenant.
- TCP, Bluetooth, AirPrint, 58/80 mm, Arabic/English output, cutting, duplicate paper output, and printer firmware compatibility remain **BLOCKED** pending an authorized device and printer.
- Financial ledger, inventory movement, historical report, or reprint side effects were not independently verified in runtime.
- Full lint and 17 dependency advisories remain open as enumerated above.

Phase 02 does not certify all printing workflows or begin Phase 03. The current status is **PARTIAL**, with native and hardware acceptance explicitly blocked.

## Deep recovery update — 2026-12-08 (supersedes stale CI/audit/runtime notes)

- Printer configuration discovery was regenerated against Mobile source `1d851f8743f18f4d4bebaf462e2c4311dea0a67b`: 26 profile fields, 19 print-job fields, and 3 Backend validation methods. `parity:printing:mobile-check` passes. The printer freshness check initially reported the matrix stale; regeneration completed and must be rechecked after the evidence commit.
- Expo Web ran against the isolated local QA Backend. The only rendered/operated screen was Arabic login; no printer UI, profile migration, real printer transport, or persisted print job was exercised.
- Current audit and lint results are in `MADAR-MOBILE-PHASE-01-05-DEEP-CERTIFICATION.md`; prior counts in this report are historical. Native device and physical printer acceptance remain **BLOCKED**.

## Continuation update — 2026-12-08

- Printer inventory was regenerated against Mobile source `558cef9518dabf06b3355272505d9b7ea4719e60`: 26 profile fields, 19 job fields, 3 Backend validation methods. The discovery run completed with Backend, Web, and Mobile main synchronized to origin; source readiness passes while runtime parity remains partial.
- Authenticated cashier UI testing did not open printer setup or exercise native storage/transport. No physical print, queue persistence, migration, or duplicate-output claim is made. Native and hardware acceptance remain blocked.

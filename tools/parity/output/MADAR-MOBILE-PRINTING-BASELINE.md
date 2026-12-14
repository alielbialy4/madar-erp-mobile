# MADAR Mobile printing baseline

Historical Phase 01 source baseline, captured before Phase 02. The session-cleanup risk described below was addressed in the Phase 02 implementation with tenant/device/profile and tenant/device/employee/job scopes plus explicit legacy recovery. Native persistence and account-switch behavior are still blocked; see [Phase 02 printing evidence](MADAR-MOBILE-PHASE-02-PRINTING-UX.md) and [the ownership matrix](MADAR-MOBILE-PRINTER-OWNERSHIP-MATRIX.json).

Status: source inspection and automated regression baseline. No physical printer was connected during this phase; hardware behavior is not certified.

## Existing implementation to preserve

- `src/services/printing/printEngine.ts` routes receipt, kitchen, shift, refund, and test-print work to supported paths and printer roles.
- ESC/POS text and image builders, Arabic text shaping/encoding, receipt view capture, raster conversion, and TCP transport are implemented under `src/services/printing/`.
- Android TCP image printing uses `modules/madar-thermal-printer`: React Native capture → Kotlin base64/bitmap conversion → monochrome raster → ESC/POS raster command → persistent TCP socket. The module also exposes diagnostics and chunk benchmarks.
- Existing connections include network TCP, Android Bluetooth, iOS AirPrint, vendor SDK placeholder, and disabled profiles. Actual availability is platform/capability dependent. The product does not have universal Bluetooth or network discovery.
- Profiles retain ID, name, role, connection type/details, branch scope, paper width, print mode, encoding/code-page settings, line width, cut setting, and enabled state in app storage. Branch filtering includes shared legacy profiles; the strict branch screen migrates legacy branch assignment.
- Print queues store a printer profile ID and payload snapshot, status, attempts, and errors. Retry/recovery, TCP connection/write queues, and diagnostics already have focused tests.
- Current logout/login session cleanup removes `madar.print.profiles` and `madar.print.jobs` because these records do not carry explicit tenant/device ownership. Phase 01 did not preserve them across sessions: doing that without ownership metadata could expose or route jobs through another tenant's printer. The printing UX migration phase must resolve scoped retention and test upgrade/logout fixtures before changing this lifecycle.
- Existing management surfaces include printer profiles, profile editing, queue, diagnostics, branch print settings, and kitchen printers. Profile editing currently exposes technical mode and encoding choices before its advanced section, creating avoidable setup complexity.

## Regression coverage observed

The existing unit suite includes ESC/POS builder/raster, Arabic text preparation and encoding, receipt raster/capture, TCP write flush/queue/pool, diagnostics, profiles, print-path resolution, queue timeout/recovery, and shift summary payload tests. The Phase 01 run result is recorded in `MADAR-MOBILE-PHASE-01-FOUNDATION.md` and the persistent checkpoint.

These tests exercise software boundaries. They do not certify Bluetooth discovery, a real printer's firmware behavior, paper feed/cutting, Arabic output on specific hardware, physical receipts, or network conditions. Keep physical QA separate and use an authorized QA printer.

## Migration and safety constraints

Do not reset or rewrite stored profiles to simplify the UI. Preserve profile IDs, role, branch assignment, IP/port or Bluetooth/AirPrint identity, paper width, mode, encoding/code-page settings, custom profiles, and queued jobs. Resolve tenant/device ownership before changing the current session-cleanup behavior. Existing `migrateLegacyProfilesToBranch` and `migratePrinterEncodingV2` are one-time, idempotent migrations that must remain covered by representative upgrade fixtures. Never cause a test or migration to print a receipt automatically or duplicate a customer receipt.

Configuration simplification is a presentation and guided-defaults project. It is not evidence of a transport defect and does not authorize an ESC/POS, Arabic rendering, native module, Bluetooth, TCP, AirPrint, queue, or retry rewrite.

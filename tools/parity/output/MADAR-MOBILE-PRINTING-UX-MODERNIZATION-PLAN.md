# MADAR Mobile printer setup simplification plan

Status: the six-step setup, management, queue, troubleshooting, and profile-scoping changes are implemented on Mobile `main`. This document remains the design and acceptance checklist; native and physical acceptance are blocked. See [Phase 02 printing evidence](MADAR-MOBILE-PHASE-02-PRINTING-UX.md).

## Employee setup flow

1. Choose a supported connection type for this device and platform.
2. Select a discovered printer only where the installed native path actually supports discovery; otherwise show guided manual steps. Network TCP asks for an address and port. Android Bluetooth may require a MAC address. iOS AirPrint uses the system print picker and is not silent printing.
3. Choose 58 mm or 80 mm where the selected path supports it; suggest the compatible default without changing an existing profile.
4. Assign a purpose already supported by the application: cashier/customer receipt, kitchen, bar, shift, or report.
5. Print a clearly labeled test receipt and show the last test result with actionable error text.
6. Save and finish.

## Normal management screen

Show printer name, connection, role, paper width, enabled/default assignment where represented by the current product, last test status, and direct Test, Edit, and safe Remove/Deactivate actions. Preserve all existing role mappings and the current semantics for shared and branch-scoped profiles. Confirm before removing a profile that has queued jobs or active assignments; do not discard those jobs silently.

## Advanced settings

Move encoding, code-page preset/table, characters per line, cut behavior, and other supported transport-specific choices behind a separate Advanced Settings section. Keep existing custom profiles editable and retain their exact stored values. Use the current compatible behavior as the default for new profiles; do not force a migration or mass-edit existing settings.

## Implementation sequence and acceptance

1. Inventory profile persistence, all print callers and role resolution, native capability gates, migrations, branch/device assignment, and queue references again at phase start.
2. Add migration fixtures for representative legacy text/raster, TCP, Bluetooth, AirPrint, custom code-page, branch-scoped, shared, disabled, and queued configurations. Assert byte-for-byte preservation of fields not intentionally introduced by an explicit migration.
3. Build the guided setup and simplified management UI on top of existing profile and print services. Keep transport code unchanged unless a reproducible defect is found.
4. Run all printer regression tests, TypeScript, lint, locale/UI/token checks, Android/iOS builds available to the phase, and the printer-profile upgrade fixtures.
5. Exercise test print through an authorized QA device and physical printer. A test receipt must be explicit and user initiated; never print during migration or upgrade.
6. Verify Arabic and English, RTL/LTR, light/dark modes, phone/tablet layout, safe areas, keyboard handling, and platform-specific permissions. Request Bluetooth permission only when the chosen Android path requires it.

No claim of discovery capability, successful physical printing, or migration safety is made until runtime/device evidence is attached to the feature register.

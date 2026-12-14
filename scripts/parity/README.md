# Executable parity discovery

Run discovery from the Mobile repository root:

```sh
npm run parity:discover
npm run parity:check
```

`parity:discover` runs the general TypeScript/PHP discovery with `--write --fetch`, then runs `parity:printing:discover`. The first command writes the eight general `MADAR-MOBILE-*.json` inventories; the second adds `MADAR-MOBILE-PRINTER-CONFIGURATION-MATRIX.json`. Repository roots default to `/Volumes/UGREEN/ERP/madar-back`, `/Volumes/UGREEN/ERP/front`, and this Mobile checkout. Override them with `MADAR_BACKEND_DIR`, `MADAR_WEB_DIR`, and `MADAR_MOBILE_DIR`, or pass `--backend`, `--web`, and `--mobile` to the general discovery script.

Backend route groups, routes, FormRequest rules, resources, controller actions, and the Product model fillable list are parsed with the Backend's installed `nikic/php-parser`. PHP change fingerprints also cover `app/Services`, `app/Support`, `app/Policies`, and migrations so changes to financial, persistence, or authorization logic trigger rediscovery; service-layer behavior is not yet semantically extracted and remains unresolved until reviewed or exercised. Web and Mobile TypeScript, TSX, JavaScript, and JSX are parsed with the TypeScript compiler API, including their `src/services` and `src/hooks`, for service calls, object payloads, `FormData.append` keys, DTOs, forms and conditions, validation schemas, normalizers, permissions, feature flags, navigation, stores, and literal localization keys. Each run prints the exact repository HEAD and `origin/main` SHAs and records a source-snapshot SHA plus source fingerprints in the matrices. The source-snapshot SHA is the latest commit touching the included source paths; generated parity artifacts and phase docs are intentionally outside that source set, so committing generated evidence does not make the check self-invalidating. Per-row `exactTestedShas` records the full Backend and Web tips fetched for the scan and the Mobile source-snapshot SHA used for implementation evidence. Dynamic expressions, indirect relationships, implicit defaults, nested builders, Laravel policies, runtime validation, and persistence side effects are recorded as unresolved where static extraction cannot prove them.

`parity:check` runs the product serialization, offline-sync safety, and parity key-path regression suites, then fetches all three `origin/main` refs and runs discovery in read-only `--check` mode. It fails if generated inventories differ, a repository is not on `main`, a repository is not exactly synchronized with `origin/main`, or covered source files are dirty. It verifies inventory freshness and repository readiness; it does **not** make API requests, exercise native screens, or prove persisted, financial, inventory, permission, or cross-client parity. Those require isolated QA fixtures and explicit runtime evidence.

`parity:printing:discover` uses the TypeScript compiler API over the complete Mobile `src` and `modules` trees and the Web `src` tree. It records printing-related AST references, all statically declared `PrinterProfile` and `PrintJobRecord` paths and type metadata, profile form-builder writes and conditional branches, Web kitchen printer DTOs and request keys, PHP-Parser extracted Backend kitchen printer validation/resource keys, Backend branch printing settings, and SHA-256 fingerprints of native printer module/configuration files. It also records unresolved runtime behavior instead of treating static references as proof. The generated printer matrix is intentionally `PARTIAL` until its native, persistence, authorization, and physical-output cases are exercised.

`parity:printing:check` regenerates that matrix in memory and fails when the checked-in inventory is stale. `parity:printing:mobile-check` is the CI-safe projection: it uses the TypeScript compiler API to compare every current Mobile printer-profile and print-job key path, type, required/optional, nullable, undefined, and literal-union metadata against the generated matrix. It does not need Backend or Web checkouts. A new Mobile field therefore fails the Mobile gate until its manifest is regenerated and reviewed. This focused CI check does not claim cross-platform contract parity; run the full `parity:check` with all three current main repositories available for that comparison.

The Mobile Parity Unit Gate runs for changes under `src/services/printing/**`, `src/constants/**`, screens, types, parity tooling, and the existing contract paths. It runs Mobile field-inventory freshness plus the full unit and printing regressions. GitHub CI does not have the configured local Backend/Web checkouts, so the three-repository fetch-and-compare command remains an explicit local QA step rather than a falsely green CI claim.

`npm run check:locales` uses the TypeScript compiler API to extract literal translation keys from the checked shift-close and printer-setup screens and verifies non-empty translations in `en`, `ar`, and `fr`. It also checks that the printer namespace is present in all three locales. It does not claim full-app translation coverage; the broader literal-key and locale-file inventory is in the generated localization section of the API contract matrix.

Useful lower-level commands:

```sh
node scripts/parity/discover.mjs --write --fetch
node scripts/parity/discover.mjs --check --fetch
node scripts/parity/discover-printing.mjs --write
node scripts/parity/discover-printing.mjs --check
node scripts/parity/check-printing-mobile-matrix.mjs
MADAR_BACKEND_DIR=/path/to/madar-back MADAR_WEB_DIR=/path/to/front npm run parity:discover
```

Review `unresolved`, `PARTIAL`, and `NOT TESTED` entries on every phase. Never turn static presence into a verified parity claim without the evidence required by that operation.

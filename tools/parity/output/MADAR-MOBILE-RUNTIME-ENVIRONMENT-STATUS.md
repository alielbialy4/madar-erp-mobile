# MADAR Mobile Runtime Environment — Phase 01–05

Date: 2026-12-08
Status: **PARTIAL**
Validated Mobile source: 1d851f8743f18f4d4bebaf462e2c4311dea0a67b (main; remote main matches).

## Available local runtime

- Expo Web/Chromium: http://127.0.0.1:3001; one page/context used. Arabic login rendered at 1280×800, RTL, document width 1280.
- Laravel QA Backend: http://127.0.0.1:8082; direct local PHP front controller preserves isolated environment overrides that artisan serve lost in its child process.
- QA tenant: mobile-phase02-qa-20261208; central madar_mobile_phase02_central_20261208, base madar_mobile_phase02_base_20261208, tenant tenant_mobile-phase02-qa-20261208.
- APP_ENV=local; CORS limited to two loopback origins; backend external HTTP blocked; live payment provider settings disabled.
- Browser smoke reported zero blocked/production origins, failed requests, or unexpected JS console errors. Only a synthetic invalid email and sentinel password were entered.

## Native toolchain availability

| Requirement | Observed | Status |
|---|---|---|
| Node | v22.12.0; package requires >=22.13.0 | PARTIAL |
| Java | /usr/bin/java exists but java -version fails | BLOCKED |
| Android SDK / adb / emulator / sdkmanager | Not found | BLOCKED |
| Android Studio | Not found | BLOCKED |
| Xcode / simctl | Command Line Tools only; no full Xcode/simulator runtime | BLOCKED |
| Authorized printer | None available | BLOCKED |

No SDK installation or paid native build was attempted. No Android/iOS build or native session completed.

## Runtime actions and boundaries

- One visible login form submit: synthetic invalid email returned HTTP 422 for email; authentication did not occur.
- Read-only no-bearer GET /api/auth/me returned 401; an unknown tenant slug returned 404.
- No valid login, protected navigation, purchase, sale, return, expense, transfer, shift close, payment, inventory write, or business persistence verification occurred.
- Screenshot and trace: runtime/mobile-login-validation.png and runtime/mobile-phase02-login-validation.zip.

Only Login was partially inspected in a running app. The other 174 screen files remain NOT TESTED; Expo Web does not certify native behavior.

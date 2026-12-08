# MADAR Mobile Runtime Environment — Phase 01–05

Date: 2026-12-08
Status: **PARTIAL**
Current Mobile source: 5a0b21772a8fdc0a6e8c7059959df91ade944d0e (origin/main verified). Authenticated QA evidence below was captured on earlier source 558cef9518dabf06b3355272505d9b7ea4719e60; current source has separate typecheck, unit, parity, and Expo Web export evidence.

## Available local runtime

- Expo Web/Chromium: http://127.0.0.1:3001; one page/context used. Visible synthetic cashier login, branch/current-shift bootstrap, Dashboard and POS cart were exercised. Layout widths were 1280px desktop and 390px phone with no horizontal overflow.
- Laravel QA Backend: http://127.0.0.1:8082; direct local PHP front controller preserves isolated environment overrides that artisan serve lost in its child process.
- QA tenant: mobile-phase02-qa-20261208; central madar_mobile_phase02_central_20261208, base madar_mobile_phase02_base_20261208, tenant tenant_mobile-phase02-qa-20261208.
- APP_ENV=local; CORS limited to two loopback origins; backend external HTTP blocked; live payment provider settings disabled.
- Authenticated smoke reported no page errors and no production-origin request. Synthetic credentials were not saved in source or evidence. Login, branch and current-shift returned HTTP 200; optional tenant theme returned 403 without blocking UI.

## Native toolchain availability

| Requirement | Observed | Status |
|---|---|---|
| Node | v22.23.1 available in the existing Herd NVM installation; package requires >=22.13.0 | PASS |
| Java | /usr/bin/java exists but java -version fails | BLOCKED |
| Android SDK / adb / emulator / sdkmanager | Not found | BLOCKED |
| Android Studio | Not found | BLOCKED |
| Xcode / simctl | Command Line Tools only; no full Xcode/simulator runtime | BLOCKED |
| Authorized printer | None available | BLOCKED |

No SDK installation or paid native build was attempted. No Android/iOS build or native session completed.

## Latest build check

- Expo Web export succeeded for current Mobile source 5a0b21772a8fdc0a6e8c7059959df91ade944d0e, using `EXPO_PUBLIC_API_URL=http://back.test/api` and the isolated QA tenant slug. Metro bundled 5,495 modules and emitted a 15 MB web bundle to `/tmp/madar-mobile-expo-web-export`.
- Metro emitted a Moti package-exports fallback warning; it fell back to file resolution and completed the export. The output is a bundle check, not a new interactive runtime session or native acceptance.
- `npm run test:expo-network-policy` passed. No production API URL or live payment integration was configured for the export.

## Runtime actions and boundaries

- Invalid-email submission returned 422. A synthetic QA cashier then logged in visibly; branch and shift data loaded, Dashboard and POS opened, and a synthetic product was added to cart without checkout.
- Visible logout returned to Login; read-only isolated database inspection confirmed the issued token row was removed. A follow-up request using the revoked token was not run.
- No business write, sale, return, expense, transfer, payment, inventory movement, or shift reconciliation was submitted; business transaction count remains zero.
- The previous invalid-login screenshot/trace remain at runtime/mobile-login-validation.png and runtime/mobile-phase02-login-validation.zip. Authenticated evidence is in runtime/mobile-phase02-authenticated-bootstrap-smoke.json and runtime/mobile-qa-*.png.

Login, Dashboard, and POS were partially inspected in a running app. The other 172 screen paths remain NOT TESTED. Expo Web does not certify native Android/iOS behavior; native SDKs, simulator/device, and QA printer remain unavailable.

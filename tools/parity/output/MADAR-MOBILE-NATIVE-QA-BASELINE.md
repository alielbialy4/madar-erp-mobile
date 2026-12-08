# MADAR Mobile Phase 02 native QA baseline

Date inspected: 2026-12-08. Native acceptance status: **BLOCKED**.

## Host and runtime

- Host: MacBook Air `Mac16,12`, Apple M4, 10 CPU cores, 16 GB RAM; macOS 27.2.1, build 26B131.
- Free space at inspection: 79 GiB on the system volume and 151 GiB on `/Volumes/UGREEN`.
- The shell default is Node 22.12.0, below the app's `>=22.13.0` engine requirement. Validation used a temporary Node 22.13.0 package invocation; no host runtime was replaced.
- Java is unavailable (`Unable to locate a Java Runtime`).

## Android

- `ANDROID_HOME` is set to `/Users/alielmetwaly/Library/Android/sdk`, but that directory does not exist.
- `adb`, `emulator`, and `sdkmanager` are unavailable, so no emulator or connected Android device can be enumerated or launched.
- `/Applications/Android Studio.app` is absent.
- No Android SDK platform, platform-tools, system image, or Gradle Java runtime is available. No Android build was attempted.

## iOS

- `xcode-select -p` resolves to `/Library/Developer/CommandLineTools`.
- The `xcodebuild`/`xcrun` command shims exist, but full Xcode is unavailable; `xcodebuild` reports that Xcode is required and `xcrun simctl` cannot enumerate simulators.
- No iOS Simulator runtime or usable `simctl` is available. No iOS build was attempted.

## Expo project architecture

- The app uses Expo managed configuration with `expo-dev-client`; absence of checked-in `android/` and `ios/` directories is expected for this checkout and is not itself a project defect.
- `app.json` resolves successfully. The current config enables iPad support, sets iOS deployment target 16.4, and uses Android keyboard resize behavior.
- Android `usesCleartextTraffic` is enabled only when `EXPO_PUBLIC_API_URL` is HTTP and the host is an explicit local QA host. The EAS preview/production HTTPS URL resolves with cleartext disabled; `npm run test:expo-network-policy` covers both. The existing iOS local-network ATS exception is retained for local printer traffic.
- EAS development, preview, and production profiles exist. No EAS build, signing operation, production deployment, or store release was initiated.
- A native project was not generated because there is no installed platform toolchain to build or run it.

## Isolated Backend QA

- A disposable tenant was provisioned on 2026-12-08 using the established local tenant provisioning workflow, not production credentials.
- QA tenant slug: `mobile-phase02-qa-20261208`; isolated central schema: `madar_mobile_phase02_central_20261208`; tenant base schema: `madar_mobile_phase02_base`.
- The fixture has two synthetic users (owner and cashier), one branch, and two branch-user assignments. Credentials remain outside the repository in a mode-0600 temporary file and are not copied into evidence.
- The local `back.test` host resolves to loopback and responds to an HTTP request, but the API root returns 404. This proves the host is reachable from macOS, not that Mobile authentication, endpoints, or emulator routing work.
- The configured development-client URL uses `http://back.test/api`; emulator host mapping and native API reachability were not verified. No TLS or authentication settings were weakened.
- No Web or native login, create/edit, persistence, authorization, financial, inventory, or report comparison was executed against this tenant.

## Printing hardware

- No authorized QA printer was identified or connected. TCP, Bluetooth, AirPrint, paper feed, cut, Arabic output, and duplicate-output behavior remain blocked for physical acceptance.
- Automated transport and receipt tests are software regression evidence only. A successful send is not labeled physical print confirmation.

## Exact requirements to unblock native QA

1. Install/select a full Xcode version with an available iOS Simulator runtime, or provide an authorized supported iPhone/iPad development client.
2. Install a supported Java runtime and Android SDK platform-tools, platform, emulator, and system image; then provide or create a supported emulator/Android device.
3. Supply an environment-specific reachable QA API URL for the selected device. For Android Emulator, verify the host mapping and tenant DNS without changing production TLS or authentication.
4. Provide access to the disposable QA tenant and synthetic user through a secure local secret channel.
5. Provide an authorized QA printer for physical-output cases. No printer should be inferred from a discovered network address.

Until those resources exist, native startup, login, session restoration, safe areas, keyboard, rotation, RTL, phone/tablet layouts, account switching, branch behavior, and physical output remain **BLOCKED**.

## Local QA recovery follow-up — 2026-12-08

The Backend 502 is no longer a host-level blocker: the local direct PHP front controller runs at `127.0.0.1:8082` with isolated QA tenant routing and payments/external HTTP disabled. Expo Web runs at `127.0.0.1:3001`; its Arabic login UI, font/i18n startup, RTL layout, and negative login validation were exercised. This does **not** unblock native QA: Java is unusable on this host, Android SDK/adb/emulator are absent, and only Command Line Tools (not full Xcode/simctl) are available. No authenticated business data or printer operation was performed.

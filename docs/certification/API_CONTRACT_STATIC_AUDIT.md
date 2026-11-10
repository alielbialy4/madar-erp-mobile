# API CONTRACT STATIC AUDIT (Phase 4 — independent, no live calls)

_Mobile HEAD `cb022b71` · Web `7771a489` · Backend `8fb5d22` READ ONLY_

Live verification blocked by CERT-GAP-004 (configured API returns 404 for auth/health).

- Mobile API path literals (filtered): **185**
- Front API path literals: **274**

## Critical POS / finance contracts

| Contract stem | In mobile client | In web client | Mobile samples | Web samples | Status |
|---|---|---|---|---|---|
| `/pos/sales` | True | True | `/pos/sales`, `/pos/sales-channels`, `/pos/sales-channels/settings`, `/pos/sales/merge` | `/pos/sales`, `/pos/sales-channels`, `/pos/sales-channels/settings`, `/pos/sales/merge`, `/pos/sales/sold-items` | **UNVERIFIED (static present)** |
| `/pos/hold-cart` | True | True | `/pos/hold-cart`, `/pos/hold-carts` | `/pos/hold-cart`, `/pos/hold-carts` | **UNVERIFIED (static present)** |
| `/pos/hold-carts` | True | True | `/pos/hold-carts` | `/pos/hold-carts` | **UNVERIFIED (static present)** |
| `/sync/pos-data` | True | True | `/sync/pos-data` | `/sync/pos-data` | **UNVERIFIED (static present)** |
| `/sync/offline-orders` | True | True | `/sync/offline-orders` | `/sync/offline-orders`, `/sync/offline-orders/dismiss-audit` | **UNVERIFIED (static present)** |
| `/pos/takeaway/pending` | True | True | `/pos/takeaway/pending` | `/pos/takeaway/pending`, `/pos/takeaway/pending/offline-sync` | **UNVERIFIED (static present)** |
| `/pos/sales-channels` | True | True | `/pos/sales-channels`, `/pos/sales-channels/settings` | `/pos/sales-channels`, `/pos/sales-channels/settings` | **UNVERIFIED (static present)** |
| `/pos-registers` | True | True | `/pos-registers`, `/pos-registers/provision-with-drawer`, `/pos-registers/validate-pairing` | `/pos-registers`, `/pos-registers/provision-with-drawer`, `/pos-registers/reg-1`, `/pos-registers/reg-1/activate`, `/pos-registers/reg-1/deactivate` | **UNVERIFIED (static present)** |
| `/register-sessions` | False | False | — | — | **UNVERIFIED** |

## Pending takeaway path coverage

- Mobile: ['/pos/takeaway/pending']
- Web: ['/pos/takeaway/pending', '/pos/takeaway/pending/offline-sync']
- Web-only pending-takeaway-related paths (heuristic): []

## Findings

- Static presence ≠ contract correctness (headers, payloads, error codes).
- Mobile pending takeaway client currently covers list/get/create/update/settle/cancel/kitchen; offline-sync / reprint need confirmation vs web.
- No PASS awarded without live response evidence.

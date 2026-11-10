# MOBILE PARITY PROGRESS LOG

_Last checkpoint: 2026-11-10 05:20 UTC_

## Goal
Complete functional parity between `front/` and `madar-erp-mobile/`.

## Branch
`feature/mobile-frontend-parity` (from `main`)

## Completed this session
1. Exhaustive discovery of web routes/sidebar vs mobile nav/screens/APIs.
2. Created living parity matrix + this progress log.
3. Implemented missing sidebar modules:
   - Intelligence overview + targets
   - Sales channels (V1 branch settings + product price set/clear)
   - Client diagnostics (list/detail/purge)
   - Import/Export (modules, jobs, export share, import via DocumentPicker)
4. Wired previously orphaned Register Manager / Reconciliation / Session detail screens into `MoreStack`.
5. Added multi-register rollout operations report definition + API + nav map.
6. Mapped `/profile`, `/register-manager`, `/register-reconciliation`, `/hardware-settings`→branches.
7. Customer loyalty adjust/history + wallet overdraft guard (mirrors web).
8. Admin/Staff commissions screens for `/my-info/admin` and `/my-info/staff`.
9. Customer address add / set-default / delete.
10. Intelligence recommendations section + notifications clear/delete.
11. POS sales-channel foundation: catalog channels, chip picker, signed pricing, checkout tokens, draft recovery helpers.
12. POS channel operational gates:
    - Block hold save/restore when a sales channel is active (`holdRequiresDirect`)
    - Block dine-in table selection while channel active (`switchToDirectFirst`)
    - Catalog tiles show channel prices / disable unprepared products
    - Promotion totals receive `salesChannelId` context
13. Purchases list: status + payment_status API filters (web parity).
14. Pending takeaway foundation (online):
    - API client `/pos/takeaway/pending*`
    - Sheet: create from cart / list / open into cart / cancel
    - Channel block (`pendingTakeawayUnsupported`)
    - Checkout settle path when an opened pending sale is active
    - Kitchen print + offline journal still pending

## Commits on `feature/mobile-frontend-parity`
- `2802e347` Intelligence, channels, diagnostics, import/export, register manager wiring
- `236e70e4` Loyalty/wallet guards + channel product prices
- `6b1a5c4e` Admin/staff commissions
- `1951567f` Customer address CRUD
- `bec013d5` Intelligence recommendations + notification clear/delete
- `1412665d` POS sales-channel foundation
- `479281a7` Hold/dine-in channel gates + purchase filters
- (pending) Pending takeaway create/list/open/cancel/settle

## Key files touched (latest batch)
- `src/api/pendingTakeaway.ts`
- `src/utils/pendingTakeawayCart.ts` (+spec)
- `src/screens/pos/PendingTakeawaysSheet.tsx`, `POSScreen.tsx`
- `src/components/pos/PosOrderPanel.tsx`
- `docs/FRONTEND_MOBILE_PARITY_MATRIX.md`, `docs/MOBILE_PARITY_PROGRESS.md`

## Pending (next batches)
1. Pending-takeaway kitchen dispatch/reprint + offline journal/sync.
2. Purchases warehouse filter + line/unit depth vs web.
3. Intelligence rebirth sections beyond overview (menu/ops depth).
4. Remaining report filter/export edge cases + VERIFIED evidence per module.
5. Customer display / backup remain intentionally BLOCKED or web-only.

## Commands
```bash
cd madar-erp-mobile
npx tsx src/utils/holdCartChannelGuard.spec.ts
npx tsx src/utils/pendingTakeawayCart.spec.ts
npx tsx src/utils/salesChannelPricing.spec.ts
npx tsx src/utils/posTotals.spec.ts
npm run test:unit
```

## Verdict so far
**PARTIAL PARITY — CONTINUE IMPLEMENTATION**

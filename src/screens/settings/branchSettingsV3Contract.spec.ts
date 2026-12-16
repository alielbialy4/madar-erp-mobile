/**
 * Branch Settings V3 regression contract:
 * - No internal developer jargon in customer-facing Branch Settings screens.
 * - Tax, service charge, max manual discount, and payment methods serialize cleanly.
 * - State-aware register mode branching & payment readiness API contract present.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildBranchSettingsPayload,
  defaultBranchSettingsForm,
  parseBranchSettingsObject,
} from '@/utils/branchSettings';

// 1. Serialization & parsing of max_pos_manual_discount_percent + payment methods
const parsed = parseBranchSettingsObject({
  tax_enabled: true,
  tax_rate: 14,
  max_pos_manual_discount_percent: 15,
  pos_accepted_payment_methods: {
    cash: true,
    card: true,
    electronic_wallet: false,
    instapay: false,
    bank_transfer: false,
    payment_gateway: false,
    wallet: true,
    credit: true,
    layaway: false,
  },
});
assert.equal(parsed.tax_enabled, true);
assert.equal(parsed.tax_rate, '14');
assert.equal(parsed.max_pos_manual_discount_percent, '15');
assert.equal(parsed.pos_accepted_payment_methods.card, true);

const payload = buildBranchSettingsPayload(
  { ...defaultBranchSettingsForm(), max_pos_manual_discount_percent: '20', tax_enabled: true, tax_rate: '14' },
  ['tax_enabled', 'tax_rate', 'max_pos_manual_discount_percent'],
);
assert.equal(payload.max_pos_manual_discount_percent, 20);
assert.equal(payload.tax_rate, 14);

const uncapped = buildBranchSettingsPayload(
  { ...defaultBranchSettingsForm(), max_pos_manual_discount_percent: '' },
  ['max_pos_manual_discount_percent'],
);
assert.equal(uncapped.max_pos_manual_discount_percent, null);

const takeawayOffWhenKitchenOff = buildBranchSettingsPayload(
  {
    ...defaultBranchSettingsForm(),
    enable_kitchen_print: false,
    allow_unpaid_takeaway_kitchen_print: true,
  },
  ['enable_kitchen_print', 'allow_unpaid_takeaway_kitchen_print'],
);
assert.equal(takeawayOffWhenKitchenOff.allow_unpaid_takeaway_kitchen_print, false);

const takeawayParsed = parseBranchSettingsObject({
  enable_kitchen_print: true,
  allow_unpaid_takeaway_kitchen_print: true,
});
assert.equal(takeawayParsed.allow_unpaid_takeaway_kitchen_print, true);

// 2. Customer-facing jargon-free checks on V3 screens
const detail = readFileSync(resolve(__dirname, 'BranchDetailScreen.tsx'), 'utf8');
const pos = readFileSync(resolve(__dirname, 'branches/BranchPosSettingsScreen.tsx'), 'utf8');
const form = readFileSync(resolve(__dirname, 'branches/BranchFormScreen.tsx'), 'utf8');
const registers = readFileSync(resolve(__dirname, 'branches/BranchRegistersScreen.tsx'), 'utf8');
const printSettings = readFileSync(resolve(__dirname, 'branches/BranchPrintSettingsScreen.tsx'), 'utf8');
const upgrade = readFileSync(resolve(__dirname, 'branches/BranchMultiRegisterUpgradeScreen.tsx'), 'utf8');
const cutover = readFileSync(resolve(__dirname, 'branches/BranchMultiRegisterCutoverScreen.tsx'), 'utf8');
const unsavedGuard = readFileSync(resolve(__dirname, '../../hooks/useUnsavedChangesGuard.ts'), 'utf8');

for (const [name, src] of [
  ['BranchDetailScreen', detail],
  ['BranchPosSettingsScreen', pos],
  ['BranchFormScreen', form],
  ['BranchRegistersScreen', registers],
  ['BranchPrintSettingsScreen', printSettings],
  ['BranchMultiRegisterUpgradeScreen', upgrade],
  ['BranchMultiRegisterCutoverScreen', cutover],
] as const) {
  const withoutComments = src.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(
    withoutComments,
    /قطع تفعيل الأدراج|readiness \+ transition|JSON\.stringify\(readiness|\/branches\/:id\/registers|قطع التفعيل/,
    `${name} must not expose raw engineering text`,
  );
}

assert.match(detail, /!isMultiRegisterMode/);
assert.match(detail, /useFocusEffect/);
assert.match(detail, /AppSearchField/);
assert.match(pos, /posPaymentReadiness/);
assert.match(pos, /max_pos_manual_discount_percent/);
assert.match(pos, /computePosCheckoutTotals/);
assert.match(pos, /useUnsavedChangesGuard/);
assert.match(form, /useUnsavedChangesGuard/);
assert.match(form, /active_only:\s*true/);
assert.match(printSettings, /useUnsavedChangesGuard/);
assert.match(unsavedGuard, /beforeRemove/);
assert.match(registers, /hasOpenSession\s*&&\s*row\.is_active/);
assert.match(registers, /registerMode\s*===\s*'multi_register'/);
assert.match(registers, /useFocusEffect/);
assert.match(cutover, /getMultiRegisterReadiness\([\s\S]*?branchId,?\s*\)/);
assert.match(cutover, /getMultiRegisterTransitions\(\s*branchId\s*\)/);
assert.match(cutover, /transitionMultiRegisterMode\([\s\S]*?branchId,?\s*\)/);
assert.doesNotMatch(upgrade, /list\.map\(\(b\)\s*=>\s*String\(b\)\)/);

console.log('branchSettingsV3Contract.spec.ts: OK');

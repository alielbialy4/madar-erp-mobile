/**
 * Regression guards for OMX-DEF-033 (PaymentsLedger supplier mapping)
 * and OMX-DEF-034 (TableOrderScreen localized status/breakdown/wrap & POS background draft sync).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const posScreen = readFileSync(resolve(__dirname, '../pos/POSScreen.tsx'), 'utf8');
const tableOrder = readFileSync(resolve(__dirname, 'TableOrderScreen.tsx'), 'utf8');
const quickActionBar = readFileSync(resolve(__dirname, '../../components/madar/QuickActionBar.tsx'), 'utf8');
const paymentsLedger = readFileSync(resolve(__dirname, '../settings/PaymentsLedgerScreen.tsx'), 'utf8');

// OMX-DEF-034: POSScreen must gate background table draft autosync on focus and dining invalidation
assert.match(posScreen, /const\s+isFocused\s*=\s*useIsFocused\(\)/);
assert.match(posScreen, /if\s*\(\s*!isFocused\s*\|\|\s*diningStaleRef\.current/);
assert.match(posScreen, /subscribeDomainInvalidation\(\[\s*['"]dining['"]\s*\]/);

// TableOrderScreen uses localized status, financial breakdown rows, wrap QuickActionBar, and emits dining invalidation
assert.match(tableOrder, /saleStatusLabel\(order\.status\)/);
assert.match(tableOrder, /المجموع الفرعي/);
assert.match(tableOrder, /رسوم الخدمة/);
assert.match(tableOrder, /emitDomainInvalidation\(['"]dining['"]\)/);
assert.match(quickActionBar, /wrap\?: boolean/);

// OMX-DEF-033: PaymentsLedger maps customer_name fallback without raw N/A default
assert.match(paymentsLedger, /item\.customer_name/);
assert.doesNotMatch(paymentsLedger, /\?\?\s*'N\/A'/);

// OMX-DEF-035: Split bills can be settled from SaleDetail and WaiterOrderView without 0-amount 422
const saleDetail = readFileSync(resolve(__dirname, '../sales/SaleDetailScreen.tsx'), 'utf8');
const waiterOrderSheet = readFileSync(resolve(__dirname, '../../components/waiter/WaiterOrderViewSheet.tsx'), 'utf8');
const waiterPos = readFileSync(resolve(__dirname, 'WaiterPosScreen.tsx'), 'utf8');
const saleStatus = readFileSync(resolve(__dirname, '../../utils/saleStatus.ts'), 'utf8');

assert.match(saleDetail, /تحصيل الدفعة/);
assert.match(saleDetail, /salesAPI\.settle/);
assert.match(waiterOrderSheet, /onSettleChild/);
assert.match(waiterPos, /settlingChild/);
assert.match(waiterPos, /Number\(activeOrder\.total \?\? 0\) > 0/);
assert.match(saleStatus, /split:\s*'مقسّمة'/);
assert.match(saleStatus, /merged:\s*'مدمجة'/);

// OMX-DEF-036: OrderingSettings uses canonical backend fields & AppSwitch
const orderingApi = readFileSync(resolve(__dirname, '../../api/ordering.ts'), 'utf8');
const orderingSettings = readFileSync(resolve(__dirname, 'OrderingSettingsScreen.tsx'), 'utf8');
assert.match(orderingApi, /is_published\?: boolean/);
assert.match(orderingApi, /dine_in_enabled\?: boolean/);
assert.match(orderingApi, /pickup_enabled\?: boolean/);
assert.match(orderingApi, /delivery_enabled\?: boolean/);
assert.match(orderingSettings, /AppSwitch/);
assert.doesNotMatch(orderingSettings, /\baccept_dine_in\b|\baccept_takeaway\b|\brequire_phone\b/);
assert.match(orderingSettings, /toggle\('is_published'\)/);
assert.match(orderingSettings, /toggle\('dine_in_enabled'\)/);
assert.match(orderingSettings, /toggle\('pickup_enabled'\)/);
assert.match(orderingSettings, /toggle\('delivery_enabled'\)/);

console.log('tableOrderSyncFixes.spec.ts: OK');

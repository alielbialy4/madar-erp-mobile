/**
 * Regression guards for Cycle 18 Delivery defects:
 * - OMX-DEF-039: Delivery zone/header Sync Now refreshes POS catalog + avoids overwriting chosen zone
 * - OMX-DEF-040: PosPaymentModal & POSScreen auto-fill paid when switching driver COD -> cashier or credit -> card/cash
 * - OMX-DEF-041: Localized delivery collection_status ('not_required'), driver status ('available'), risk/severity badges
 * - OMX-DEF-042: extractArray supports 'settlements' and DriverSettlements removes raw technical copy
 * - OMX-DEF-043: DeliveryFinanceSettlements reads items ?? rows & DriverDetail reads amount_due_from_driver / settlement_code
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { extractArray } from '../../utils/data';

// OMX-DEF-042: extractArray extracts backend data.settlements arrays
const extracted = extractArray<{ id: string }>({
  status: 'success',
  data: { settlements: [{ id: 's-1' }] },
});
assert.equal(extracted.length, 1);
assert.equal(extracted[0].id, 's-1');

// OMX-DEF-039
const deliveryZoneForm = readFileSync(resolve(__dirname, 'DeliveryZoneFormScreen.tsx'), 'utf8');
const headerSync = readFileSync(resolve(__dirname, '../../components/layout/header/HeaderSyncCluster.tsx'), 'utf8');
const posScreen = readFileSync(resolve(__dirname, '../pos/POSScreen.tsx'), 'utf8');
const deliverySection = readFileSync(resolve(__dirname, '../pos/PosPaymentDeliverySection.tsx'), 'utf8');
assert.match(deliveryZoneForm, /loadCatalog\(/);
assert.match(deliveryZoneForm, /emitDomainInvalidation\(['"]delivery['"]\)/);
assert.match(headerSync, /usePosStore\.getState\(\)\.loadCatalog/);
assert.match(posScreen, /subscribeDomainInvalidation\(\['delivery', 'products', 'customers', 'branches'\]/);
assert.match(deliverySection, /!deliveryZoneId/);

// OMX-DEF-040
const paymentModal = readFileSync(resolve(__dirname, '../pos/PosPaymentModal.tsx'), 'utf8');
assert.match(paymentModal, /switchedToCashier/);
assert.match(paymentModal, /onPaidChange\(amountDue > 0 \? String\(amountDue\) : ''\)/);
assert.match(posScreen, /onClearCart:\s*clearCartContext/);

// OMX-DEF-041 & OMX-DEF-042 & OMX-DEF-043
const detailScreen = readFileSync(resolve(__dirname, 'DeliveryDetailScreen.tsx'), 'utf8');
const driversList = readFileSync(resolve(__dirname, 'DriversListScreen.tsx'), 'utf8');
const settlementsScreen = readFileSync(resolve(__dirname, 'DriverSettlementsScreen.tsx'), 'utf8');
const finDashboard = readFileSync(resolve(__dirname, 'DeliveryFinanceDashboardScreen.tsx'), 'utf8');
const finSettlements = readFileSync(resolve(__dirname, 'DeliveryFinanceSettlementsScreen.tsx'), 'utf8');
const finDriverDetail = readFileSync(resolve(__dirname, 'DeliveryFinanceDriverDetailScreen.tsx'), 'utf8');
const finAlerts = readFileSync(resolve(__dirname, 'DeliveryFinanceAlertsScreen.tsx'), 'utf8');

assert.match(detailScreen, /case 'not_required': return 'لا يتطلب تحصيل'/);
assert.match(driversList, /case 'available':\s*return 'متاح'/);
assert.doesNotMatch(settlementsScreen, /client_uuid على الإنشاء/);
assert.doesNotMatch(finDashboard, /معطّلة على الجوال/);
assert.match(finSettlements, /data\?\.items/);
assert.match(finDriverDetail, /amount_due_from_driver/);
assert.match(finDriverDetail, /settlement_code/);
assert.match(finDriverDetail, /مخاطر منخفضة/);
assert.match(finAlerts, /alertSeverityLabel/);

console.log('deliveryFixes.spec.ts: OK');

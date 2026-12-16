import assert from 'node:assert/strict';
import { getReportDefinition } from './reportDefinitions';

const deviceManifest = getReportDefinition('operations-device-sync-manifest');
assert.equal(deviceManifest?.webRoute, '/reports/operations/device-sync-manifest');
assert.equal(deviceManifest?.apiMethod, 'posDeviceSyncManifest');
assert.equal(
  deviceManifest?.sections[0]?.extractRows({ data: { devices: [{ device_id: 'd-1', pending_count: 0, failed_count: 0 }] } })[0]?.device_id,
  'd-1',
);

const drawerReconciliation = getReportDefinition('operations-drawer-reconciliation');
assert.equal(drawerReconciliation?.webRoute, '/reports/operations/drawer-reconciliation');
assert.equal(drawerReconciliation?.apiMethod, 'drawerReconciliation');
assert.equal(drawerReconciliation?.sections.length, 2);

const multiRegister = getReportDefinition('operations-multi-register-rollout');
assert.equal(multiRegister?.webRoute, '/reports/operations/multi-register-rollout');
assert.equal(multiRegister?.apiMethod, 'multiRegisterOperations');
assert.equal(
  multiRegister?.sections[0]?.extractRows({ data: { branches: [{ branch_name: 'Main', feature: true, open_shift_id: null }] } })[0]
    ?.feature_label,
  'مفعّل',
);

// Cycle 25 report definitions & normalizers regression assertions (OMX-DEF-064..069)
import { formatRowField, localizeReportBadge, metricValue, unitLabel } from '@/utils/reportNormalizers';

const fmt = {
  money: (v: unknown) => `${Number(v ?? 0)} ج.م`,
  number: (v: unknown) => String(Number(v ?? 0)),
  date: (v?: string | null) => v ?? '—',
  text: (v: unknown, f = '—') => (v == null || v === '' ? f : String(v)),
};

const salesByCat = getReportDefinition('sales-by-category')!;
const catRows = salesByCat.sections[0].extractRows({
  data: { items: [{ category_name: 'البرجر', qty_sold: 5, gross_revenue: 878.93, net_revenue: 777.5, sale_count: 5 }] },
});
assert.equal(catRows.length, 1);
assert.equal(catRows[0].qty_sold, 5);
assert.equal(catRows[0].net_revenue, 777.5);

const layawayDef = getReportDefinition('sales-layaway')!;
assert.equal(metricValue({ portfolio: { total_plans: 1, outstanding_remaining: 50 } }, layawayDef.metrics[0].key), 1);
assert.equal(metricValue({ portfolio: { total_plans: 1, outstanding_remaining: 50 } }, layawayDef.metrics[2].key), 50);
assert.equal(layawayDef.sections[0].fields.some((f) => f.key === 'remaining'), true);

const couponsDef = getReportDefinition('marketing-coupons')!;
assert.equal(couponsDef.sections[0].fields.some((f) => f.key === 'coupon_discount'), true);
assert.equal(couponsDef.sections[1].fields.some((f) => f.key === 'code'), true);
assert.equal(couponsDef.sections[1].fields.some((f) => f.key === 'total_coupon_discount'), true);

const movDef = getReportDefinition('inventory-movements')!;
assert.equal(movDef.sections[0].fields.some((f) => f.key === 'transfers'), true);
assert.equal(movDef.sections[1].fields.some((f) => f.key === 'from'), true);

const delivDef = getReportDefinition('delivery')!;
assert.equal(delivDef.sections[1].fields.some((f) => f.key === 'deliveries'), true);
assert.equal(delivDef.sections[1].fields.some((f) => f.key === 'fees'), true);

const shiftsDef = getReportDefinition('shifts')!;
assert.equal(shiftsDef.sections[0].fields[0].key, 'user_name');

assert.equal(localizeReportBadge('wallet'), 'محفظة');
assert.equal(localizeReportBadge('instapay'), 'إنستاباي');
assert.equal(localizeReportBadge('fixed_discount'), 'خصم ثابت');
assert.equal(localizeReportBadge('CURRENT'), 'محدّث');
assert.equal(formatRowField({ is_active: false }, { key: 'is_active', format: 'badge' }, fmt), 'غير نشط');
assert.equal(unitLabel('kg'), 'كجم');
assert.equal(unitLabel('liter'), 'لتر');
assert.equal(unitLabel('piece'), 'قطعة');

console.log('reportDefinitions.spec.ts: OK');

import assert from 'node:assert/strict';
import { initI18n } from '@/i18n';
import {
  getActivityActionLabel,
  getActivityLogDescription,
  getActivityModelLabel,
  normalizeActivityModelType,
} from './activityLogLabels';
import { saleStatusBadgeTone, saleStatusLabel } from './saleStatus';

async function main() {
  await initI18n('ar');

  assert.equal(normalizeActivityModelType('App\\Models\\PayrollRun'), 'PayrollRun');
  assert.equal(getActivityModelLabel('App\\Models\\PayrollRun'), 'مسير رواتب');
  assert.equal(getActivityModelLabel('Sale'), 'بيع');
  assert.equal(getActivityActionLabel('financial'), 'مالي');
  assert.equal(
    getActivityLogDescription({ action: 'sale_completed', model_type: 'Sale' }),
    'بيع مكتمل',
  );
  assert.equal(
    getActivityLogDescription({
      action: 'update',
      description: 'activityLog.desc.user_action',
      model_type: 'Customer',
      user: { name: 'Tariq' },
    }),
    'Tariq قام بـ تحديث عميل',
  );

  assert.equal(saleStatusLabel('partially_returned'), 'مرتجع جزئياً');
  assert.equal(saleStatusLabel('returned'), 'مرتجع');
  assert.equal(saleStatusBadgeTone('partially_returned'), 'warning');
  assert.equal(saleStatusBadgeTone('returned'), 'neutral');

  console.log('activityLogLabels.spec.ts: OK');
}

void main();

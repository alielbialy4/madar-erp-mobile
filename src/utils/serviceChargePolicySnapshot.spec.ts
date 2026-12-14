import assert from 'node:assert/strict';
import { stampServiceChargePolicySnapshot } from './serviceChargePolicySnapshot';

const payload = { items: [], subtotal: 0, total: 0, paid: 0, payment_type: 'cash' as const };
const stamped = stampServiceChargePolicySnapshot(payload, 'signed.policy.token.v1');
assert.equal(stamped.service_charge_policy_snapshot, 'signed.policy.token.v1');
assert.equal(payload.service_charge_policy_snapshot, undefined, 'stamping must not mutate the source payload');
assert.equal(stampServiceChargePolicySnapshot(payload, '   ').service_charge_policy_snapshot, undefined);
assert.equal(stampServiceChargePolicySnapshot(payload, null).service_charge_policy_snapshot, undefined);

console.log('serviceChargePolicySnapshot.spec.ts: OK');

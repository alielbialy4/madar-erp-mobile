import assert from 'node:assert/strict';
import { DELIVERY_NEXT_STATUS } from './deliveryStatus';

assert.deepEqual(
  DELIVERY_NEXT_STATUS.pending,
  [],
  'pending assign must use POST /assign, not status patch',
);

const assignedValues = DELIVERY_NEXT_STATUS.assigned.map((x) => x.value);
assert.ok(assignedValues.includes('delivered'));
assert.ok(assignedValues.includes('failed'));
assert.ok(assignedValues.includes('picked_up'));
assert.ok(assignedValues.includes('in_transit'));

const pickedValues = DELIVERY_NEXT_STATUS.picked_up.map((x) => x.value);
assert.ok(pickedValues.includes('delivered'));
assert.ok(pickedValues.includes('failed'));

assert.deepEqual(
  DELIVERY_NEXT_STATUS.in_transit.map((x) => x.value).sort(),
  ['delivered', 'failed'].sort(),
);

console.log('deliveryStatus.spec.ts: OK');

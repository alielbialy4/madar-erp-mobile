import assert from 'node:assert/strict';
import { POS_HOLD_CARTS_ENABLED } from './posFeatures';

assert.equal(
  POS_HOLD_CARTS_ENABLED,
  true,
  'Hold carts must stay enabled for web HoldCartModal parity',
);

console.log('posFeatures.spec.ts: OK');

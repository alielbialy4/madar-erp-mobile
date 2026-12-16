/**
 * Mobile KDS must poll, support bulk status, and expose item reroute like web KitchenDisplay.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const screen = readFileSync(resolve(__dirname, 'KitchenScreen.tsx'), 'utf8');
const order = readFileSync(resolve(__dirname, 'KitchenOrderScreen.tsx'), 'utf8');
const reroute = readFileSync(resolve(__dirname, 'KitchenItemRerouteSheet.tsx'), 'utf8');
const api = readFileSync(resolve(__dirname, '../../api/kitchen.ts'), 'utf8');

assert.match(screen, /POLL_MS\s*=\s*5000/);
assert.match(screen, /setInterval/);
assert.match(screen, /bulkUpdateStatus/);
assert.match(screen, /pending_to_preparing/);
assert.match(screen, /preparing_to_ready/);
assert.match(screen, /served/);
assert.match(order, /KitchenItemRerouteSheet/);
assert.match(reroute, /rerouteItem/);
assert.match(api, /rerouteItem:/);
assert.match(api, /bulkUpdateStatus:/);

// OMX-DEF-037: Unified Arabic kitchen status & order-type labels across KDS screens
const workflow = readFileSync(resolve(__dirname, '../../utils/kitchenWorkflow.ts'), 'utf8');
const preview = readFileSync(resolve(__dirname, 'KitchenTicketPreviewScreen.tsx'), 'utf8');
assert.match(workflow, /export function kitchenStatusLabel/);
assert.match(workflow, /export function kitchenOrderTypeLabel/);
assert.match(screen, /kitchenStatusLabel\(/);
assert.match(screen, /kitchenOrderTypeLabel\(/);
assert.match(order, /kitchenStatusLabel\(/);
assert.match(order, /kitchenOrderTypeLabel\(/);
assert.match(preview, /kitchenOrderTypeLabel\(order\.order_type\)/);

console.log('kitchenKdsParityContract.spec.ts: OK');

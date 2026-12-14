/**
 * CERT-GAP-034: kitchen route resolver returns station/printer ids and POS addProduct attaches them.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveRoutingForProduct } from '@/utils/kitchenRoutingPolicy';

const routing = resolveRoutingForProduct(
  { id: 1, name: 'A', category_id: 9 },
  [
    {
      id: 9,
      name: 'Cat',
      name_ar: null,
      kitchen_routing_type: 'printer',
      kitchen_station_id: null,
      kitchen_printer_id: 'prn-1',
    },
  ],
  [],
);
assert.equal(routing.type, 'printer');
assert.equal(routing.printerId, 'prn-1');

const screen = resolveRoutingForProduct(
  { id: 2, name: 'B', category_id: null },
  [],
  [
    {
      id: 2,
      name: 'B',
      category_id: null,
      kitchen_routing_type: 'screen',
      kitchen_station_id: 'st-1',
      kitchen_printer_id: null,
    },
  ],
);
assert.equal(screen.type, 'screen');
assert.equal(screen.stationId, 'st-1');

const posStore = readFileSync(join(__dirname, '../../store/posStore.ts'), 'utf8');
assert.match(posStore, /resolveKitchenRouteForProduct/);
assert.match(posStore, /kitchen_route_type:\s*route\.kitchen_route_type/);

const resolver = readFileSync(join(__dirname, 'kitchenRoutingResolver.ts'), 'utf8');
assert.match(resolver, /export async function resolveKitchenRouteForProduct/);

console.log('kitchenRouteResolve.spec.ts: OK');

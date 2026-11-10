/**
 * Static contract stamps for POS sale payloads vs approved web checkout.
 * Run: npx tsx src/utils/salePayloadContracts.spec.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const posStore = readFileSync(resolve(__dirname, '../store/posStore.ts'), 'utf8');
const apiTypes = readFileSync(resolve(__dirname, '../types/api.ts'), 'utf8');

assert.match(apiTypes, /delivery_contract_version\?:/);
assert.match(apiTypes, /delivery_collection_method\?:/);
assert.match(apiTypes, /sales_channel_collection_mode\?:/);
assert.match(apiTypes, /print_sequence\?:/);
assert.match(posStore, /delivery_contract_version: 'delivery_pricing_v2'/);
assert.match(posStore, /delivery_collection_method:/);
assert.match(posStore, /sales_channel_collection_mode: get\(\)\.salesChannelId \? 'restaurant_collects' : null/);
assert.match(posStore, /orderType === 'delivery'/);
assert.match(posStore, /print_sequence:\s*printSeqLocal/);
assert.match(posStore, /allocateNextPrintSequence/);
assert.match(posStore, /client_cart_line_id:\s*cartLineKey\(line\)/);
assert.match(posStore, /notes:\s*line\.notes/);
assert.match(posStore, /kitchen_route_type:\s*line\.kitchen_route_type/);
assert.match(apiTypes, /client_cart_line_id\?:/);
assert.match(apiTypes, /kitchen_route_type\?:/);
// Must not unconditionally stamp V2 on every sale.
assert.doesNotMatch(posStore, /delivery_contract_version: 'delivery_pricing_v2' as const,\s*external_order/);

console.log('salePayloadContracts.spec.ts: OK');

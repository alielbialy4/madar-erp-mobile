import assert from 'node:assert/strict';
import {
  applySalesChannelBasePrice,
  channelUnitPriceFromProduct,
  extractCatalogSalesChannels,
} from './salesChannelPricing';
import type { Product } from '@/types/api';

assert.equal(applySalesChannelBasePrice(100, { markup_percent: 10, rounding_increment: 0 }, false), 110);
assert.equal(applySalesChannelBasePrice(100, { markup_percent: 0, exact_price: 88 }, true), 88);
assert.equal(
  applySalesChannelBasePrice(10, { markup_percent: 0, rounding_increment: 0.5, rounding_mode: 'up' }, false),
  10,
);

const product: Product = {
  id: 1,
  name: 'Tea',
  selling_price: 10,
  sales_channel_pricing: {
    ch1: { markup_percent: 20, rounding_increment: 0, token: 't1' },
  },
};
assert.equal(channelUnitPriceFromProduct(product, 'ch1'), 12);
assert.equal(channelUnitPriceFromProduct(product, null), 10);

assert.deepEqual(
  extractCatalogSalesChannels({
    enabled: true,
    collection_modes: ['restaurant_collects'],
    channels: [{ id: 'ch1', name: 'طلبات', slug: 'talabat' }],
  }).map((c) => c.id),
  ['ch1'],
);
assert.deepEqual(
  extractCatalogSalesChannels({
    enabled: false,
    collection_modes: ['restaurant_collects'],
    channels: [{ id: 'ch1', name: 'طلبات' }],
  }),
  [],
);
assert.deepEqual(
  extractCatalogSalesChannels({
    enabled: true,
    collection_modes: ['platform_collects'],
    channels: [{ id: 'ch1', name: 'طلبات' }],
  }),
  [],
);
assert.deepEqual(
  extractCatalogSalesChannels([
    { id: 'ch1', name: 'Active' },
    { id: 'ch2', name: 'Disabled', is_active: false },
  ]).map((c) => c.id),
  ['ch1'],
);

console.log('salesChannelPricing.spec.ts: OK');

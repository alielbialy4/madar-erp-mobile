import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  extractCalendarDate,
  giftCardStatusLabel,
  giftCardStatusTone,
  promotionSummarySubtitle,
} from './marketingLabels';

assert.equal(giftCardStatusLabel('active'), 'نشطة');
assert.equal(giftCardStatusLabel('partially_used'), 'مستخدمة جزئياً');
assert.equal(giftCardStatusLabel('used'), 'مستخدمة بالكامل');
assert.equal(giftCardStatusLabel('expired'), 'منتهية الصلاحية');
assert.equal(giftCardStatusLabel('cancelled'), 'ملغاة');
assert.equal(giftCardStatusTone('partially_used'), 'warning');
assert.equal(giftCardStatusTone('used'), 'info');
assert.equal(giftCardStatusTone('cancelled'), 'danger');

assert.equal(extractCalendarDate('2026-12-01T00:00:00+03:00'), '2026-12-01');
const promoSub = promotionSummarySubtitle({
  type: 'fixed_discount',
  reward_value: 20,
  start_date: '2026-12-01T00:00:00+03:00',
});
assert.ok(promoSub.includes('20'), `expected 20 in "${promoSub}"`);
assert.ok(promoSub.includes('1') && promoSub.includes('2026'), `expected Dec 1 without -1 day shift in "${promoSub}"`);

const useListSrc = readFileSync(resolve(__dirname, '../hooks/useListResource.ts'), 'utf8');
assert.match(useListSrc, /loaderRef\.current\s*=\s*loader/);
assert.doesNotMatch(useListSrc, /\[enabled,\s*loader,/);

const giftCardsSrc = readFileSync(resolve(__dirname, '../screens/settings/GiftCardsScreen.tsx'), 'utf8');
assert.doesNotMatch(giftCardsSrc, /\(p\)\s*=>\s*giftCardsAPI\.getAll/);
assert.match(giftCardsSrc, /current_balance/);

const giftDetailSrc = readFileSync(resolve(__dirname, '../screens/settings/GiftCardDetailScreen.tsx'), 'utf8');
assert.match(giftDetailSrc, /current_balance/);
assert.match(giftDetailSrc, /giftCardStatusLabel/);

const couponFormSrc = readFileSync(resolve(__dirname, '../screens/coupons/CouponFormScreen.tsx'), 'utf8');
assert.match(couponFormSrc, /<AppSelect[\s\S]*label="الفرع"/);

console.log('marketingLabels.spec.ts: OK');

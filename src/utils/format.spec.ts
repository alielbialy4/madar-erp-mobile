import assert from 'node:assert/strict';
import { dateText } from './format';

const formatted = dateText('2026-12-15');
assert.ok(formatted.includes('2026'), `expected year 2026 in "${formatted}"`);
assert.ok(formatted.includes('15'), `expected day 15 without UTC day-shift in "${formatted}"`);
assert.ok(!formatted.includes(':'), `expected calendar-only date without fake midnight time in "${formatted}"`);

console.log('format.spec.ts: OK');

import assert from 'node:assert/strict';
import i18n from '@/i18n';
import { apiDateToYmd, calendarDateText, dateText, setAppTimezone } from './format';
import { normalizeYmd } from './dateLocal';

function setSpecLanguage(lang: string) {
  (i18n as unknown as { language?: string; resolvedLanguage?: string }).language = lang;
  (i18n as unknown as { language?: string; resolvedLanguage?: string }).resolvedLanguage = lang;
}

async function run() {
  setAppTimezone('Africa/Cairo');
  setSpecLanguage('en');

  // 1. Pure calendar dates & Laravel UTC-shifted date casts restore exact YYYY-MM-DD without time
  assert.equal(apiDateToYmd('2026-12-10'), '2026-12-10');
  assert.equal(apiDateToYmd('2026-12-09T21:00:00.000000Z'), '2026-12-10');
  assert.equal(apiDateToYmd('2026-12-09T22:00:00.000000Z'), '2026-12-10');
  assert.equal(apiDateToYmd('2026-12-10T00:00:00.000000Z'), '2026-12-10');
  assert.equal(normalizeYmd('2026-12-09T21:00:00.000000Z'), '2026-12-10');
  assert.equal(normalizeYmd('2026-12-09T22:00:00.000000Z'), '2026-12-10');
  assert.equal(normalizeYmd('2026-12-10'), '2026-12-10');
  assert.equal(calendarDateText('2026-12-09T21:00:00.000000Z'), 'Dec 10, 2026');
  assert.equal(calendarDateText('2026-12-10'), 'Dec 10, 2026');
  // Explicit local-midnight offset strings (e.g. PHP Carbon::toIso8601String() in Asia/Riyadh +03:00)
  // and early-year months (Feb / Apr) never shift by -1 or +1 day even when app timezone is Africa/Cairo (+02:00)
  assert.equal(apiDateToYmd('2026-12-01T00:00:00+03:00'), '2026-12-01');
  assert.equal(apiDateToYmd('2026-12-31T00:00:00+03:00'), '2026-12-31');
  assert.equal(calendarDateText('2026-12-01T00:00:00+03:00'), 'Dec 1, 2026');
  assert.equal(calendarDateText('2026-12-31T00:00:00+03:00'), 'Dec 31, 2026');
  assert.equal(normalizeYmd('2026-12-01T00:00:00+03:00'), '2026-12-01');
  assert.equal(normalizeYmd('2026-11-30T22:00:00+00:00'), '2026-12-01');
  assert.equal(apiDateToYmd('2026-04-30T21:00:00.000000Z'), '2026-05-01');
  assert.equal(normalizeYmd('2026-04-30T21:00:00.000000Z'), '2026-05-01');
  assert.equal(apiDateToYmd('2026-02-28T22:00:00.000000Z'), '2026-03-01');
  assert.equal(normalizeYmd('2026-02-28T22:00:00.000000Z'), '2026-03-01');

  // 2. Real transaction timestamps on top-of-hour (21:00Z, 22:00Z, 00:00Z) preserve exact date & time!
  // 2026-12-09T21:00:00.000000Z in Africa/Cairo (UTC+2 in December) is Dec 9, 2026, 11:00 PM
  const tx21 = dateText('2026-12-09T21:00:00.000000Z');
  assert.ok(tx21.includes('Dec 9, 2026'), `Expected Dec 9, 2026 in "${tx21}"`);
  assert.ok(tx21.includes('11:00'), `Expected 11:00 time preserved in "${tx21}"`);

  // 2026-12-10T00:00:00.000000Z in Africa/Cairo (UTC+2) is Dec 10, 2026, 02:00 AM (time NOT stripped!)
  const tx00 = dateText('2026-12-10T00:00:00.000000Z');
  assert.ok(tx00.includes('Dec 10, 2026'), `Expected Dec 10, 2026 in "${tx00}"`);
  assert.ok(tx00.includes('02:00') || tx00.includes('2:00'), `Expected 2:00 AM time preserved in "${tx00}"`);

  // 3. Timezone-free wall-clock timestamps preserve exact wall-clock hour/minute
  const wall = dateText('2026-12-10 14:35:00');
  assert.ok(wall.includes('Dec 10, 2026'), `Expected Dec 10, 2026 in "${wall}"`);
  assert.ok(wall.includes('2:35') || wall.includes('14:35'), `Expected :35 time preserved in "${wall}"`);

  // 4. Bare YYYY-MM-DD passed to dateText omits fake 12:00 AM
  assert.equal(dateText('2026-12-10'), 'Dec 10, 2026');

  setSpecLanguage('ar');
  const arCal = calendarDateText('2026-12-09T21:00:00.000000Z');
  assert.ok(arCal.includes('10') && arCal.includes('2026') && !arCal.includes(':'), `Expected Arabic date-only, got "${arCal}"`);

  console.log('format.spec.ts: all assertions passed');
}

void run();

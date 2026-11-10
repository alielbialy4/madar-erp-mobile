/**
 * CERT-GAP-026: Close register session must be blind-count + force-close capable.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(__dirname, 'CloseRegisterSessionSheet.tsx'), 'utf8');

assert.match(src, /عدّ أعمى|blind/i);
assert.match(src, /forceCloseSession/);
assert.match(src, /idempotencyKeyForAttempt\(closeOpRef\)/);
assert.doesNotMatch(src, /المتوقع: \{expected \?\?/);

console.log('closeRegisterSessionContract.spec.ts: OK');

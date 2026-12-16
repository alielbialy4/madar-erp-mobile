import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const source = fs.readFileSync(path.join(__dirname, 'pendingTakeaway.ts'), 'utf8');

for (const required of [
  "/pos/takeaway/pending",
  '/pos/takeaway/pending/${id}',
  '/pos/takeaway/pending/${id}/settle',
  '/pos/takeaway/pending/${id}/cancel',
  '/pos/takeaway/pending/${id}/kitchen',
  '/pos/takeaway/pending/${id}/kitchen/reprint',
  '/pos/takeaway/pending/offline-sync',
]) {
  assert.ok(source.includes(required), `missing contract path fragment: ${required}`);
}
assert.match(source, /registerMoneyContextFields/);

const sheetSource = fs.readFileSync(
  path.join(__dirname, '../screens/pos/PendingTakeawaysSheet.tsx'),
  'utf8',
);
assert.match(sheetSource, /pendingKitchenStatusLabel/);

console.log('pendingTakeaway.contract.spec.ts: OK');

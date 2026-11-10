/**
 * Chaos/idempotency fixture: duplicate sync responses must count as success
 * (same semantics as syncEngine marking created|duplicate done).
 * Run: npx tsx src/services/sync/syncDuplicateSemantics.spec.ts
 */
import assert from 'node:assert/strict';

function shouldMarkSynced(status: string | undefined): boolean {
  return status === 'created' || status === 'duplicate';
}

assert.equal(shouldMarkSynced('created'), true);
assert.equal(shouldMarkSynced('duplicate'), true);
assert.equal(shouldMarkSynced('failed'), false);
assert.equal(shouldMarkSynced('conflict'), false);
assert.equal(shouldMarkSynced(undefined), false);

/** Repeated taps must reuse the same client_uuid — not mint a second sale identity. */
function stableClientUuid(existing: string | null | undefined, mint: () => string): string {
  const trimmed = String(existing ?? '').trim();
  return trimmed || mint();
}

assert.equal(stableClientUuid('abc', () => 'new'), 'abc');
assert.equal(stableClientUuid('', () => 'minted'), 'minted');
assert.equal(stableClientUuid(null, () => 'minted'), 'minted');

console.log('syncDuplicateSemantics.spec.ts: OK');

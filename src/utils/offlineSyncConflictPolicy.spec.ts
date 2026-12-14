import assert from 'node:assert/strict';
import { shouldRetryOfflineConflict } from './offlineSyncConflictPolicy';

assert.equal(shouldRetryOfflineConflict(null, null), true, 'ordinary failed transport may retry');
assert.equal(shouldRetryOfflineConflict('ACCOUNT_NOT_AVAILABLE_TO_BRANCH', ['retry_unchanged']), true);
assert.equal(shouldRetryOfflineConflict('POS_RECEIPT_IDENTITY_COLLISION', ['export_diagnostic']), false);
assert.equal(shouldRetryOfflineConflict('RECOVERY_REVIEW_REQUIRED', []), false);
assert.equal(shouldRetryOfflineConflict('SERVER_CONFLICT', null), false, 'unknown conflict must fail closed');

console.log('offlineSyncConflictPolicy.spec.ts: OK');

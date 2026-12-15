import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const clientSrc = readFileSync(resolve(__dirname, 'client.ts'), 'utf8');
const authSrc = readFileSync(resolve(__dirname, '../store/authStore.ts'), 'utf8');
const branchSrc = readFileSync(resolve(__dirname, '../store/branchStore.ts'), 'utf8');
const appSrc = readFileSync(resolve(__dirname, '../../App.tsx'), 'utf8');

// 1. Session generation guard prevents stale 401/permissions responses from mutating a new session.
assert.match(clientSrc, /export function bumpSessionGeneration/);
assert.match(clientSrc, /_sessionGeneration\s*=\s*sessionGeneration/);
assert.match(clientSrc, /reqGen\s*!==\s*sessionGeneration/);
assert.match(clientSrc, /Accept-Language/);
assert.match(authSrc, /bumpSessionGeneration\(\)/);

// 2. Revoked activeBranch is not preserved when loadBranches() succeeds with a different list.
assert.doesNotMatch(branchSrc, /branches\.find\([^\n]+\)\s*\?\?\s*state\.activeBranch/);

// 3. Root AppErrorBoundary wraps RootNavigator.
assert.match(appSrc, /<AppErrorBoundary>\s*<RootNavigator\s*\/>\s*<\/AppErrorBoundary>/);

console.log('sessionGenerationContract.spec.ts: OK');

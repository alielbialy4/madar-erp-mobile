/**
 * Independent certification audit: no sidebar link may resolve to ParityModule.
 * Run: npx tsx src/utils/sidebarParityAudit.spec.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { webLinkToNav } from '@/navigation/sidebarNavMap';

const menu = readFileSync(resolve(__dirname, '../../../front/src/Layouts/buildSidebarMenu.ts'), 'utf8');
const links = [...menu.matchAll(/link:\s*'(\/[^']+)'/g)].map((m) => m[1]!);
const uniq = [...new Set(links)];
assert.ok(uniq.length >= 50, `expected substantial sidebar inventory, got ${uniq.length}`);

const parity: string[] = [];
for (const link of uniq) {
  const nav = webLinkToNav(link);
  assert.ok(nav, `unmapped sidebar link: ${link}`);
  if (nav.kind === 'more' && nav.screen === 'ParityModule') parity.push(link);
}

assert.equal(parity.length, 0, `ParityModule fallthrough: ${parity.join(', ')}`);

const mobileMenu = readFileSync(resolve(__dirname, '../navigation/buildSidebarMenu.ts'), 'utf8');
assert.match(mobileMenu, /link:\s*'\/ordering\/incoming'/);
assert.match(mobileMenu, /feature:\s*'qr_table_ordering'/);
assert.match(mobileMenu, /link:\s*'\/budgets'/);
assert.match(mobileMenu, /link:\s*'\/intelligence'/);
assert.match(mobileMenu, /link:\s*'\/intelligence\/targets'/);
assert.match(mobileMenu, /link:\s*'\/sales-channels'/);
console.log(`sidebarParityAudit.spec.ts: OK (${uniq.length} links, 0 ParityModule)`);

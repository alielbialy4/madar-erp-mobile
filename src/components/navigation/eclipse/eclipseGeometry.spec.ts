import assert from 'node:assert/strict';
import { buildSculptedDockPaths, resolveEclipseSlotMetrics } from './eclipseGeometry';

const PHONE_WIDTHS = [320, 360, 375, 390, 414, 430, 820];
const FIVE_TABS = ['DashboardTab', 'SalesTab', 'POSTab', 'ProductsTab', 'MoreTab'] as const;

for (const w of PHONE_WIDTHS) {
  const rtl = resolveEclipseSlotMetrics(FIVE_TABS, 'POSTab', 0, true);
  assert.equal(rtl.slots[2].key, 'POSTab');
  assert.equal(rtl.slots[0].visualIndex, 4, `width=${w}: RTL rightmost tab must be DashboardTab`);
  assert.equal(rtl.slots[4].visualIndex, 0, `width=${w}: RTL leftmost tab must be MoreTab`);

  const ltr = resolveEclipseSlotMetrics(FIVE_TABS, 'POSTab', 0, false);
  assert.equal(ltr.slots[0].visualIndex, 0, `width=${w}: LTR leftmost tab must be DashboardTab`);
  assert.equal(ltr.slots[2].visualIndex, 2, `width=${w}: LTR center tab must be POSTab`);
  assert.equal(ltr.slots[4].visualIndex, 4, `width=${w}: LTR rightmost tab must be MoreTab`);

  const paths = buildSculptedDockPaths(w, true);
  assert.ok(paths.bodyPath.startsWith('M '), `width=${w}: valid SVG body path`);
  assert.ok(paths.topRimPath.startsWith('M '), `width=${w}: valid top rim highlight path`);

  // Verify cradle remains symmetrically clear of adjacent slot icon centers
  const rtlPlaced = resolveEclipseSlotMetrics(FIVE_TABS, 'POSTab', paths.svgWidth, true);
  const adjacentRightCenter = rtlPlaced.slots[1].centerX; // SalesTab in RTL is right of center
  const adjacentLeftCenter = rtlPlaced.slots[3].centerX;  // ProductsTab in RTL is left of center
  assert.ok(
    adjacentLeftCenter < paths.cradleLeftX + 6,
    `width=${w}: left neighbor slot center (${adjacentLeftCenter.toFixed(1)}) must clear cradle (${paths.cradleLeftX.toFixed(1)})`,
  );
  assert.ok(
    adjacentRightCenter > paths.cradleRightX - 6,
    `width=${w}: right neighbor slot center (${adjacentRightCenter.toFixed(1)}) must clear cradle (${paths.cradleRightX.toFixed(1)})`,
  );

  // Structural navy bridge underneath the cradle bottom must leave healthy thickness for centered label
  const bridgeHeight = paths.deckBottom - (paths.orbCy + paths.cradleRadius);
  assert.ok(bridgeHeight >= 20, `width=${w}: bottom bridge ${bridgeHeight.toFixed(1)}px must remain >= 20px`);

  // Restricted role without POS renders clean flat-bevel sculpted dock with zero crater
  const restricted = buildSculptedDockPaths(w, false);
  assert.equal(restricted.metrics.orbElevation, 0);
  assert.ok(restricted.bodyPath.endsWith('Z'));
}

console.log('eclipseGeometry.spec.ts: PASS');

import assert from 'node:assert/strict';
import {
  darkColors,
  designColors,
  getColors,
  lightColors,
  madarRoyalNavyPalette,
  wcagContrast,
} from './colors';
import { resolveSurfaceTokens, type SurfaceTier } from '../providers/surfaceTokens';
import { tableStatusColor, tableStatusTone } from '../utils/diningTableStatus';

const ALL_TIERS: SurfaceTier[] = [
  'canvas',
  'light',
  'lightSubtle',
  'signature',
  'navy',
  'navyElevated',
  'accent',
];

function checkPalette(name: string, scheme: 'light' | 'dark', c: typeof lightColors) {
  // Primary solid button contrasts
  assert.ok(
    wcagContrast(c.primaryForeground, c.primary) >= 4.5,
    `${name}: primaryForeground on primary must meet 4.5:1 (got ${wcagContrast(c.primaryForeground, c.primary).toFixed(2)})`,
  );
  assert.ok(
    wcagContrast(c.actionSecondaryFg, c.actionSecondaryBg) >= 4.5,
    `${name}: secondary action must meet 4.5:1`,
  );
  assert.ok(
    wcagContrast(c.actionDarkSecondaryFg, c.actionDarkSecondaryBg) >= 4.5,
    `${name}: dark secondary action must meet 4.5:1`,
  );
  assert.ok(
    wcagContrast(designColors.white, c.solidSuccess) >= 4.5,
    `${name}: solidSuccess button must meet 4.5:1`,
  );
  assert.ok(
    wcagContrast(designColors.white, c.solidWarning) >= 4.5,
    `${name}: solidWarning button must meet 4.5:1`,
  );
  assert.ok(
    wcagContrast(designColors.white, c.solidDanger) >= 4.5,
    `${name}: solidDanger button must meet 4.5:1`,
  );

  // Disabled controls >= 3:1
  assert.ok(
    wcagContrast(c.disabledFg, c.disabledBg) >= 3.0,
    `${name}: disabledFg on disabledBg must be >= 3.0 (got ${wcagContrast(c.disabledFg, c.disabledBg).toFixed(2)})`,
  );

  // Navigation bars
  assert.ok(wcagContrast(c.surfaceHeaderFg, c.surfaceHeader) >= 7.0, `${name}: header text >= 7.0`);
  assert.ok(wcagContrast(c.surfaceHeaderMuted, c.surfaceHeader) >= 4.5, `${name}: header muted >= 4.5`);
  assert.ok(wcagContrast(c.dockFgActive, c.dockActivePill) >= 4.5, `${name}: active dock pill >= 4.5`);
  assert.ok(wcagContrast(c.dockFgInactive, c.dockBg) >= 4.5, `${name}: inactive dock label >= 4.5`);
  // MADAR ECLIPSE HALO X navigation contrast checks
  assert.ok(wcagContrast(c.dockFgActive, c.eclipseBodyBg) >= 7.0, `${name}: eclipse active label on body >= 7.0`);
  assert.ok(wcagContrast(c.dockFgActive, c.eclipseActivePlateBg) >= 7.0, `${name}: eclipse active label on plate >= 7.0`);
  assert.ok(wcagContrast(c.dockFgInactive, c.eclipseBodyBg) >= 4.5, `${name}: eclipse inactive label on body >= 4.5`);
  assert.ok(wcagContrast(c.primaryForeground, c.eclipseCoreBg) >= 4.5, `${name}: eclipse core foreground >= 4.5`);
  assert.ok(
    wcagContrast(c.primaryForeground, c.eclipseCoreUnselectedBg) >= 4.5,
    `${name}: eclipse calm core foreground >= 4.5`,
  );
  assert.ok(wcagContrast(c.eclipseEdgeIndicator, c.eclipseBodyBg) >= 3.0, `${name}: eclipse edge indicator non-text >= 3.0`);
  assert.ok(wcagContrast(c.eclipseOrbitalHighlight, c.eclipseOuterHousing) >= 3.0, `${name}: eclipse orbital highlight on housing >= 3.0`);

  // Every surface tier foregrounds, semantic indicators, soft badges & charts
  for (const tier of ALL_TIERS) {
    const s = resolveSurfaceTokens(c, scheme, tier);
    assert.ok(
      wcagContrast(s.text, s.bg) >= 4.5,
      `${name}/${tier}: text contrast >= 4.5 (got ${wcagContrast(s.text, s.bg).toFixed(2)})`,
    );
    assert.ok(
      wcagContrast(s.textSecondary, s.bg) >= 4.5,
      `${name}/${tier}: textSecondary contrast >= 4.5 (got ${wcagContrast(s.textSecondary, s.bg).toFixed(2)})`,
    );
    assert.ok(
      wcagContrast(s.textMuted, s.bg) >= 4.5,
      `${name}/${tier}: textMuted contrast >= 4.5 (got ${wcagContrast(s.textMuted, s.bg).toFixed(2)})`,
    );
    assert.ok(
      wcagContrast(s.iconAccent, s.bg) >= 3.0,
      `${name}/${tier}: iconAccent contrast >= 3.0 (got ${wcagContrast(s.iconAccent, s.bg).toFixed(2)})`,
    );
    assert.ok(
      wcagContrast(s.success, s.bg) >= 3.0,
      `${name}/${tier}: success contrast >= 3.0 (got ${wcagContrast(s.success, s.bg).toFixed(2)})`,
    );
    assert.ok(
      wcagContrast(s.warning, s.bg) >= 3.0,
      `${name}/${tier}: warning contrast >= 3.0 (got ${wcagContrast(s.warning, s.bg).toFixed(2)})`,
    );
    assert.ok(
      wcagContrast(s.danger, s.bg) >= 3.0,
      `${name}/${tier}: danger contrast >= 3.0 (got ${wcagContrast(s.danger, s.bg).toFixed(2)})`,
    );
    assert.ok(
      wcagContrast(s.softSuccessFg, s.softSuccessBg) >= 4.5,
      `${name}/${tier}: softSuccess badge >= 4.5`,
    );
    assert.ok(
      wcagContrast(s.softWarningFg, s.softWarningBg) >= 4.5,
      `${name}/${tier}: softWarning badge >= 4.5`,
    );
    assert.ok(
      wcagContrast(s.softDangerFg, s.softDangerBg) >= 4.5,
      `${name}/${tier}: softDanger badge >= 4.5`,
    );
    assert.ok(
      wcagContrast(s.softInfoFg, s.softInfoBg) >= 4.5,
      `${name}/${tier}: softInfo badge >= 4.5`,
    );
    assert.ok(
      wcagContrast(s.softNeutralFg, s.softNeutralBg) >= 4.5,
      `${name}/${tier}: softNeutral badge >= 4.5`,
    );
  }

  // Chart series on signature / navy cards
  const navySeries = [
    c.chartNavySeries1,
    c.chartNavySeries2,
    c.chartNavySeries3,
    c.chartNavySeries4,
    c.chartNavySeries5,
  ];
  for (const hex of navySeries) {
    assert.ok(
      wcagContrast(hex, c.surfaceNavy) >= 3.0,
      `${name}: chart series ${hex} on surfaceNavy must be >= 3.0`,
    );
  }
}

checkPalette('light', 'light', lightColors);
checkPalette('dark', 'dark', darkColors);

// Light & Dark distinction
assert.notEqual(lightColors.canvas, darkColors.canvas, 'Light and dark canvas must be distinct');
assert.notEqual(lightColors.surface, darkColors.surface, 'Light and dark secondary reading surfaces must differ');
assert.equal(lightColors.surfaceSignature, madarRoyalNavyPalette.signatureNavy);
assert.equal(lightColors.surfaceNavy, madarRoyalNavyPalette.deepRoyalNavy);

// Tenant branding safety guard against low-contrast yellow/pastel brand colors
const lowContrastTenantHex = ['#', 'FFE600'].join('');
const protectedYellow = getColors('light', lowContrastTenantHex);
assert.ok(
  wcagContrast(protectedYellow.primaryForeground, protectedYellow.primary) >= 4.5,
  'Protected tenant brand must keep >= 4.5:1',
);

// Dining table semantic consistency
assert.equal(tableStatusTone('available'), 'success');
assert.equal(tableStatusColor(lightColors, 'available'), lightColors.success);
assert.equal(tableStatusTone('occupied'), 'danger');
assert.equal(tableStatusColor(lightColors, 'occupied'), lightColors.danger);
assert.equal(tableStatusTone('reserved'), 'warning');
assert.equal(tableStatusColor(lightColors, 'reserved'), lightColors.warning);
assert.equal(tableStatusTone('closed'), 'default');
assert.equal(tableStatusColor(lightColors, 'closed'), lightColors.textMuted);

console.log('royalNavyContrast.spec.ts: PASS');

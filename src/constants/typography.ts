/**
 * MADAR SIGNATURE Typography Scale — 14 Intentional Hierarchy Roles + Legacy Aliases.
 * Tuned for non-clipping Arabic ascenders/descenders and crisp tabular numerals.
 */
export const typography = {
  // Financial & Numeric Hierarchy
  heroMetric: 36,
  largeFinancial: 28,
  financialValue: 20,
  metricLarge: 28,
  metric: 20,
  posTotal: 28,
  posPrice: 15,

  // Editorial & Structural Headings
  display: 28,
  heroTitle: 26,
  pageTitle: 22,
  screenTitle: 22,
  entityTitle: 18,
  sectionTitle: 16,
  cardTitle: 15,
  h1: 26,
  h2: 22,
  h3: 18,
  h4: 16,
  h5: 15,
  subtitle: 14,

  // Body, Rows & Controls
  rowPrimary: 15,
  body: 14,
  bodyEmphasis: 14,
  table: 14,
  buttonLabel: 15,
  controlLabel: 13,
  fieldLabel: 13,
  label: 13,
  rowSecondary: 13,
  posProductName: 14,
  small: 13,

  // Supporting Metadata, Helpers, Badges & Navigation
  helper: 12,
  metadata: 12,
  tiny: 12,
  badge: 11,
  caption: 12,
  statusText: 11,
  navLabel: 11,
  micro: 11,
} as const;

/**
 * MADAR SIGNATURE Geometry, Spacing, Radii & Ergonomic Control Sizing.
 * Base logical grid: 4, 8, 12, 16, 20, 24, 32, 40.
 */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
  massive: 48,
  cardPadding: 16,
  sectionGap: 20,
} as const;

/**
 * Disciplined MADAR SIGNATURE Radius Roles:
 * - Small controls / badges: 8
 * - Standard controls (buttons, inputs, selectors): 12
 * - Standard cards: 16
 * - Feature / Signature cards: 20
 * - Floating dock: 24
 * - Bottom sheets: 26
 */
export const radius = {
  xs: 4,
  sm: 8,
  md: 10,
  lg: 12,
  xl: 14,
  xxl: 16,
  xxxl: 20,
  pill: 999,
  control: 12,
  button: 12,
  input: 12,
  badge: 8,
  card: 16,
  surface: 16,
  feature: 20,
  dock: 24,
  sheet: 26,
} as const;

export const shadows = {
  sm: {
    shadowColor: '#101632',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  md: {
    shadowColor: '#101632',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  lg: {
    shadowColor: '#101632',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 6,
  },
  xl: {
    shadowColor: '#101632',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.20,
    shadowRadius: 36,
    elevation: 10,
  },
  card: {
    shadowColor: '#101632',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  dock: {
    shadowColor: '#101632',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 8,
  },
};

export const rowHeight = {
  dense: 48,
  financial: 54,
  standard: 58,
  operational: 62,
  entity: 66,
} as const;

export const controlHeight = {
  iconSm: 36,
  icon: 44,
  chip: 36,
  buttonSm: 38,
  button: 48,
  buttonLg: 52,
  buttonXl: 56,
  field: 48,
  input: 48,
  nav: 62,
} as const;

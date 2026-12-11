export type AppColors = {
  primary: string;
  primaryPressed: string;
  primaryForeground: string;
  accent: string;
  accentPressed: string;
  accentSoft: string;
  accentBorder: string;
  darkNavy: string;
  iceBlue: string;
  canvas: string;
  background: string;
  surface: string;
  surfacePrimary: string;
  surfaceSecondary: string;
  surfaceElevated: string;
  surfaceRecessed: string;
  surfaceHeader: string;
  surfaceMuted: string;
  surfaceElement: string;
  surfaceHover: string;
  surfaceSignature: string;
  surfaceSignatureFg: string;
  surfaceSignatureMuted: string;
  surfaceSignatureBorder: string;
  pressedSurface: string;
  selectedSurface: string;
  selectedBorder: string;
  focusRing: string;
  border: string;
  borderSubtle: string;
  borderStrong: string;
  divider: string;
  ring: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textCaption: string;
  placeholder: string;
  actionSecondaryBg: string;
  actionSecondaryPressed: string;
  actionSecondaryFg: string;
  disabledBg: string;
  disabledFg: string;
  disabled: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  refund: string;
  financialInflow: string;
  financialOutflow: string;
  softPrimary: string;
  softPrimaryBorder: string;
  softDanger: string;
  softDangerBorder: string;
  softWarning: string;
  softWarningBorder: string;
  softSuccess: string;
  softSuccessBorder: string;
  softInfo: string;
  softInfoBorder: string;
  softNeutral: string;
  softNeutralBorder: string;
  softRefund: string;
  softRefundBorder: string;
  sidebar: string;
  sidebarForeground: string;
  sidebarAccent: string;
  sidebarBorder: string;
  sidebarTextMuted: string;
  sidebarTextHint: string;
  dockBg: string;
  dockBorder: string;
  dockActivePill: string;
  dockFgActive: string;
  dockFgInactive: string;
  skeletonBase: string;
  skeletonHighlight: string;
  brandAccent: string;
  primarySoftStrong: string;
  primarySoftMuted: string;
  primarySoftForeground: string;
  primarySoftBorder: string;
  icon: string;
  shadow: string;
  shadowMd: string;
  overlay: string;
  posShellBg: string;
  tabBarActive: string;
  tabBarInactive: string;
  gradientStart: string;
  gradientEnd: string;
  premiumGold: string;
  metricPositive: string;
  metricNegative: string;
  cardGlow: string;
  ringOffset: string;
  paymentVisaBg: string;
  paymentVisaBorder: string;
  paymentVisaFg: string;
  paymentInstapayBg: string;
  paymentInstapayBorder: string;
  paymentInstapayFg: string;
  paymentEwalletBg: string;
  paymentEwalletBorder: string;
  paymentEwalletFg: string;
  paymentCashBg: string;
  paymentCashBorder: string;
  paymentCashFg: string;
  onPrimary: string;
  shiftAlertBg: string;
  shiftAlertBorder: string;
  shiftAlertFg: string;
  shiftInfoBg: string;
  meshGradient1: string;
  meshGradient2: string;
  meshGradient3: string;
  shadowColored: string;
  navDot: string;
  chartPrimary: string;
  chartSecondary: string;
  chartTertiary: string;
  chartQuaternary: string;
  chartMuted: string;
};

/**
 * MADAR SIGNATURE Brand Anchors & Print/Token Palette.
 * Runtime UI consumes semantic tokens via `useColors()` / `getColors()`.
 */
export const madarSignaturePalette = {
  deepNavy: '#101632',
  royalBlue: '#1677ED',
  iceBlue: '#DCEBFC',
  offWhite: '#F7F6F3',
  white: '#FFFFFF',
} as const;

export const designColors = {
  white: '#FFFFFF',
  black: '#000000',
  // Layered dark navy surfaces
  obsidian: '#0A0E21',
  midnight: '#101632',
  elevated: '#161E42',
  interactive: '#1B254F',
  // Warm editorial light materials
  canvas: '#F7F6F3',
  surface: '#FFFFFF',
  elevatedLight: '#F2F0EB',
  ink: '#101632',
  // MADAR SIGNATURE Royal & Ice Blue
  cobalt: '#1677ED',
  cobaltIntense: '#1260C4',
  cobaltDarkMode: '#388BFD',
  iceBlue: '#DCEBFC',
  // Neutral scale
  slate900: '#101632',
  slate800: '#1B244D',
  slate700: '#323C5E',
  slate600: '#475069',
  slate500: '#5B647D',
  slate400: '#7D869E',
  slate300: '#CBC7BC',
  slate200: '#E2DFD7',
  slate100: '#F2F0EB',
  slate50: '#F7F6F3',
  // Executive Semantic
  success: '#0E7A46',
  warning: '#B54708',
  danger: '#D92D20',
  refund: '#BE123C',
  info: '#1677ED',
  // Token aliases (preserved for thermal print & legacy consumers)
  navy: '#101632',
  navyPressed: '#0A0E21',
  blue: '#1677ED',
  blueLight: '#DCEBFC',
  blueSoft: '#EAF3FE',
  purple: '#475069',
  green: '#0E7A46',
  greenLight: '#CDE9DA',
  greenSoft: '#ECF7F1',
  yellow: '#B54708',
  yellowLight: '#EFE0C2',
  yellowSoft: '#FCF5E8',
  red: '#D92D20',
  redSoft: '#FDF0EF',
  redBorder: '#F4D2CF',
  redDark: '#912018',
  redLight: '#F04438',
  orange: '#B54708',
  cyan: '#1677ED',
  pink: '#BE123C',
  teal: '#0E7A46',
  indigo: '#1677ED',
  gray: '#5B647D',
  grayLight: '#7D869E',
  graySoft: '#F2F0EB',
  grayBorder: '#E2DFD7',
  dark: '#101632',
  darkBorder: '#1F2A56',
  darkSoft: '#161E42',
  darkMuted: '#B8C3DC',
  greenDark: '#0A5C34',
  blueDark: '#1260C4',
  deepNavy: '#101632',
  deepPanel: '#162048',
} as const;

/**
 * MADAR SIGNATURE Light Mode
 * Calm Premium Off-White canvas (#F7F6F3), crisp White cards (#FFFFFF),
 * Deep Navy ink & primary CTAs (#101632), and controlled Royal Blue accents (#1677ED).
 */
export const lightColors: AppColors = {
  primary: '#101632',
  primaryPressed: '#1C2652',
  primaryForeground: '#FFFFFF',
  accent: '#1677ED',
  accentPressed: '#1260C4',
  accentSoft: '#EAF3FE',
  accentBorder: '#DCEBFC',
  darkNavy: '#101632',
  iceBlue: '#DCEBFC',

  canvas: '#F7F6F3',
  background: '#F7F6F3',
  surface: '#FFFFFF',
  surfacePrimary: '#FFFFFF',
  surfaceSecondary: '#F1EFE9',
  surfaceElevated: '#FFFFFF',
  surfaceRecessed: '#E8E5DC',
  surfaceHeader: '#FFFFFF',
  surfaceMuted: '#F1EFE9',
  surfaceElement: '#EEEDE7',
  surfaceHover: '#E5E2D9',
  surfaceSignature: '#101632',
  surfaceSignatureFg: '#FFFFFF',
  surfaceSignatureMuted: 'rgba(220, 235, 252, 0.78)',
  surfaceSignatureBorder: 'rgba(220, 235, 252, 0.16)',
  pressedSurface: '#E5E2D9',
  selectedSurface: '#EAF3FE',
  selectedBorder: '#1677ED',
  focusRing: '#1677ED',

  border: '#E2DFD7',
  borderSubtle: '#ECEAE3',
  borderStrong: '#CAC6BB',
  divider: '#E6E3DC',
  ring: '#1677ED',

  text: '#101632',
  textSecondary: '#444E68',
  textMuted: '#5B647D',
  textCaption: '#78829C',
  placeholder: '#7E87A0',

  actionSecondaryBg: '#ECEAE3',
  actionSecondaryPressed: '#DFDCD2',
  actionSecondaryFg: '#101632',
  disabledBg: '#EAE8E1',
  disabledFg: '#969EB2',
  disabled: '#969EB2',

  success: '#0E7A46',
  warning: '#B54708',
  danger: '#D92D20',
  info: '#1677ED',
  refund: '#BE123C',
  financialInflow: '#0E7A46',
  financialOutflow: '#D92D20',

  softPrimary: '#EAF3FE',
  softPrimaryBorder: '#DCEBFC',
  softDanger: '#FDF0EF',
  softDangerBorder: '#F5D2CF',
  softWarning: '#FCF5E8',
  softWarningBorder: '#F0DFC0',
  softSuccess: '#ECF7F1',
  softSuccessBorder: '#CBE8D8',
  softInfo: '#EAF3FE',
  softInfoBorder: '#DCEBFC',
  softNeutral: '#F1EFE9',
  softNeutralBorder: '#DFDCD3',
  softRefund: '#FFF1F3',
  softRefundBorder: '#FBCFE8',

  sidebar: '#101632',
  sidebarForeground: '#F4F7FC',
  sidebarAccent: '#1B2550',
  sidebarBorder: '#212C5C',
  sidebarTextMuted: '#A5B3D4',
  sidebarTextHint: '#7383AA',

  dockBg: '#101632',
  dockBorder: 'rgba(220, 235, 252, 0.14)',
  dockActivePill: '#1677ED',
  dockFgActive: '#FFFFFF',
  dockFgInactive: 'rgba(220, 235, 252, 0.70)',

  skeletonBase: '#E7E4DC',
  skeletonHighlight: '#F3F1EC',

  brandAccent: '#1677ED',
  primarySoftStrong: '#DCEBFC',
  primarySoftMuted: '#EAF3FE',
  primarySoftForeground: '#101632',
  primarySoftBorder: '#C3DDFB',
  icon: '#495472',

  shadow: 'rgba(16, 22, 50, 0.05)',
  shadowMd: 'rgba(16, 22, 50, 0.13)',
  overlay: 'rgba(10, 14, 33, 0.56)',

  posShellBg: '#F7F6F3',
  tabBarActive: '#FFFFFF',
  tabBarInactive: 'rgba(220, 235, 252, 0.68)',

  gradientStart: '#101632',
  gradientEnd: '#1B2757',
  premiumGold: '#B54708',
  metricPositive: '#0E7A46',
  metricNegative: '#D92D20',
  cardGlow: 'rgba(22, 119, 237, 0.07)',
  ringOffset: '#FFFFFF',

  paymentVisaBg: '#F4F7FC',
  paymentVisaBorder: '#DCEBFC',
  paymentVisaFg: '#101632',
  paymentInstapayBg: '#F6F3FC',
  paymentInstapayBorder: '#E4DCF8',
  paymentInstapayFg: '#101632',
  paymentEwalletBg: '#EFF8F4',
  paymentEwalletBorder: '#CBE8D8',
  paymentEwalletFg: '#101632',
  paymentCashBg: '#F1EFE9',
  paymentCashBorder: '#DFDCD3',
  paymentCashFg: '#101632',
  onPrimary: '#FFFFFF',
  shiftAlertBg: '#FDF0EF',
  shiftAlertBorder: '#F5D2CF',
  shiftAlertFg: '#912018',
  shiftInfoBg: '#EAF3FE',
  meshGradient1: '#F7F6F3',
  meshGradient2: '#EAF3FE',
  meshGradient3: '#F1EFE9',
  shadowColored: 'rgba(16, 22, 50, 0.14)',
  navDot: '#1677ED',

  chartPrimary: '#1677ED',
  chartSecondary: '#101632',
  chartTertiary: '#0E7A46',
  chartQuaternary: '#6687C4',
  chartMuted: '#D7D4CB',
};

/**
 * MADAR SIGNATURE Dark Mode
 * Intentionally layered Deep Navy architecture (#0A0E21 canvas -> #101632 primary surface -> #161E42 / #1B254F elevated),
 * Royal Blue solid primary actions (#1677ED), and comfortable soft-white typography (#F2F5FC).
 */
export const darkColors: AppColors = {
  primary: '#1677ED',
  primaryPressed: '#2E87F5',
  primaryForeground: '#FFFFFF',
  accent: '#3B8DF8',
  accentPressed: '#1677ED',
  accentSoft: 'rgba(22, 119, 237, 0.18)',
  accentBorder: 'rgba(59, 141, 248, 0.36)',
  darkNavy: '#0A0E21',
  iceBlue: '#DCEBFC',

  canvas: '#0A0E21',
  background: '#0A0E21',
  surface: '#101632',
  surfacePrimary: '#101632',
  surfaceSecondary: '#151D3F',
  surfaceElevated: '#1A244D',
  surfaceRecessed: '#070A18',
  surfaceHeader: '#0D1229',
  surfaceMuted: '#151D3F',
  surfaceElement: '#182147',
  surfaceHover: '#1F2B59',
  surfaceSignature: '#151F47',
  surfaceSignatureFg: '#F4F7FD',
  surfaceSignatureMuted: '#B8CAEC',
  surfaceSignatureBorder: 'rgba(59, 141, 248, 0.30)',
  pressedSurface: '#212D5E',
  selectedSurface: 'rgba(22, 119, 237, 0.20)',
  selectedBorder: '#3B8DF8',
  focusRing: '#3B8DF8',

  border: '#1F2A56',
  borderSubtle: '#172044',
  borderStrong: '#2D3C75',
  divider: '#1B254D',
  ring: '#3B8DF8',

  text: '#F2F5FC',
  textSecondary: '#B9C4DD',
  textMuted: '#94A2C2',
  textCaption: '#6C7A9C',
  placeholder: '#647294',

  actionSecondaryBg: '#19234B',
  actionSecondaryPressed: '#222F61',
  actionSecondaryFg: '#EEF3FC',
  disabledBg: '#141C3D',
  disabledFg: '#586587',
  disabled: '#586587',

  success: '#27C97A',
  warning: '#FDB022',
  danger: '#F97066',
  info: '#3B8DF8',
  refund: '#FB7185',
  financialInflow: '#27C97A',
  financialOutflow: '#F97066',

  softPrimary: 'rgba(22, 119, 237, 0.18)',
  softPrimaryBorder: 'rgba(59, 141, 248, 0.34)',
  softDanger: 'rgba(249, 112, 102, 0.15)',
  softDangerBorder: 'rgba(249, 112, 102, 0.32)',
  softWarning: 'rgba(253, 176, 34, 0.15)',
  softWarningBorder: 'rgba(253, 176, 34, 0.32)',
  softSuccess: 'rgba(39, 201, 122, 0.15)',
  softSuccessBorder: 'rgba(39, 201, 122, 0.32)',
  softInfo: 'rgba(59, 141, 248, 0.16)',
  softInfoBorder: 'rgba(59, 141, 248, 0.32)',
  softNeutral: '#161E42',
  softNeutralBorder: '#253266',
  softRefund: 'rgba(251, 113, 133, 0.15)',
  softRefundBorder: 'rgba(251, 113, 133, 0.32)',

  sidebar: '#0B1024',
  sidebarForeground: '#F2F5FC',
  sidebarAccent: '#162048',
  sidebarBorder: '#1C2754',
  sidebarTextMuted: '#94A2C2',
  sidebarTextHint: '#637296',

  dockBg: '#141D40',
  dockBorder: 'rgba(220, 235, 252, 0.15)',
  dockActivePill: '#1677ED',
  dockFgActive: '#FFFFFF',
  dockFgInactive: '#94A2C2',

  skeletonBase: '#151E42',
  skeletonHighlight: '#202D5E',

  brandAccent: '#3B8DF8',
  primarySoftStrong: 'rgba(22, 119, 237, 0.24)',
  primarySoftMuted: 'rgba(22, 119, 237, 0.14)',
  primarySoftForeground: '#DCEBFC',
  primarySoftBorder: 'rgba(59, 141, 248, 0.34)',
  icon: '#9AA8C7',

  shadow: 'rgba(3, 5, 15, 0.44)',
  shadowMd: 'rgba(3, 5, 15, 0.64)',
  overlay: 'rgba(4, 7, 18, 0.74)',

  posShellBg: '#0A0E21',
  tabBarActive: '#FFFFFF',
  tabBarInactive: '#94A2C2',

  gradientStart: '#121A3B',
  gradientEnd: '#1B2859',
  premiumGold: '#FDB022',
  metricPositive: '#27C97A',
  metricNegative: '#F97066',
  cardGlow: 'rgba(22, 119, 237, 0.14)',
  ringOffset: '#101632',

  paymentVisaBg: '#151D3F',
  paymentVisaBorder: '#222F61',
  paymentVisaFg: '#F2F5FC',
  paymentInstapayBg: '#151D3F',
  paymentInstapayBorder: '#222F61',
  paymentInstapayFg: '#F2F5FC',
  paymentEwalletBg: '#151D3F',
  paymentEwalletBorder: '#222F61',
  paymentEwalletFg: '#F2F5FC',
  paymentCashBg: '#151D3F',
  paymentCashBorder: '#222F61',
  paymentCashFg: '#F2F5FC',
  onPrimary: '#FFFFFF',
  shiftAlertBg: 'rgba(249, 112, 102, 0.15)',
  shiftAlertBorder: 'rgba(249, 112, 102, 0.32)',
  shiftAlertFg: '#FDA29B',
  shiftInfoBg: 'rgba(59, 141, 248, 0.16)',
  meshGradient1: '#101632',
  meshGradient2: '#151D3F',
  meshGradient3: '#0A0E21',
  shadowColored: 'rgba(3, 5, 15, 0.56)',
  navDot: '#3B8DF8',

  chartPrimary: '#3B8DF8',
  chartSecondary: '#DCEBFC',
  chartTertiary: '#27C97A',
  chartQuaternary: '#7AA7F9',
  chartMuted: '#222F61',
};

export type ColorScheme = 'light' | 'dark';

function normalizeHex(hex?: string | null): string | null {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(String(hex ?? '').trim());
  return match ? `#${match[1].toUpperCase()}` : null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function mix(hex: string, target: '#FFFFFF' | '#000000', amount: number): string {
  const a = Math.min(1, Math.max(0, amount));
  const src = hexToRgb(hex);
  const dst = hexToRgb(target);
  const channel = (s: number, d: number) => Math.round(s + (d - s) * a).toString(16).padStart(2, '0');
  return `#${channel(src.r, dst.r)}${channel(src.g, dst.g)}${channel(src.b, dst.b)}`.toUpperCase();
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function readableForeground(hex: string): string {
  return relativeLuminance(hex) > 0.58 ? '#101632' : '#FFFFFF';
}

export function getColors(scheme: ColorScheme, tenantPrimaryHex?: string | null): AppColors {
  const base = scheme === 'dark' ? darkColors : lightColors;
  const primary = normalizeHex(tenantPrimaryHex);
  if (!primary) return base;

  // Match Web `applyTenantTheme.ts`: default deep-navy tenant hexes should not
  // crush Dark Mode's high-contrast Royal Blue primary buttons into invisible dark-on-dark fills.
  if (scheme === 'dark' && (primary === '#0F172A' || primary === '#101632' || relativeLuminance(primary) < 0.14)) {
    return base;
  }

  const foreground = readableForeground(primary);
  const soft = scheme === 'dark' ? rgba(primary, 0.18) : rgba(primary, 0.10);
  const border = scheme === 'dark' ? rgba(primary, 0.40) : rgba(primary, 0.24);
  const pressed = mix(primary, scheme === 'dark' ? '#FFFFFF' : '#000000', 0.12);

  return {
    ...base,
    primary,
    primaryPressed: pressed,
    primaryForeground: foreground,
    onPrimary: foreground,
    softPrimary: soft,
    softPrimaryBorder: border,
    primarySoftStrong: soft,
    primarySoftMuted: scheme === 'dark' ? rgba(primary, 0.12) : rgba(primary, 0.07),
    primarySoftForeground: scheme === 'dark' ? '#F2F5FC' : primary,
    primarySoftBorder: border,
    cardGlow: rgba(primary, scheme === 'dark' ? 0.16 : 0.08),
    gradientStart: primary,
    gradientEnd: mix(primary, scheme === 'dark' ? '#FFFFFF' : '#000000', 0.18),
  };
}

/** @deprecated Prefer `useColors()` for theme-aware UI */
export const colors = lightColors;

export type AppColor = keyof AppColors;

/** Web-matched Tenant Theme Preset Swatches (`TenantThemePanel.tsx` + MADAR SIGNATURE Deep Navy & Royal Blue) */
export const TENANT_THEME_PRESETS = [
  { name: 'Signature Navy', hex: '#101632' },
  { name: 'Royal Blue', hex: '#1677ED' },
  { name: 'Indigo', hex: '#4F46E5' },
  { name: 'Blue', hex: '#2563EB' },
  { name: 'Cyan', hex: '#0891B2' },
  { name: 'Teal', hex: '#0D9488' },
  { name: 'Emerald', hex: '#0E7A46' },
  { name: 'Amber', hex: '#B54708' },
  { name: 'Orange', hex: '#EA580C' },
  { name: 'Rose', hex: '#E11D48' },
] as const;

/** Web-matched 8 Kitchen Station Color Swatches (`KitchenStations.tsx`) */
export const KITCHEN_STATION_COLOR_PRESETS = [
  { id: 'red', hex: '#ef4444' },
  { id: 'orange', hex: '#f97316' },
  { id: 'amber', hex: '#f59e0b' },
  { id: 'green', hex: '#22c55e' },
  { id: 'cyan', hex: '#06b6d4' },
  { id: 'blue', hex: '#3b82f6' },
  { id: 'purple', hex: '#8b5cf6' },
  { id: 'pink', hex: '#ec4899' },
] as const;

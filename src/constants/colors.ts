export type AppColors = {
  primary: string;
  primaryPressed: string;
  primaryForeground: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  darkNavy: string;
  background: string;
  surface: string;
  surfaceHeader: string;
  surfaceMuted: string;
  surfaceElement: string;
  surfaceHover: string;
  border: string;
  borderSubtle: string;
  borderStrong: string;
  ring: string;
  text: string;
  textMuted: string;
  textCaption: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  refund: string;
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
  disabled: string;
  sidebar: string;
  sidebarForeground: string;
  sidebarAccent: string;
  sidebarBorder: string;
  sidebarTextMuted: string;
  sidebarTextHint: string;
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
 * MADAR Brand & Executive Operational Fintech — authoritative brand tokens.
 * Runtime UI must use getColors / useColors.
 */
export const designColors = {
  white: '#FFFFFF',
  black: '#000000',
  // Dark materials
  obsidian: '#090D1F',
  midnight: '#101632',
  elevated: '#182147',
  interactive: '#222E5E',
  // Light materials
  canvas: '#F7F6F3',
  surface: '#FFFFFF',
  elevatedLight: '#FAF9F7',
  ink: '#101632',
  // Brand Royal & Ice Blue
  cobalt: '#1677ED',
  cobaltIntense: '#115EC2',
  cobaltDarkMode: '#4C9BFF',
  iceBlue: '#DCEBFC',
  // Neutrals
  slate900: '#101632',
  slate800: '#1D2748',
  slate700: '#334155',
  slate600: '#556078',
  slate500: '#7C879D',
  slate400: '#C5CEDD',
  slate300: '#E2E4DF',
  slate200: '#ECECE7',
  slate100: '#F7F6F3',
  slate50: '#FAF9F7',
  // Semantic
  success: '#149368',
  warning: '#C98216',
  danger: '#D43F46',
  refund: '#C2355B',
  info: '#1677ED',
  // Legacy aliases (migrate away)
  navy: '#101632',
  navyPressed: '#0B1026',
  blue: '#1677ED',
  blueLight: '#B8D7FA',
  blueSoft: '#DCEBFC',
  purple: '#556078',
  green: '#149368',
  greenLight: '#C2E6D8',
  greenSoft: '#EAF7F1',
  yellow: '#C98216',
  yellowLight: '#EDD8AE',
  yellowSoft: '#FAF2E3',
  red: '#D43F46',
  redSoft: '#FBF0F0',
  redBorder: '#ECC5C7',
  redDark: '#A82A30',
  redLight: '#E85D63',
  orange: '#C98216',
  cyan: '#1677ED',
  pink: '#C2355B',
  teal: '#149368',
  indigo: '#1677ED',
  gray: '#556078',
  grayLight: '#7C879D',
  graySoft: '#F7F6F3',
  grayBorder: '#E2E4DF',
  dark: '#101632',
  darkBorder: '#24315C',
  darkSoft: '#182147',
  darkMuted: '#99A5C2',
  greenDark: '#0D7351',
  blueDark: '#115EC2',
  deepNavy: '#101632',
  deepPanel: '#162044',
} as const;

/** Light — MADAR Off-White & Deep Navy */
export const lightColors: AppColors = {
  primary: '#101632',
  primaryPressed: '#0B1026',
  primaryForeground: '#FFFFFF',
  accent: '#1677ED',
  accentSoft: '#DCEBFC',
  accentBorder: '#B0D2FA',
  darkNavy: '#101632',

  background: '#F7F6F3',
  surface: '#FFFFFF',
  surfaceHeader: '#FFFFFF',
  surfaceMuted: '#FAF9F7',
  surfaceElement: '#EFEEE9',
  surfaceHover: '#E7E6E0',

  border: '#E2E4DF',
  borderSubtle: '#ECECE7',
  borderStrong: '#C5CEDD',
  ring: '#1677ED',

  text: '#101632',
  textMuted: '#556078',
  textCaption: '#7C879D',

  success: '#149368',
  warning: '#C98216',
  danger: '#D43F46',
  info: '#1677ED',
  refund: '#C2355B',

  softPrimary: '#DCEBFC',
  softPrimaryBorder: '#B0D2FA',
  softDanger: '#FBF0F0',
  softDangerBorder: '#ECC5C7',
  softWarning: '#FAF2E3',
  softWarningBorder: '#EDD8AE',
  softSuccess: '#EAF7F1',
  softSuccessBorder: '#C2E6D8',
  softInfo: '#DCEBFC',
  softInfoBorder: '#B0D2FA',
  softNeutral: '#F3F2EE',
  softNeutralBorder: '#E2E4DF',
  softRefund: '#FAECF0',
  softRefundBorder: '#EBBFCF',

  disabled: '#7C879D',

  sidebar: '#101632',
  sidebarForeground: '#F7F6F3',
  sidebarAccent: '#182147',
  sidebarBorder: '#24315C',
  sidebarTextMuted: '#99A5C2',
  sidebarTextHint: '#6F7D9B',
  brandAccent: '#1677ED',

  primarySoftStrong: '#DCEBFC',
  primarySoftMuted: '#EDF5FE',
  primarySoftForeground: '#101632',
  primarySoftBorder: '#B0D2FA',
  icon: '#556078',

  shadow: 'rgba(16, 22, 50, 0.06)',
  shadowMd: 'rgba(16, 22, 50, 0.11)',
  overlay: 'rgba(16, 22, 50, 0.54)',

  posShellBg: '#F7F6F3',
  tabBarActive: '#1677ED',
  tabBarInactive: '#7C879D',

  gradientStart: '#101632',
  gradientEnd: '#182147',
  premiumGold: '#C98216',
  metricPositive: '#149368',
  metricNegative: '#D43F46',
  cardGlow: 'rgba(22, 119, 237, 0.06)',
  ringOffset: '#FFFFFF',

  // Payment methods: neutral structure + ink — selection uses ring/accent
  paymentVisaBg: '#FAF9F7',
  paymentVisaBorder: '#E2E4DF',
  paymentVisaFg: '#101632',
  paymentInstapayBg: '#FAF9F7',
  paymentInstapayBorder: '#E2E4DF',
  paymentInstapayFg: '#101632',
  paymentEwalletBg: '#FAF9F7',
  paymentEwalletBorder: '#E2E4DF',
  paymentEwalletFg: '#101632',
  paymentCashBg: '#FAF9F7',
  paymentCashBorder: '#E2E4DF',
  paymentCashFg: '#101632',
  onPrimary: '#FFFFFF',
  shiftAlertBg: '#FBF0F0',
  shiftAlertBorder: '#ECC5C7',
  shiftAlertFg: '#A82A30',
  shiftInfoBg: '#DCEBFC',
  meshGradient1: '#F7F6F3',
  meshGradient2: '#DCEBFC',
  meshGradient3: '#FAF9F7',
  shadowColored: 'rgba(22, 119, 237, 0.14)',
  navDot: '#1677ED',

  chartPrimary: '#1677ED',
  chartSecondary: '#101632',
  chartTertiary: '#556078',
  chartQuaternary: '#3E92F5',
  chartMuted: '#C5CEDD',
};

/** Dark — Deep Navy Obsidian */
export const darkColors: AppColors = {
  primary: '#4C9BFF',
  primaryPressed: '#6FB0FF',
  primaryForeground: '#090D1F',
  accent: '#4C9BFF',
  accentSoft: 'rgba(22, 119, 237, 0.18)',
  accentBorder: 'rgba(76, 155, 255, 0.34)',
  darkNavy: '#090D1F',

  background: '#090D1F',
  surface: '#101632',
  surfaceHeader: '#0D122A',
  surfaceMuted: '#182147',
  surfaceElement: '#202B59',
  surfaceHover: '#28366D',

  border: '#24315C',
  borderSubtle: '#1B2549',
  borderStrong: '#34467E',
  ring: '#4C9BFF',

  text: '#F7F6F3',
  textMuted: '#9BA8C7',
  textCaption: '#6F7D9B',

  success: '#27BD8A',
  warning: '#E0A13B',
  danger: '#EA6369',
  info: '#4C9BFF',
  refund: '#E66083',

  softPrimary: 'rgba(22, 119, 237, 0.18)',
  softPrimaryBorder: 'rgba(76, 155, 255, 0.34)',
  softDanger: 'rgba(234, 99, 105, 0.14)',
  softDangerBorder: 'rgba(234, 99, 105, 0.30)',
  softWarning: 'rgba(224, 161, 59, 0.14)',
  softWarningBorder: 'rgba(224, 161, 59, 0.30)',
  softSuccess: 'rgba(39, 189, 138, 0.14)',
  softSuccessBorder: 'rgba(39, 189, 138, 0.30)',
  softInfo: 'rgba(76, 155, 255, 0.14)',
  softInfoBorder: 'rgba(76, 155, 255, 0.30)',
  softNeutral: '#182147',
  softNeutralBorder: 'rgba(155, 168, 199, 0.18)',
  softRefund: 'rgba(230, 96, 131, 0.14)',
  softRefundBorder: 'rgba(230, 96, 131, 0.30)',

  disabled: '#6F7D9B',

  sidebar: '#090D1F',
  sidebarForeground: '#F7F6F3',
  sidebarAccent: '#182147',
  sidebarBorder: '#24315C',
  sidebarTextMuted: '#6F7D9B',
  sidebarTextHint: '#4B587A',
  brandAccent: '#4C9BFF',

  primarySoftStrong: 'rgba(22, 119, 237, 0.22)',
  primarySoftMuted: 'rgba(22, 119, 237, 0.12)',
  primarySoftForeground: '#DCEBFC',
  primarySoftBorder: 'rgba(76, 155, 255, 0.34)',
  icon: '#9BA8C7',

  shadow: 'rgba(0, 0, 0, 0.45)',
  shadowMd: 'rgba(0, 0, 0, 0.58)',
  overlay: 'rgba(0, 0, 0, 0.72)',

  posShellBg: '#090D1F',
  tabBarActive: '#4C9BFF',
  tabBarInactive: '#6F7D9B',

  gradientStart: '#090D1F',
  gradientEnd: '#182147',
  premiumGold: '#E0A13B',
  metricPositive: '#27BD8A',
  metricNegative: '#EA6369',
  cardGlow: 'rgba(76, 155, 255, 0.08)',
  ringOffset: '#101632',

  paymentVisaBg: '#182147',
  paymentVisaBorder: '#24315C',
  paymentVisaFg: '#F7F6F3',
  paymentInstapayBg: '#182147',
  paymentInstapayBorder: '#24315C',
  paymentInstapayFg: '#F7F6F3',
  paymentEwalletBg: '#182147',
  paymentEwalletBorder: '#24315C',
  paymentEwalletFg: '#F7F6F3',
  paymentCashBg: '#182147',
  paymentCashBorder: '#24315C',
  paymentCashFg: '#F7F6F3',
  onPrimary: '#090D1F',
  shiftAlertBg: 'rgba(234, 99, 105, 0.14)',
  shiftAlertBorder: 'rgba(234, 99, 105, 0.30)',
  shiftAlertFg: '#F5A6A9',
  shiftInfoBg: 'rgba(76, 155, 255, 0.14)',
  meshGradient1: '#101632',
  meshGradient2: '#182147',
  meshGradient3: '#090D1F',
  shadowColored: 'rgba(0, 0, 0, 0.50)',
  navDot: '#4C9BFF',

  chartPrimary: '#4C9BFF',
  chartSecondary: '#DCEBFC',
  chartTertiary: '#9BA8C7',
  chartQuaternary: '#1677ED',
  chartMuted: '#34467E',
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

function readableForeground(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.58 ? '#111827' : '#FFFFFF';
}

export function getColors(scheme: ColorScheme, tenantPrimaryHex?: string | null): AppColors {
  const base = scheme === 'dark' ? darkColors : lightColors;
  const primary = normalizeHex(tenantPrimaryHex);
  if (!primary) return base;

  const foreground = readableForeground(primary);
  const soft = scheme === 'dark' ? rgba(primary, 0.18) : rgba(primary, 0.10);
  const border = scheme === 'dark' ? rgba(primary, 0.42) : rgba(primary, 0.24);
  const pressed = mix(primary, scheme === 'dark' ? '#FFFFFF' : '#000000', 0.12);

  return {
    ...base,
    primary,
    primaryPressed: pressed,
    primaryForeground: foreground,
    softPrimary: soft,
    softPrimaryBorder: border,
    primarySoftStrong: soft,
    primarySoftMuted: scheme === 'dark' ? rgba(primary, 0.12) : rgba(primary, 0.07),
    primarySoftForeground: primary,
    primarySoftBorder: border,
    tabBarActive: primary,
    cardGlow: rgba(primary, scheme === 'dark' ? 0.16 : 0.10),
    gradientStart: primary,
    gradientEnd: mix(primary, scheme === 'dark' ? '#FFFFFF' : '#000000', 0.2),
  };
}

/** @deprecated Prefer `useColors()` for theme-aware UI */
export const colors = lightColors;

export type AppColor = keyof AppColors;

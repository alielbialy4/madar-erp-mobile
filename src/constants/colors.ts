export type AppColors = {
  primary: string;
  primaryPressed: string;
  primaryForeground: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  darkNavy: string;
  signatureNavy: string;
  heroNavy: string;
  elevatedNavy: string;
  iceSilver: string;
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
 * MADAR Signature Editorial 2.0 — static brand reference.
 * Runtime UI must use getColors / useColors.
 */
export const designColors = {
  white: '#FFFFFF',
  black: '#000000',
  // MADAR Signature Editorial 2.0 Core Brand (Navy & Orange Identity)
  signatureNavy: '#101632',
  deepRoyalNavy: '#172B4D',
  elevatedNavy: '#223B63',
  signatureOrange: '#E8552E',
  actionOrange: '#D1421C',
  actionOrangePressed: '#B83513',
  coolCanvas: '#F2F5FA',
  readingSurface: '#FFFFFF',
  iceSilver: '#D6E2F5',
  // Dark materials
  obsidian: '#080C1A',
  midnight: '#101632',
  elevated: '#172B4D',
  interactive: '#223B63',
  // Light materials
  canvas: '#F2F5FA',
  surface: '#FFFFFF',
  elevatedLight: '#F7F9FD',
  ink: '#101632',
  // Semantic Info Blue (retained strictly for informational states)
  infoBlue: '#1D5FD0',
  infoBlueDark: '#164BB0',
  infoBlueLightMode: '#60A5FA',
  // Neutrals
  slate900: '#101632',
  slate800: '#172B4D',
  slate700: '#223B63',
  slate600: '#4B5B7C',
  slate500: '#7383A3',
  slate400: '#B8CBE8',
  slate300: '#D6E2F5',
  slate200: '#E5ECF7',
  slate100: '#F2F5FA',
  slate50: '#F7F9FD',
  // Semantic
  success: '#0E9F6E',
  warning: '#D97706',
  danger: '#DC2626',
  refund: '#BE185D',
  info: '#1D5FD0',
  // Legacy aliases (migrate away)
  navy: '#101632',
  navyPressed: '#0A0F24',
  blue: '#1D5FD0',
  blueLight: '#D6E2F5',
  blueSoft: '#EDF3FC',
  purple: '#4B5B7C',
  green: '#0E9F6E',
  greenLight: '#C8E8DC',
  greenSoft: '#ECFDF5',
  yellow: '#D97706',
  yellowLight: '#FDE68A',
  yellowSoft: '#FFFBEB',
  red: '#DC2626',
  redSoft: '#FEF2F2',
  redBorder: '#FECACA',
  redDark: '#991B1B',
  redLight: '#EF4444',
  orange: '#D97706',
  cyan: '#1D5FD0',
  pink: '#BE185D',
  teal: '#0E9F6E',
  indigo: '#1D5FD0',
  gray: '#4B5B7C',
  grayLight: '#7383A3',
  graySoft: '#F2F5FA',
  grayBorder: '#D6E2F5',
  dark: '#101632',
  darkBorder: '#223B63',
  darkSoft: '#172B4D',
  darkMuted: '#9BB0D3',
  greenDark: '#047857',
  blueDark: '#164BB0',
  deepNavy: '#080C1A',
  deepPanel: '#101632',
} as const;

/** Light — MADAR Signature Editorial 2.0 (Navy & Orange) */
export const lightColors: AppColors = {
  primary: '#D1421C',
  primaryPressed: '#B83513',
  primaryForeground: '#FFFFFF',
  accent: '#172B4D',
  accentSoft: '#FFF1EC',
  accentBorder: '#F7C5B4',
  darkNavy: '#101632',
  signatureNavy: '#101632',
  heroNavy: '#172B4D',
  elevatedNavy: '#223B63',
  iceSilver: '#D6E2F5',

  background: '#F2F5FA',
  surface: '#FFFFFF',
  surfaceHeader: '#FFFFFF',
  surfaceMuted: '#EDF3FC',
  surfaceElement: '#E6EEF9',
  surfaceHover: '#DCE7F7',

  border: '#D6E2F5',
  borderSubtle: '#E5ECF7',
  borderStrong: '#B8CBE8',
  ring: '#E8552E',

  text: '#101632',
  textMuted: '#4B5B7C',
  textCaption: '#7383A3',

  success: '#0E9F6E',
  warning: '#D97706',
  danger: '#DC2626',
  info: '#1D5FD0',
  refund: '#BE185D',

  softPrimary: '#FFF1EC',
  softPrimaryBorder: '#F7C5B4',
  softDanger: '#FEF2F2',
  softDangerBorder: '#FECACA',
  softWarning: '#FFFBEB',
  softWarningBorder: '#FDE68A',
  softSuccess: '#ECFDF5',
  softSuccessBorder: '#A7F3D0',
  softInfo: '#EDF3FC',
  softInfoBorder: '#D6E2F5',
  softNeutral: '#F2F5FA',
  softNeutralBorder: '#D6E2F5',
  softRefund: '#FDF2F8',
  softRefundBorder: '#FBCFE8',

  disabled: '#94A3B8',

  sidebar: '#101632',
  sidebarForeground: '#FFFFFF',
  sidebarAccent: '#E8552E',
  sidebarBorder: '#223B63',
  sidebarTextMuted: '#9BB0D3',
  sidebarTextHint: '#6C80A8',
  brandAccent: '#E8552E',

  primarySoftStrong: '#FDE4DC',
  primarySoftMuted: '#FFF5F1',
  primarySoftForeground: '#9A2C0E',
  primarySoftBorder: '#F7C5B4',
  icon: '#4B5B7C',

  shadow: 'rgba(16, 22, 50, 0.06)',
  shadowMd: 'rgba(16, 22, 50, 0.12)',
  overlay: 'rgba(16, 22, 50, 0.56)',

  posShellBg: '#F2F5FA',
  tabBarActive: '#E8552E',
  tabBarInactive: '#9BB0D3',

  gradientStart: '#172B4D',
  gradientEnd: '#101632',
  premiumGold: '#D97706',
  metricPositive: '#0E9F6E',
  metricNegative: '#DC2626',
  cardGlow: 'rgba(232, 85, 46, 0.09)',
  ringOffset: '#FFFFFF',

  // Payment methods: crisp Reading Surface + Ice Silver border
  paymentVisaBg: '#F7F9FD',
  paymentVisaBorder: '#D6E2F5',
  paymentVisaFg: '#101632',
  paymentInstapayBg: '#F7F9FD',
  paymentInstapayBorder: '#D6E2F5',
  paymentInstapayFg: '#101632',
  paymentEwalletBg: '#F7F9FD',
  paymentEwalletBorder: '#D6E2F5',
  paymentEwalletFg: '#101632',
  paymentCashBg: '#F7F9FD',
  paymentCashBorder: '#D6E2F5',
  paymentCashFg: '#101632',
  onPrimary: '#FFFFFF',
  shiftAlertBg: '#FEF2F2',
  shiftAlertBorder: '#FECACA',
  shiftAlertFg: '#991B1B',
  shiftInfoBg: '#EDF3FC',
  meshGradient1: '#F2F5FA',
  meshGradient2: '#FFF5F1',
  meshGradient3: '#FFFFFF',
  shadowColored: 'rgba(232, 85, 46, 0.20)',
  navDot: '#E8552E',

  chartPrimary: '#E8552E',
  chartSecondary: '#101632',
  chartTertiary: '#1D5FD0',
  chartQuaternary: '#223B63',
  chartMuted: '#D6E2F5',
};

/** Dark — Purposeful Midnight Obsidian & Signature Navy + Orange */
export const darkColors: AppColors = {
  primary: '#D94822',
  primaryPressed: '#E8552E',
  primaryForeground: '#FFFFFF',
  accent: '#D6E2F5',
  accentSoft: 'rgba(232, 85, 46, 0.16)',
  accentBorder: 'rgba(232, 85, 46, 0.36)',
  darkNavy: '#101632',
  signatureNavy: '#101632',
  heroNavy: '#172B4D',
  elevatedNavy: '#223B63',
  iceSilver: '#D6E2F5',

  background: '#080C1A',
  surface: '#101632',
  surfaceHeader: '#0C1126',
  surfaceMuted: '#172B4D',
  surfaceElement: '#223B63',
  surfaceHover: '#2A4673',

  border: '#223B63',
  borderSubtle: '#19294A',
  borderStrong: '#335387',
  ring: '#E8552E',

  text: '#F2F5FA',
  textMuted: '#B5C5E0',
  textCaption: '#7E93B8',

  success: '#34D399',
  warning: '#FBBF24',
  danger: '#F87171',
  info: '#60A5FA',
  refund: '#F472B6',

  softPrimary: 'rgba(232, 85, 46, 0.16)',
  softPrimaryBorder: 'rgba(232, 85, 46, 0.36)',
  softDanger: 'rgba(248, 113, 113, 0.14)',
  softDangerBorder: 'rgba(248, 113, 113, 0.32)',
  softWarning: 'rgba(251, 191, 36, 0.14)',
  softWarningBorder: 'rgba(251, 191, 36, 0.32)',
  softSuccess: 'rgba(52, 211, 153, 0.14)',
  softSuccessBorder: 'rgba(52, 211, 153, 0.32)',
  softInfo: 'rgba(96, 165, 250, 0.14)',
  softInfoBorder: 'rgba(96, 165, 250, 0.32)',
  softNeutral: '#172B4D',
  softNeutralBorder: 'rgba(214, 226, 245, 0.18)',
  softRefund: 'rgba(244, 114, 182, 0.14)',
  softRefundBorder: 'rgba(244, 114, 182, 0.32)',

  disabled: '#6C80A8',

  sidebar: '#080C1A',
  sidebarForeground: '#F2F5FA',
  sidebarAccent: '#E8552E',
  sidebarBorder: '#223B63',
  sidebarTextMuted: '#8FA4CA',
  sidebarTextHint: '#5C7099',
  brandAccent: '#E8552E',

  primarySoftStrong: 'rgba(232, 85, 46, 0.22)',
  primarySoftMuted: 'rgba(232, 85, 46, 0.12)',
  primarySoftForeground: '#FDBA9F',
  primarySoftBorder: 'rgba(232, 85, 46, 0.38)',
  icon: '#B5C5E0',

  shadow: 'rgba(0, 0, 0, 0.45)',
  shadowMd: 'rgba(0, 0, 0, 0.62)',
  overlay: 'rgba(0, 0, 0, 0.76)',

  posShellBg: '#080C1A',
  tabBarActive: '#E8552E',
  tabBarInactive: '#7E93B8',

  gradientStart: '#172B4D',
  gradientEnd: '#101632',
  premiumGold: '#FBBF24',
  metricPositive: '#34D399',
  metricNegative: '#F87171',
  cardGlow: 'rgba(232, 85, 46, 0.16)',
  ringOffset: '#101632',

  paymentVisaBg: '#172B4D',
  paymentVisaBorder: '#223B63',
  paymentVisaFg: '#F2F5FA',
  paymentInstapayBg: '#172B4D',
  paymentInstapayBorder: '#223B63',
  paymentInstapayFg: '#F2F5FA',
  paymentEwalletBg: '#172B4D',
  paymentEwalletBorder: '#223B63',
  paymentEwalletFg: '#F2F5FA',
  paymentCashBg: '#172B4D',
  paymentCashBorder: '#223B63',
  paymentCashFg: '#F2F5FA',
  onPrimary: '#FFFFFF',
  shiftAlertBg: 'rgba(248, 113, 113, 0.14)',
  shiftAlertBorder: 'rgba(248, 113, 113, 0.32)',
  shiftAlertFg: '#FCA5A5',
  shiftInfoBg: 'rgba(96, 165, 250, 0.14)',
  meshGradient1: '#101632',
  meshGradient2: '#172B4D',
  meshGradient3: '#080C1A',
  shadowColored: 'rgba(0, 0, 0, 0.52)',
  navDot: '#E8552E',

  chartPrimary: '#E8552E',
  chartSecondary: '#D6E2F5',
  chartTertiary: '#60A5FA',
  chartQuaternary: '#34D399',
  chartMuted: '#223B63',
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

function hexLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function readableForeground(hex: string): string {
  return hexLuminance(hex) > 0.58 ? '#111827' : '#FFFFFF';
}

export function getColors(scheme: ColorScheme, tenantPrimaryHex?: string | null): AppColors {
  const base = scheme === 'dark' ? darkColors : lightColors;
  const rawPrimary = normalizeHex(tenantPrimaryHex);
  if (!rawPrimary) return base;

  // On dark navy surfaces, very dark tenant brand hexes become unreadable for icons and labels.
  const primary = scheme === 'dark' && hexLuminance(rawPrimary) < 0.22 ? base.primary : rawPrimary;
  const foreground = readableForeground(primary);
  const soft = scheme === 'dark' ? rgba(primary, 0.18) : rgba(primary, 0.10);
  const border = scheme === 'dark' ? rgba(primary, 0.42) : rgba(primary, 0.24);
  const pressed = mix(primary, scheme === 'dark' ? '#FFFFFF' : '#000000', 0.12);
  const softForeground =
    scheme === 'dark'
      ? hexLuminance(primary) < 0.55
        ? mix(primary, '#FFFFFF', 0.62)
        : primary
      : hexLuminance(primary) > 0.55
        ? mix(primary, '#000000', 0.45)
        : primary;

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
    primarySoftForeground: softForeground,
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

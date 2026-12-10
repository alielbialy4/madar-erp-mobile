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
 * MADAR Web-Aligned Design System Tokens (synced with front/src/design-system/globals.css).
 * Runtime UI must consume tokens via useColors() / getColors().
 */
export const designColors = {
  white: '#FFFFFF',
  black: '#000000',
  // Layered dark surfaces (matching Web .dark)
  obsidian: '#070B14',
  midnight: '#0F172A',
  elevated: '#141E30',
  interactive: '#18243A',
  // Airy cool-slate light materials (matching Web :root)
  canvas: '#F8FAFC',
  surface: '#FFFFFF',
  elevatedLight: '#F1F5F9',
  ink: '#0F172A',
  // Brand Royal & Ice Blue
  cobalt: '#2563EB',
  cobaltIntense: '#1D4ED8',
  cobaltDarkMode: '#3B82F6',
  iceBlue: '#DBEAFE',
  // Slate scale
  slate900: '#0F172A',
  slate800: '#1E293B',
  slate700: '#334155',
  slate600: '#475569',
  slate500: '#64748B',
  slate400: '#94A3B8',
  slate300: '#CBD5E1',
  slate200: '#E2E8F0',
  slate100: '#F1F5F9',
  slate50: '#F8FAFC',
  // Executive Semantic (matching Web --semantic-*)
  success: '#15803D',
  warning: '#B45309',
  danger: '#DC2626',
  refund: '#BE123C',
  info: '#2563EB',
  // Token aliases
  navy: '#0F172A',
  navyPressed: '#090E1A',
  blue: '#2563EB',
  blueLight: '#BFDBFE',
  blueSoft: '#EFF6FF',
  purple: '#475569',
  green: '#15803D',
  greenLight: '#D4E8DA',
  greenSoft: '#EEF7F1',
  yellow: '#B45309',
  yellowLight: '#EEE2C8',
  yellowSoft: '#FBF6EB',
  red: '#DC2626',
  redSoft: '#FBF0F0',
  redBorder: '#EFD6D6',
  redDark: '#991B1B',
  redLight: '#EF4444',
  orange: '#B45309',
  cyan: '#2563EB',
  pink: '#BE123C',
  teal: '#3B7654',
  indigo: '#2563EB',
  gray: '#64748B',
  grayLight: '#94A3B8',
  graySoft: '#F1F5F9',
  grayBorder: '#E2E8F0',
  dark: '#0F172A',
  darkBorder: '#1E293B',
  darkSoft: '#141E30',
  darkMuted: '#A8B3C5',
  greenDark: '#166534',
  blueDark: '#1D4ED8',
  deepNavy: '#0F172A',
  deepPanel: '#142B4B',
} as const;

/** Light — Web-Matched Airy Slate (#F8FAFC), Pure White Cards, Deep Navy Primary & Sidebar */
export const lightColors: AppColors = {
  primary: '#0F172A',
  primaryPressed: '#1E293B',
  primaryForeground: '#FFFFFF',
  accent: '#2563EB',
  accentSoft: '#EFF6FF',
  accentBorder: '#BFDBFE',
  darkNavy: '#0F172A',

  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceHeader: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  surfaceElement: '#F1F5F9',
  surfaceHover: '#E2E8F0',

  border: '#E2E8F0',
  borderSubtle: '#EAEFF5',
  borderStrong: '#CBD5E1',
  ring: '#2563EB',

  text: '#0F172A',
  textMuted: '#64748B',
  textCaption: '#94A3B8',

  success: '#15803D',
  warning: '#B45309',
  danger: '#DC2626',
  info: '#2563EB',
  refund: '#BE123C',

  softPrimary: '#F1F5F9',
  softPrimaryBorder: '#CBD5E1',
  softDanger: '#FBF0F0',
  softDangerBorder: '#EFD6D6',
  softWarning: '#FBF6EB',
  softWarningBorder: '#EEE2C8',
  softSuccess: '#EEF7F1',
  softSuccessBorder: '#D4E8DA',
  softInfo: '#EEF3FA',
  softInfoBorder: '#D8E2F1',
  softNeutral: '#F3F5F7',
  softNeutralBorder: '#DFE4EA',
  softRefund: '#FFF1F2',
  softRefundBorder: '#FECDD3',

  disabled: '#94A3B8',

  sidebar: '#0F172A',
  sidebarForeground: '#F1F5F9',
  sidebarAccent: '#1B2840',
  sidebarBorder: '#1E2D45',
  sidebarTextMuted: '#94A3B8',
  sidebarTextHint: '#64748B',
  brandAccent: '#2563EB',

  primarySoftStrong: '#E2E8F0',
  primarySoftMuted: '#F1F5F9',
  primarySoftForeground: '#0F172A',
  primarySoftBorder: '#CBD5E1',
  icon: '#476282',

  shadow: 'rgba(15, 23, 42, 0.06)',
  shadowMd: 'rgba(15, 23, 42, 0.14)',
  overlay: 'rgba(15, 23, 42, 0.52)',

  posShellBg: '#F8FAFC',
  tabBarActive: '#0F172A',
  tabBarInactive: '#64748B',

  gradientStart: '#142B4B',
  gradientEnd: '#213F6B',
  premiumGold: '#B45309',
  metricPositive: '#15803D',
  metricNegative: '#DC2626',
  cardGlow: 'rgba(37, 99, 235, 0.06)',
  ringOffset: '#FFFFFF',

  paymentVisaBg: '#F8FAFC',
  paymentVisaBorder: '#E2E8F0',
  paymentVisaFg: '#0F172A',
  paymentInstapayBg: '#F8FAFC',
  paymentInstapayBorder: '#E2E8F0',
  paymentInstapayFg: '#0F172A',
  paymentEwalletBg: '#F8FAFC',
  paymentEwalletBorder: '#E2E8F0',
  paymentEwalletFg: '#0F172A',
  paymentCashBg: '#F8FAFC',
  paymentCashBorder: '#E2E8F0',
  paymentCashFg: '#0F172A',
  onPrimary: '#FFFFFF',
  shiftAlertBg: '#FBF0F0',
  shiftAlertBorder: '#EFD6D6',
  shiftAlertFg: '#991B1B',
  shiftInfoBg: '#EEF3FA',
  meshGradient1: '#F8FAFC',
  meshGradient2: '#EFF6FF',
  meshGradient3: '#F1F5F9',
  shadowColored: 'rgba(15, 23, 42, 0.12)',
  navDot: '#2563EB',

  chartPrimary: '#254775',
  chartSecondary: '#4D6F9D',
  chartTertiary: '#677C9D',
  chartQuaternary: '#8FA9C9',
  chartMuted: '#BFCEE0',
};

/** Dark — Web-Matched Layered Obsidian Slate (#070B14 / #101827 / #141E30) */
export const darkColors: AppColors = {
  primary: '#3B82F6',
  primaryPressed: '#2563EB',
  primaryForeground: '#FFFFFF',
  accent: '#3B82F6',
  accentSoft: 'rgba(59, 130, 246, 0.16)',
  accentBorder: 'rgba(59, 130, 246, 0.34)',
  darkNavy: '#090E1A',

  background: '#070B14',
  surface: '#101827',
  surfaceHeader: '#0B111E',
  surfaceMuted: '#141E30',
  surfaceElement: '#141E30',
  surfaceHover: '#18243A',

  border: '#1E293B',
  borderSubtle: '#162033',
  borderStrong: '#2D3C56',
  ring: '#3B82F6',

  text: '#F8FAFC',
  textMuted: '#A8B3C5',
  textCaption: '#6F7C91',

  success: '#22C55E',
  warning: '#F59E0B',
  danger: '#EF4444',
  info: '#3B82F6',
  refund: '#FB7185',

  softPrimary: 'rgba(59, 130, 246, 0.15)',
  softPrimaryBorder: 'rgba(59, 130, 246, 0.32)',
  softDanger: 'rgba(239, 68, 68, 0.14)',
  softDangerBorder: 'rgba(239, 68, 68, 0.30)',
  softWarning: 'rgba(245, 158, 11, 0.14)',
  softWarningBorder: 'rgba(245, 158, 11, 0.30)',
  softSuccess: 'rgba(34, 197, 94, 0.14)',
  softSuccessBorder: 'rgba(34, 197, 94, 0.30)',
  softInfo: 'rgba(59, 130, 246, 0.14)',
  softInfoBorder: 'rgba(59, 130, 246, 0.30)',
  softNeutral: '#141E30',
  softNeutralBorder: '#24324A',
  softRefund: 'rgba(251, 113, 133, 0.14)',
  softRefundBorder: 'rgba(251, 113, 133, 0.30)',

  disabled: '#5A677D',

  sidebar: '#090E1A',
  sidebarForeground: '#F1F5F9',
  sidebarAccent: '#141F35',
  sidebarBorder: '#18243C',
  sidebarTextMuted: '#8D9CB5',
  sidebarTextHint: '#5C6B84',
  brandAccent: '#3B82F6',

  primarySoftStrong: 'rgba(59, 130, 246, 0.22)',
  primarySoftMuted: 'rgba(59, 130, 246, 0.13)',
  primarySoftForeground: '#E2E8F0',
  primarySoftBorder: 'rgba(59, 130, 246, 0.32)',
  icon: '#94A3B8',

  shadow: 'rgba(0, 0, 0, 0.42)',
  shadowMd: 'rgba(0, 0, 0, 0.60)',
  overlay: 'rgba(3, 6, 14, 0.74)',

  posShellBg: '#070B14',
  tabBarActive: '#3B82F6',
  tabBarInactive: '#6F7C91',

  gradientStart: '#11223D',
  gradientEnd: '#193259',
  premiumGold: '#F59E0B',
  metricPositive: '#22C55E',
  metricNegative: '#EF4444',
  cardGlow: 'rgba(59, 130, 246, 0.10)',
  ringOffset: '#101827',

  paymentVisaBg: '#141E30',
  paymentVisaBorder: '#1E293B',
  paymentVisaFg: '#F8FAFC',
  paymentInstapayBg: '#141E30',
  paymentInstapayBorder: '#1E293B',
  paymentInstapayFg: '#F8FAFC',
  paymentEwalletBg: '#141E30',
  paymentEwalletBorder: '#1E293B',
  paymentEwalletFg: '#F8FAFC',
  paymentCashBg: '#141E30',
  paymentCashBorder: '#1E293B',
  paymentCashFg: '#F8FAFC',
  onPrimary: '#FFFFFF',
  shiftAlertBg: 'rgba(239, 68, 68, 0.14)',
  shiftAlertBorder: 'rgba(239, 68, 68, 0.30)',
  shiftAlertFg: '#FCA5A5',
  shiftInfoBg: 'rgba(59, 130, 246, 0.14)',
  meshGradient1: '#101827',
  meshGradient2: '#141E30',
  meshGradient3: '#070B14',
  shadowColored: 'rgba(0, 0, 0, 0.50)',
  navDot: '#3B82F6',

  chartPrimary: '#60A5FA',
  chartSecondary: '#93C5FD',
  chartTertiary: '#A8B3C5',
  chartQuaternary: '#3B82F6',
  chartMuted: '#24324A',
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
  return luminance > 0.58 ? '#0F172A' : '#FFFFFF';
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

/** Web-matched 10 Tenant Theme Preset Swatches (`TenantThemePanel.tsx`) */
export const TENANT_THEME_PRESETS = [
  { name: 'Navy', hex: '#0F172A' },
  { name: 'Indigo', hex: '#4F46E5' },
  { name: 'Blue', hex: '#2563EB' },
  { name: 'Cyan', hex: '#06B6D4' },
  { name: 'Teal', hex: '#14B8A6' },
  { name: 'Emerald', hex: '#10B981' },
  { name: 'Green', hex: '#22C55E' },
  { name: 'Amber', hex: '#F59E0B' },
  { name: 'Orange', hex: '#F97316' },
  { name: 'Rose', hex: '#F43F5E' },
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

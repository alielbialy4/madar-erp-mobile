export type AppColors = {
  primary: string;
  primaryPressed: string;
  primaryForeground: string;
  accent: string;
  accentPressed: string;
  accentSoft: string;
  accentBorder: string;
  darkNavy: string;
  deepRoyalNavy: string;
  elevatedNavy: string;
  iceBlue: string;
  iceSilver: string;
  mutedLight: string;
  canvas: string;
  background: string;
  surface: string;
  surfacePrimary: string;
  surfaceSecondary: string;
  surfaceElevated: string;
  surfaceRecessed: string;
  surfaceHeader: string;
  surfaceHeaderBorder: string;
  surfaceHeaderFg: string;
  surfaceHeaderMuted: string;
  surfaceHeaderControlBg: string;
  surfaceHeaderControlPressed: string;
  surfaceMuted: string;
  surfaceElement: string;
  surfaceHover: string;
  surfaceSignature: string;
  surfaceSignatureFg: string;
  surfaceSignatureMuted: string;
  surfaceSignatureBorder: string;
  surfaceNavy: string;
  surfaceNavyElevated: string;
  surfaceNavyPressed: string;
  surfaceNavyBorder: string;
  surfaceNavyDivider: string;
  surfaceNavyFg: string;
  surfaceNavySecondaryFg: string;
  surfaceNavyMutedFg: string;
  surfaceNavyAccent: string;
  pressedSurface: string;
  selectedSurface: string;
  selectedBorder: string;
  focusRing: string;
  border: string;
  borderSubtle: string;
  borderStrong: string;
  divider: string;
  darkDivider: string;
  ring: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textCaption: string;
  placeholder: string;
  actionSecondaryBg: string;
  actionSecondaryPressed: string;
  actionSecondaryFg: string;
  actionDarkSecondaryBg: string;
  actionDarkSecondaryPressed: string;
  actionDarkSecondaryFg: string;
  actionDarkSecondaryBorder: string;
  disabledBg: string;
  disabledFg: string;
  disabled: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  refund: string;
  solidSuccess: string;
  solidWarning: string;
  solidDanger: string;
  solidInfo: string;
  onDarkSuccess: string;
  onDarkWarning: string;
  onDarkDanger: string;
  onDarkInfo: string;
  onDarkSoftSuccess: string;
  onDarkSoftSuccessBorder: string;
  onDarkSoftSuccessFg: string;
  onDarkSoftWarning: string;
  onDarkSoftWarningBorder: string;
  onDarkSoftWarningFg: string;
  onDarkSoftDanger: string;
  onDarkSoftDangerBorder: string;
  onDarkSoftDangerFg: string;
  onDarkSoftInfo: string;
  onDarkSoftInfoBorder: string;
  onDarkSoftInfoFg: string;
  onDarkSoftNeutral: string;
  onDarkSoftNeutralBorder: string;
  onDarkSoftNeutralFg: string;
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
  // MADAR ECLIPSE HALO X — Precision Metal & Luminous Halo Navigation Tokens
  eclipseBodyBg: string;
  eclipseBodyInner: string;
  eclipseBodyBorder: string;
  eclipseRimLight: string;
  eclipseRimMid: string;
  eclipseOuterHousing: string;
  eclipseMetalLight: string;
  eclipseMetalMid: string;
  eclipseMetalDark: string;
  eclipseMetalShadow: string;
  eclipseCoreSeparation: string;
  eclipseCoreBg: string;
  eclipseCoreUnselectedBg: string;
  eclipseCorePressed: string;
  eclipseCoreRim: string;
  eclipseOrbitalHighlight: string;
  eclipseHaloColor: string;
  eclipseActivePlateBg: string;
  eclipseActivePlateBorder: string;
  eclipseEdgeIndicator: string;
  eclipseEdgeIndicatorCore: string;
  eclipseAttentionDot: string;
  skeletonBase: string;
  skeletonHighlight: string;
  skeletonNavyBase: string;
  skeletonNavyHighlight: string;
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
  chartNavySeries1: string;
  chartNavySeries2: string;
  chartNavySeries3: string;
  chartNavySeries4: string;
  chartNavySeries5: string;
};

/**
 * MADAR ROYAL NAVY Brand Anchors.
 * Runtime UI consumes semantic and surface-aware tokens via `useColors()` / `useSurface()`.
 */
export const madarRoyalNavyPalette = {
  signatureNavy: '#101632',
  deepRoyalNavy: '#172B4D',
  elevatedNavy: '#223B63',
  royalActionBlue: '#1D5FD0',
  royalActionBluePressed: '#174EB0',
  coolCanvas: '#F2F5FA',
  primaryLightText: '#FFFFFF',
  secondaryLightText: '#D6E2F5',
  mutedLightText: '#B9C9E2',
  darkSurfaceDivider: '#354664',
  success: '#087A50',
  warning: '#A04B09',
  danger: '#B42318',
} as const;

/** Preserved alias for legacy consumers. */
export const madarSignaturePalette = {
  deepNavy: madarRoyalNavyPalette.signatureNavy,
  royalBlue: madarRoyalNavyPalette.royalActionBlue,
  iceBlue: madarRoyalNavyPalette.secondaryLightText,
  offWhite: madarRoyalNavyPalette.coolCanvas,
  white: madarRoyalNavyPalette.primaryLightText,
} as const;

export const designColors = {
  white: '#FFFFFF',
  black: '#000000',
  // Layered Royal Navy surfaces
  obsidian: '#080D1B',
  midnight: '#101632',
  deepRoyalNavy: '#172B4D',
  elevated: '#223B63',
  interactive: '#2B4878',
  // Cool Ice Neutral surfaces (beige-free)
  canvas: '#F2F5FA',
  surface: '#FFFFFF',
  elevatedLight: '#E8EEF7',
  ink: '#101632',
  // MADAR ROYAL NAVY Blue & Ice Silver
  cobalt: '#1D5FD0',
  cobaltIntense: '#174EB0',
  cobaltDarkMode: '#5D9BFF',
  iceBlue: '#D6E2F5',
  iceSilver: '#D6E2F5',
  mutedLight: '#B9C9E2',
  darkSurfaceDivider: '#354664',
  // Cool Slate Neutral scale
  slate900: '#101632',
  slate800: '#172B4D',
  slate700: '#223B63',
  slate600: '#354664',
  slate500: '#4E5E7A',
  slate400: '#6D7F9E',
  slate300: '#9EB1CC',
  slate200: '#CBD6E6',
  slate100: '#E8EEF7',
  slate50: '#F2F5FA',
  // Accessible Semantic Anchors
  success: '#087A50',
  warning: '#A04B09',
  danger: '#B42318',
  refund: '#B42318',
  info: '#1D5FD0',
  // Token aliases (preserved for thermal print & structural consumers)
  navy: '#101632',
  navyPressed: '#172B4D',
  blue: '#1D5FD0',
  blueLight: '#D6E2F5',
  blueSoft: '#E9F0FC',
  purple: '#475575',
  green: '#087A50',
  greenLight: '#A5D9C2',
  greenSoft: '#E6F5EE',
  yellow: '#A04B09',
  yellowLight: '#E9C398',
  yellowSoft: '#FEF3E6',
  red: '#B42318',
  redSoft: '#FEECEB',
  redBorder: '#F2B4AF',
  redDark: '#871810',
  redLight: '#FF948A',
  orange: '#A04B09',
  cyan: '#1D5FD0',
  pink: '#B42318',
  teal: '#087A50',
  indigo: '#1D5FD0',
  gray: '#4E5E7A',
  grayLight: '#6D7F9E',
  graySoft: '#E8EEF7',
  grayBorder: '#CBD6E6',
  dark: '#101632',
  darkBorder: '#354664',
  darkSoft: '#172B4D',
  darkMuted: '#B9C9E2',
  greenDark: '#065F3E',
  blueDark: '#174EB0',
  deepNavy: '#101632',
  deepPanel: '#172B4D',
} as const;

/**
 * MADAR ROYAL NAVY Light Mode
 * Cool Ice Canvas (#F2F5FA), commanding Signature Navy (#101632) & Deep Royal Navy (#172B4D) cards,
 * Elevated Navy (#223B63) interactive surfaces, crisp White (#FFFFFF) reading/form surfaces where needed,
 * and solid Royal Action Blue (#1D5FD0) primary CTAs.
 */
export const lightColors: AppColors = {
  primary: '#1D5FD0',
  primaryPressed: '#174EB0',
  primaryForeground: '#FFFFFF',
  accent: '#1D5FD0',
  accentPressed: '#174EB0',
  accentSoft: '#E9F0FC',
  accentBorder: '#B3CBF7',
  darkNavy: '#101632',
  deepRoyalNavy: '#172B4D',
  elevatedNavy: '#223B63',
  iceBlue: '#D6E2F5',
  iceSilver: '#D6E2F5',
  mutedLight: '#B9C9E2',

  canvas: '#F2F5FA',
  background: '#F2F5FA',
  surface: '#FFFFFF',
  surfacePrimary: '#FFFFFF',
  surfaceSecondary: '#E8EEF7',
  surfaceElevated: '#FFFFFF',
  surfaceRecessed: '#DCE4F0',
  surfaceHeader: '#101632',
  surfaceHeaderBorder: '#354664',
  surfaceHeaderFg: '#FFFFFF',
  surfaceHeaderMuted: '#D6E2F5',
  surfaceHeaderControlBg: '#223B63',
  surfaceHeaderControlPressed: '#2C4978',
  surfaceMuted: '#EBF0F8',
  surfaceElement: '#E2EAF6',
  surfaceHover: '#D8E3F3',

  surfaceSignature: '#101632',
  surfaceSignatureFg: '#FFFFFF',
  surfaceSignatureMuted: '#D6E2F5',
  surfaceSignatureBorder: '#354664',

  surfaceNavy: '#172B4D',
  surfaceNavyElevated: '#223B63',
  surfaceNavyPressed: '#1E365E',
  surfaceNavyBorder: '#354664',
  surfaceNavyDivider: '#354664',
  surfaceNavyFg: '#FFFFFF',
  surfaceNavySecondaryFg: '#D6E2F5',
  surfaceNavyMutedFg: '#B9C9E2',
  surfaceNavyAccent: '#8BB9FF',

  pressedSurface: '#D8E3F3',
  selectedSurface: '#E6EFFC',
  selectedBorder: '#1D5FD0',
  focusRing: '#1D5FD0',

  border: '#CBD6E6',
  borderSubtle: '#DCE4F0',
  borderStrong: '#9EB1CC',
  divider: '#DCE4F0',
  darkDivider: '#354664',
  ring: '#1D5FD0',

  text: '#101632',
  textSecondary: '#344563',
  textMuted: '#42526E',
  textCaption: '#54647F',
  placeholder: '#687893',

  actionSecondaryBg: '#172B4D',
  actionSecondaryPressed: '#101632',
  actionSecondaryFg: '#FFFFFF',
  actionDarkSecondaryBg: '#223B63',
  actionDarkSecondaryPressed: '#2C4A7A',
  actionDarkSecondaryFg: '#FFFFFF',
  actionDarkSecondaryBorder: '#3E5780',
  disabledBg: '#CBD5E6',
  disabledFg: '#42526E',
  disabled: '#42526E',

  success: '#087A50',
  warning: '#A04B09',
  danger: '#B42318',
  info: '#1D5FD0',
  refund: '#B42318',
  solidSuccess: '#087A50',
  solidWarning: '#A04B09',
  solidDanger: '#B42318',
  solidInfo: '#1D5FD0',

  onDarkSuccess: '#4CE0A2',
  onDarkWarning: '#F7BA4B',
  onDarkDanger: '#FF948A',
  onDarkInfo: '#8BB9FF',

  onDarkSoftSuccess: '#103D39',
  onDarkSoftSuccessBorder: '#1C7056',
  onDarkSoftSuccessFg: '#7CEBC0',
  onDarkSoftWarning: '#3A2C1B',
  onDarkSoftWarningBorder: '#8D5E1E',
  onDarkSoftWarningFg: '#FCD581',
  onDarkSoftDanger: '#42202B',
  onDarkSoftDangerBorder: '#9C3737',
  onDarkSoftDangerFg: '#FFB4AC',
  onDarkSoftInfo: '#1A3466',
  onDarkSoftInfoBorder: '#3E72D2',
  onDarkSoftInfoFg: '#C5DDFF',
  onDarkSoftNeutral: '#223B63',
  onDarkSoftNeutralBorder: '#3D567E',
  onDarkSoftNeutralFg: '#D6E2F5',

  financialInflow: '#087A50',
  financialOutflow: '#B42318',

  softPrimary: '#E9F0FC',
  softPrimaryBorder: '#B3CBF7',
  softDanger: '#FEECEB',
  softDangerBorder: '#F2B4AF',
  softWarning: '#FEF3E6',
  softWarningBorder: '#E9C398',
  softSuccess: '#E6F5EE',
  softSuccessBorder: '#A5D9C2',
  softInfo: '#E9F0FC',
  softInfoBorder: '#B3CBF7',
  softNeutral: '#E8EEF7',
  softNeutralBorder: '#CBD6E6',
  softRefund: '#FEECEB',
  softRefundBorder: '#F2B4AF',

  sidebar: '#101632',
  sidebarForeground: '#FFFFFF',
  sidebarAccent: '#1D5FD0',
  sidebarBorder: '#354664',
  sidebarTextMuted: '#D6E2F5',
  sidebarTextHint: '#B9C9E2',

  dockBg: '#101632',
  dockBorder: '#182A4D',
  dockActivePill: '#1D5FD0',
  dockFgActive: '#FFFFFF',
  dockFgInactive: '#B9C9E2',

  eclipseBodyBg: '#101632',
  eclipseBodyInner: '#172B4D',
  eclipseBodyBorder: '#182A4D',
  eclipseRimLight: '#659CFF',
  eclipseRimMid: '#426CA9',
  eclipseOuterHousing: '#0A1125',
  eclipseMetalLight: '#DBEAFF',
  eclipseMetalMid: '#A9CBFF',
  eclipseMetalDark: '#426CA9',
  eclipseMetalShadow: '#182A4D',
  eclipseCoreSeparation: '#0A1125',
  eclipseCoreBg: '#1D5FD0',
  eclipseCoreUnselectedBg: '#184CA6',
  eclipseCorePressed: '#174EB0',
  eclipseCoreRim: '#A9CBFF',
  eclipseOrbitalHighlight: '#79AEFF',
  eclipseHaloColor: '#79AEFF',
  eclipseActivePlateBg: '#172B4D',
  eclipseActivePlateBorder: '#2C4978',
  eclipseEdgeIndicator: '#79AEFF',
  eclipseEdgeIndicatorCore: '#DBEAFF',
  eclipseAttentionDot: '#FF948A',

  skeletonBase: '#DCE4F0',
  skeletonHighlight: '#ECF1F8',
  skeletonNavyBase: '#20365A',
  skeletonNavyHighlight: '#2C4A7A',

  brandAccent: '#1D5FD0',
  primarySoftStrong: '#D4E3FA',
  primarySoftMuted: '#E9F0FC',
  primarySoftForeground: '#101632',
  primarySoftBorder: '#9FBEF5',
  icon: '#344563',

  shadow: 'rgba(16, 22, 50, 0.08)',
  shadowMd: 'rgba(16, 22, 50, 0.18)',
  overlay: 'rgba(8, 13, 27, 0.64)',

  posShellBg: '#F2F5FA',
  tabBarActive: '#FFFFFF',
  tabBarInactive: '#B9C9E2',

  gradientStart: '#101632',
  gradientEnd: '#172B4D',
  premiumGold: '#A04B09',
  metricPositive: '#087A50',
  metricNegative: '#B42318',
  cardGlow: 'rgba(29, 95, 208, 0.10)',
  ringOffset: '#FFFFFF',

  paymentVisaBg: '#E9F0FC',
  paymentVisaBorder: '#B3CBF7',
  paymentVisaFg: '#101632',
  paymentInstapayBg: '#EEF1FA',
  paymentInstapayBorder: '#C5D0F2',
  paymentInstapayFg: '#172B4D',
  paymentEwalletBg: '#E6F5EE',
  paymentEwalletBorder: '#A5D9C2',
  paymentEwalletFg: '#087A50',
  paymentCashBg: '#E8EEF7',
  paymentCashBorder: '#CBD6E6',
  paymentCashFg: '#101632',
  onPrimary: '#FFFFFF',
  shiftAlertBg: '#FEECEB',
  shiftAlertBorder: '#F2B4AF',
  shiftAlertFg: '#911C13',
  shiftInfoBg: '#E9F0FC',
  meshGradient1: '#F2F5FA',
  meshGradient2: '#E9F0FC',
  meshGradient3: '#E2EAF6',
  shadowColored: 'rgba(16, 22, 50, 0.18)',
  navDot: '#1D5FD0',

  chartPrimary: '#1D5FD0',
  chartSecondary: '#172B4D',
  chartTertiary: '#087A50',
  chartQuaternary: '#4E7FD9',
  chartMuted: '#CBD6E6',
  chartNavySeries1: '#5D9BFF',
  chartNavySeries2: '#4CE0A2',
  chartNavySeries3: '#F7BA4B',
  chartNavySeries4: '#A3C6FF',
  chartNavySeries5: '#FF948A',
};

/**
 * MADAR ROYAL NAVY Dark Mode
 * Distinct darker Obsidian-Navy canvas (#080D1B) with stepped Navy layers:
 * Signature (#0D152C) -> Primary Navy (#13223D) -> Elevated Navy (#1D3357) -> Interactive (#25416E),
 * crisp #2B446D / #354664 borders, Royal Action Blue (#1D5FD0) primary CTAs, and luminous white/ice-silver typography.
 */
export const darkColors: AppColors = {
  primary: '#1D5FD0',
  primaryPressed: '#2D6EE0',
  primaryForeground: '#FFFFFF',
  accent: '#5D9BFF',
  accentPressed: '#1D5FD0',
  accentSoft: 'rgba(29, 95, 208, 0.24)',
  accentBorder: '#3B74D9',
  darkNavy: '#080D1B',
  deepRoyalNavy: '#13223D',
  elevatedNavy: '#1D3357',
  iceBlue: '#D6E2F5',
  iceSilver: '#D6E2F5',
  mutedLight: '#B9C9E2',

  canvas: '#080D1B',
  background: '#080D1B',
  surface: '#111D35',
  surfacePrimary: '#111D35',
  surfaceSecondary: '#172747',
  surfaceElevated: '#1D3357',
  surfaceRecessed: '#060A15',
  surfaceHeader: '#0B1328',
  surfaceHeaderBorder: '#283D63',
  surfaceHeaderFg: '#FFFFFF',
  surfaceHeaderMuted: '#D6E2F5',
  surfaceHeaderControlBg: '#192C4F',
  surfaceHeaderControlPressed: '#223B63',
  surfaceMuted: '#172747',
  surfaceElement: '#1E3259',
  surfaceHover: '#243C69',

  surfaceSignature: '#0E1933',
  surfaceSignatureFg: '#FFFFFF',
  surfaceSignatureMuted: '#D6E2F5',
  surfaceSignatureBorder: '#2D4875',

  surfaceNavy: '#13223D',
  surfaceNavyElevated: '#1D3357',
  surfaceNavyPressed: '#25406B',
  surfaceNavyBorder: '#2D4875',
  surfaceNavyDivider: '#2D4875',
  surfaceNavyFg: '#FFFFFF',
  surfaceNavySecondaryFg: '#D6E2F5',
  surfaceNavyMutedFg: '#B9C9E2',
  surfaceNavyAccent: '#8BB9FF',

  pressedSurface: '#243C69',
  selectedSurface: '#1B3463',
  selectedBorder: '#5D9BFF',
  focusRing: '#5D9BFF',

  border: '#2D4875',
  borderSubtle: '#223659',
  borderStrong: '#436294',
  divider: '#253B61',
  darkDivider: '#2D4875',
  ring: '#5D9BFF',

  text: '#FFFFFF',
  textSecondary: '#D6E2F5',
  textMuted: '#B9C9E2',
  textCaption: '#9DB3D4',
  placeholder: '#8EA6CA',

  actionSecondaryBg: '#1D3357',
  actionSecondaryPressed: '#26426F',
  actionSecondaryFg: '#FFFFFF',
  actionDarkSecondaryBg: '#223B63',
  actionDarkSecondaryPressed: '#2D4B7D',
  actionDarkSecondaryFg: '#FFFFFF',
  actionDarkSecondaryBorder: '#3B5680',
  disabledBg: '#192A4A',
  disabledFg: '#9DB3D4',
  disabled: '#9DB3D4',

  success: '#4CE0A2',
  warning: '#F7BA4B',
  danger: '#FF948A',
  info: '#7EB4FF',
  refund: '#FF8FA3',
  solidSuccess: '#087A50',
  solidWarning: '#A04B09',
  solidDanger: '#B42318',
  solidInfo: '#1D5FD0',

  onDarkSuccess: '#4CE0A2',
  onDarkWarning: '#F7BA4B',
  onDarkDanger: '#FF948A',
  onDarkInfo: '#8BB9FF',

  onDarkSoftSuccess: '#103D39',
  onDarkSoftSuccessBorder: '#1C7056',
  onDarkSoftSuccessFg: '#7CEBC0',
  onDarkSoftWarning: '#3A2C1B',
  onDarkSoftWarningBorder: '#8D5E1E',
  onDarkSoftWarningFg: '#FCD581',
  onDarkSoftDanger: '#42202B',
  onDarkSoftDangerBorder: '#9C3737',
  onDarkSoftDangerFg: '#FFB4AC',
  onDarkSoftInfo: '#1A3466',
  onDarkSoftInfoBorder: '#3E72D2',
  onDarkSoftInfoFg: '#C5DDFF',
  onDarkSoftNeutral: '#1D3357',
  onDarkSoftNeutralBorder: '#38517A',
  onDarkSoftNeutralFg: '#D6E2F5',

  financialInflow: '#4CE0A2',
  financialOutflow: '#FF948A',

  softPrimary: '#1A3466',
  softPrimaryBorder: '#3E72D2',
  softDanger: '#42202B',
  softDangerBorder: '#9C3737',
  softWarning: '#3A2C1B',
  softWarningBorder: '#8D5E1E',
  softSuccess: '#103D39',
  softSuccessBorder: '#1C7056',
  softInfo: '#1A3466',
  softInfoBorder: '#3E72D2',
  softNeutral: '#172747',
  softNeutralBorder: '#2D4875',
  softRefund: '#42202B',
  softRefundBorder: '#9C3737',

  sidebar: '#0A1124',
  sidebarForeground: '#FFFFFF',
  sidebarAccent: '#1D5FD0',
  sidebarBorder: '#24385E',
  sidebarTextMuted: '#D6E2F5',
  sidebarTextHint: '#B9C9E2',

  dockBg: '#0D162C',
  dockBorder: '#283F69',
  dockActivePill: '#1D5FD0',
  dockFgActive: '#FFFFFF',
  dockFgInactive: '#B9C9E2',

  eclipseBodyBg: '#12203E',
  eclipseBodyInner: '#1B2F57',
  eclipseBodyBorder: '#35507D',
  eclipseRimLight: '#89B8FF',
  eclipseRimMid: '#5B89D6',
  eclipseOuterHousing: '#091024',
  eclipseMetalLight: '#DBEAFF',
  eclipseMetalMid: '#A9CBFF',
  eclipseMetalDark: '#426CA9',
  eclipseMetalShadow: '#182A4D',
  eclipseCoreSeparation: '#070C1B',
  eclipseCoreBg: '#1D5FD0',
  eclipseCoreUnselectedBg: '#19499E',
  eclipseCorePressed: '#2D6EE0',
  eclipseCoreRim: '#A9CBFF',
  eclipseOrbitalHighlight: '#79AEFF',
  eclipseHaloColor: '#79AEFF',
  eclipseActivePlateBg: '#1D3357',
  eclipseActivePlateBorder: '#3E5B8C',
  eclipseEdgeIndicator: '#79AEFF',
  eclipseEdgeIndicatorCore: '#DBEAFF',
  eclipseAttentionDot: '#FF948A',

  skeletonBase: '#182A4A',
  skeletonHighlight: '#243D69',
  skeletonNavyBase: '#1D3357',
  skeletonNavyHighlight: '#294675',

  brandAccent: '#5D9BFF',
  primarySoftStrong: '#203E75',
  primarySoftMuted: '#1A3466',
  primarySoftForeground: '#D6E2F5',
  primarySoftBorder: '#3E72D2',
  icon: '#D6E2F5',

  shadow: 'rgba(3, 6, 16, 0.52)',
  shadowMd: 'rgba(3, 6, 16, 0.72)',
  overlay: 'rgba(3, 6, 16, 0.78)',

  posShellBg: '#080D1B',
  tabBarActive: '#FFFFFF',
  tabBarInactive: '#B9C9E2',

  gradientStart: '#0E1933',
  gradientEnd: '#172B4D',
  premiumGold: '#F7BA4B',
  metricPositive: '#4CE0A2',
  metricNegative: '#FF948A',
  cardGlow: 'rgba(93, 155, 255, 0.16)',
  ringOffset: '#111D35',

  paymentVisaBg: '#1A3059',
  paymentVisaBorder: '#355794',
  paymentVisaFg: '#FFFFFF',
  paymentInstapayBg: '#1D2C54',
  paymentInstapayBorder: '#3B548F',
  paymentInstapayFg: '#FFFFFF',
  paymentEwalletBg: '#113B38',
  paymentEwalletBorder: '#1E6E58',
  paymentEwalletFg: '#7CEBC0',
  paymentCashBg: '#172747',
  paymentCashBorder: '#2D4875',
  paymentCashFg: '#FFFFFF',
  onPrimary: '#FFFFFF',
  shiftAlertBg: '#42202B',
  shiftAlertBorder: '#9C3737',
  shiftAlertFg: '#FFB4AC',
  shiftInfoBg: '#1A3466',
  meshGradient1: '#0E1933',
  meshGradient2: '#13223D',
  meshGradient3: '#080D1B',
  shadowColored: 'rgba(3, 6, 16, 0.64)',
  navDot: '#5D9BFF',

  chartPrimary: '#5D9BFF',
  chartSecondary: '#D6E2F5',
  chartTertiary: '#4CE0A2',
  chartQuaternary: '#F7BA4B',
  chartMuted: '#253B61',
  chartNavySeries1: '#5D9BFF',
  chartNavySeries2: '#4CE0A2',
  chartNavySeries3: '#F7BA4B',
  chartNavySeries4: '#A3C6FF',
  chartNavySeries5: '#FF948A',
};

export type ColorScheme = 'light' | 'dark';

function normalizeHex(hex?: string | null): string | null {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(String(hex ?? '').trim());
  return match ? `#${match[1].toUpperCase()}` : null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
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

function linearizeChannel(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG 2.2 sRGB relative luminance (0..1). */
export function wcagLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b);
}

/** WCAG 2.2 contrast ratio between two opaque 6-digit hex colors (1..21). */
export function wcagContrast(hexA: string, hexB: string): number {
  const l1 = wcagLuminance(hexA);
  const l2 = wcagLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function ensureAccessibleBrandPrimary(rawHex: string): { fill: string; foreground: string } {
  const whiteContrast = wcagContrast('#FFFFFF', rawHex);
  const navyContrast = wcagContrast('#101632', rawHex);

  if (whiteContrast >= 4.5) {
    return { fill: rawHex, foreground: '#FFFFFF' };
  }
  if (navyContrast >= 4.5 && wcagLuminance(rawHex) >= 0.45) {
    return { fill: rawHex, foreground: '#101632' };
  }

  // Darken borderline mid-tone tenant colors (e.g. bright amber/orange/cyan) so white labels meet WCAG 2.2 AA (>= 4.5:1)
  let adjusted = rawHex;
  for (let step = 1; step <= 12; step += 1) {
    adjusted = mix(rawHex, '#000000', step * 0.06);
    if (wcagContrast('#FFFFFF', adjusted) >= 4.5) {
      return { fill: adjusted, foreground: '#FFFFFF' };
    }
  }
  return { fill: '#1D5FD0', foreground: '#FFFFFF' };
}

const DEFAULT_NAVY_ANCHORS = new Set(['#0F172A', '#101632', '#172B4D', '#1D5FD0', '#1677ED']);

export function getColors(scheme: ColorScheme, tenantPrimaryHex?: string | null): AppColors {
  const base = scheme === 'dark' ? darkColors : lightColors;
  const rawPrimary = normalizeHex(tenantPrimaryHex);
  if (!rawPrimary || DEFAULT_NAVY_ANCHORS.has(rawPrimary)) return base;

  // Extremely dark custom tenant hexes should not crush primary buttons against navy surfaces.
  if (wcagLuminance(rawPrimary) < 0.04) {
    return base;
  }

  const { fill: primary, foreground } = ensureAccessibleBrandPrimary(rawPrimary);
  const pressed = mix(primary, scheme === 'dark' ? '#FFFFFF' : '#000000', 0.14);
  const soft = scheme === 'dark' ? rgba(primary, 0.22) : rgba(primary, 0.11);
  const border = scheme === 'dark' ? rgba(primary, 0.46) : rgba(primary, 0.28);
  const darkModeSafeAccent =
    scheme === 'dark' && wcagContrast(primary, base.surfaceNavy) < 3.5
      ? mix(primary, '#FFFFFF', 0.32)
      : primary;

  return {
    ...base,
    primary,
    primaryPressed: pressed,
    primaryForeground: foreground,
    onPrimary: foreground,
    brandAccent: darkModeSafeAccent,
    dockActivePill: primary,
    eclipseCoreBg: primary,
    eclipseCoreUnselectedBg: mix(primary, '#000000', 0.16),
    eclipseCorePressed: pressed,
    selectedBorder: darkModeSafeAccent,
    focusRing: darkModeSafeAccent,
    softPrimary: soft,
    softPrimaryBorder: border,
    primarySoftStrong: soft,
    primarySoftMuted: scheme === 'dark' ? rgba(primary, 0.14) : rgba(primary, 0.08),
    primarySoftForeground: scheme === 'dark' ? '#FFFFFF' : '#101632',
    primarySoftBorder: border,
    cardGlow: rgba(primary, scheme === 'dark' ? 0.18 : 0.09),
  };
}

/** @deprecated Prefer `useColors()` for theme-aware UI */
export const colors = lightColors;

export type AppColor = keyof AppColors;

/** Web-matched Tenant Theme Preset Swatches aligned with MADAR ROYAL NAVY */
export const TENANT_THEME_PRESETS = [
  { name: 'Royal Action Blue', hex: '#1D5FD0' },
  { name: 'Signature Navy', hex: '#101632' },
  { name: 'Indigo', hex: '#4F46E5' },
  { name: 'Blue', hex: '#2563EB' },
  { name: 'Cyan', hex: '#0E7490' },
  { name: 'Teal', hex: '#0F766E' },
  { name: 'Emerald', hex: '#087A50' },
  { name: 'Amber', hex: '#A04B09' },
  { name: 'Crimson', hex: '#B42318' },
  { name: 'Rose', hex: '#BE123C' },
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

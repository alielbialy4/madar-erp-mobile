import type { AppColors, ColorScheme } from '@/constants/colors';

export type SurfaceTier =
  | 'canvas'
  | 'light'
  | 'lightSubtle'
  | 'signature'
  | 'navy'
  | 'navyElevated'
  | 'accent';

export type SurfaceTokens = {
  tier: SurfaceTier;
  isDark: boolean;
  bg: string;
  nestedBg: string;
  pressedBg: string;
  border: string;
  borderSubtle: string;
  divider: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textCaption: string;
  iconPrimary: string;
  iconAccent: string;
  iconMuted: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  inflow: string;
  outflow: string;
  softSuccessBg: string;
  softSuccessBorder: string;
  softSuccessFg: string;
  softWarningBg: string;
  softWarningBorder: string;
  softWarningFg: string;
  softDangerBg: string;
  softDangerBorder: string;
  softDangerFg: string;
  softInfoBg: string;
  softInfoBorder: string;
  softInfoFg: string;
  softNeutralBg: string;
  softNeutralBorder: string;
  softNeutralFg: string;
  actionSecondaryBg: string;
  actionSecondaryPressed: string;
  actionSecondaryFg: string;
  actionSecondaryBorder: string;
  inputBg: string;
  inputBorder: string;
  inputPlaceholder: string;
  skeletonBase: string;
  skeletonHighlight: string;
};

export function isDarkSurfaceTier(tier: SurfaceTier, scheme: ColorScheme): boolean {
  if (scheme === 'dark') return true;
  return tier === 'signature' || tier === 'navy' || tier === 'navyElevated' || tier === 'accent';
}

export function resolveSurfaceTokens(
  c: AppColors,
  scheme: ColorScheme,
  tier: SurfaceTier,
): SurfaceTokens {
  const isDark = isDarkSurfaceTier(tier, scheme);

  const bg =
    tier === 'signature'
      ? c.surfaceSignature
      : tier === 'navy'
        ? c.surfaceNavy
        : tier === 'navyElevated'
          ? c.surfaceNavyElevated
          : tier === 'accent'
            ? c.primary
            : tier === 'lightSubtle'
              ? c.surfaceSecondary
              : tier === 'canvas'
                ? c.canvas
                : c.surface;

  const nestedBg =
    tier === 'signature'
      ? c.surfaceNavy
      : tier === 'navy'
        ? c.surfaceNavyElevated
        : tier === 'navyElevated'
          ? c.surfaceSignature
          : tier === 'accent'
            ? c.primaryPressed
            : tier === 'canvas' && scheme === 'dark'
              ? c.surface
              : isDark
                ? c.surfaceNavyElevated
                : c.surfaceMuted;

  const pressedBg =
    tier === 'signature'
      ? c.surfaceNavy
      : tier === 'navy'
        ? c.surfaceNavyElevated
        : tier === 'navyElevated'
          ? c.surfaceNavyPressed
          : tier === 'accent'
            ? c.primaryPressed
            : c.pressedSurface;

  if (isDark) {
    const isAccent = tier === 'accent';
    return {
      tier,
      isDark: true,
      bg,
      nestedBg,
      pressedBg,
      border: isAccent ? c.primaryPressed : c.surfaceNavyBorder,
      borderSubtle: c.surfaceNavyDivider,
      divider: c.surfaceNavyDivider,
      text: isAccent ? c.primaryForeground : c.surfaceNavyFg,
      textSecondary: isAccent ? c.primaryForeground : c.surfaceNavySecondaryFg,
      textMuted: isAccent ? c.primaryForeground : c.surfaceNavyMutedFg,
      textCaption: isAccent ? c.primaryForeground : c.surfaceNavyMutedFg,
      iconPrimary: isAccent ? c.primaryForeground : c.surfaceNavyFg,
      iconAccent: isAccent ? c.primaryForeground : c.surfaceNavyAccent,
      iconMuted: isAccent ? c.primaryForeground : c.surfaceNavyMutedFg,
      success: isAccent ? c.onDarkSoftSuccessFg : c.onDarkSuccess,
      warning: isAccent ? c.onDarkSoftWarningFg : c.onDarkWarning,
      danger: isAccent ? c.onDarkSoftDangerFg : c.onDarkDanger,
      info: isAccent ? c.primaryForeground : c.onDarkInfo,
      inflow: isAccent ? c.onDarkSoftSuccessFg : c.onDarkSuccess,
      outflow: isAccent ? c.onDarkSoftDangerFg : c.onDarkDanger,
      softSuccessBg: c.onDarkSoftSuccess,
      softSuccessBorder: c.onDarkSoftSuccessBorder,
      softSuccessFg: c.onDarkSoftSuccessFg,
      softWarningBg: c.onDarkSoftWarning,
      softWarningBorder: c.onDarkSoftWarningBorder,
      softWarningFg: c.onDarkSoftWarningFg,
      softDangerBg: c.onDarkSoftDanger,
      softDangerBorder: c.onDarkSoftDangerBorder,
      softDangerFg: c.onDarkSoftDangerFg,
      softInfoBg: c.onDarkSoftInfo,
      softInfoBorder: c.onDarkSoftInfoBorder,
      softInfoFg: c.onDarkSoftInfoFg,
      softNeutralBg: c.onDarkSoftNeutral,
      softNeutralBorder: c.onDarkSoftNeutralBorder,
      softNeutralFg: c.onDarkSoftNeutralFg,
      actionSecondaryBg:
        tier === 'navyElevated' ? c.surfaceNavy : c.actionDarkSecondaryBg,
      actionSecondaryPressed: c.actionDarkSecondaryPressed,
      actionSecondaryFg: c.actionDarkSecondaryFg,
      actionSecondaryBorder: c.actionDarkSecondaryBorder,
      inputBg: tier === 'navyElevated' ? c.surfaceNavy : c.surfaceSignature,
      inputBorder: c.actionDarkSecondaryBorder,
      inputPlaceholder: c.surfaceNavyMutedFg,
      skeletonBase: c.skeletonNavyBase,
      skeletonHighlight: c.skeletonNavyHighlight,
    };
  }

  return {
    tier,
    isDark: false,
    bg,
    nestedBg,
    pressedBg,
    border: c.border,
    borderSubtle: c.borderSubtle,
    divider: c.divider,
    text: c.text,
    textSecondary: c.textSecondary,
    textMuted: c.textMuted,
    textCaption: c.textCaption,
    iconPrimary: c.darkNavy,
    iconAccent: c.accent,
    iconMuted: c.textMuted,
    success: c.success,
    warning: c.warning,
    danger: c.danger,
    info: c.info,
    inflow: c.financialInflow,
    outflow: c.financialOutflow,
    softSuccessBg: c.softSuccess,
    softSuccessBorder: c.softSuccessBorder,
    softSuccessFg: c.success,
    softWarningBg: c.softWarning,
    softWarningBorder: c.softWarningBorder,
    softWarningFg: c.warning,
    softDangerBg: c.softDanger,
    softDangerBorder: c.softDangerBorder,
    softDangerFg: c.danger,
    softInfoBg: c.softInfo,
    softInfoBorder: c.softInfoBorder,
    softInfoFg: c.info,
    softNeutralBg: c.softNeutral,
    softNeutralBorder: c.softNeutralBorder,
    softNeutralFg: c.textSecondary,
    actionSecondaryBg: c.actionSecondaryBg,
    actionSecondaryPressed: c.actionSecondaryPressed,
    actionSecondaryFg: c.actionSecondaryFg,
    actionSecondaryBorder: 'transparent',
    inputBg: c.surface,
    inputBorder: c.border,
    inputPlaceholder: c.placeholder,
    skeletonBase: c.skeletonBase,
    skeletonHighlight: c.skeletonHighlight,
  };
}

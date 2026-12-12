import { spacing } from './spacing';

/** MADAR ECLIPSE HALO X Base Metrics (390pt nominal phone baseline) */
export const TAB_BAR_DOCK_HEIGHT = 72;
export const TAB_BAR_POS_LIFT = 28;
export const TAB_BAR_MIN_BOTTOM_INSET = spacing.sm;
export const ECLIPSE_COMPACT_TABLET_MAX_WIDTH = 468;
export const ECLIPSE_HALO_PAD = 8;

export type EclipseDockMetrics = {
  viewportWidth: number;
  dockWidth: number;
  horizontalMargin: number;
  bodyHeight: number;
  cornerRadius: number;
  outerDiameter: number;
  ringStroke: number;
  separationGap: number;
  coreDiameter: number;
  orbElevation: number;
  topOverhang: number;
  cradleHalfWidth: number;
  cradleDepth: number;
  iconSize: number;
  posIconSize: number;
  labelSize: number;
  labelLineHeight: number;
  edgeIndicatorWidth: number;
  haloPad: number;
};

/**
 * Computes balanced architectural proportions across compact phones (320px),
 * standard phones (360-430px), and centered compact tablet dock frames.
 */
export function resolveEclipseDockMetrics(availableWidth: number, hasCenterPos = true): EclipseDockMetrics {
  const w = Math.max(300, Math.round(availableWidth || 390));
  const horizontalMargin = w <= 340 ? 10 : w <= 375 ? 12 : 14;
  const dockWidth = w >= 600
    ? Math.min(ECLIPSE_COMPACT_TABLET_MAX_WIDTH, w - 48)
    : w - horizontalMargin * 2;

  const isCompactPhone = w <= 350;
  const isMidPhone = w > 350 && w < 388;

  const bodyHeight = isCompactPhone ? 68 : 72;
  const cornerRadius = isCompactPhone ? 20 : 22;
  const outerDiameter = isCompactPhone ? 62 : isMidPhone ? 68 : 70;
  const ringStroke = 2;
  const separationGap = isCompactPhone ? 2.5 : 3;
  const coreDiameter = outerDiameter - (ringStroke + separationGap) * 2;
  const orbElevation = hasCenterPos ? (isCompactPhone ? 24 : 28) : 0;
  const haloPad = hasCenterPos ? ECLIPSE_HALO_PAD : 4;
  const topOverhang = hasCenterPos ? orbElevation + haloPad : 6;

  // Cradle aperture adapts smoothly so side icon slots preserve crisp lateral margin on 320px screens.
  const outerRadius = outerDiameter / 2;
  const cradleAir = isCompactPhone ? 4 : 5;
  const cradleDepth = outerDiameter - orbElevation + cradleAir;
  const maxSafeHalfSpan = Math.min(outerRadius + (isCompactPhone ? 14 : 20), dockWidth * 0.165);
  const cradleHalfWidth = Math.round(maxSafeHalfSpan);

  const iconSize = isCompactPhone ? 22 : 24;
  const posIconSize = isCompactPhone ? 26 : 30;
  const labelSize = isCompactPhone ? 10.5 : 11.5;
  const labelLineHeight = isCompactPhone ? 13 : 14;
  const edgeIndicatorWidth = isCompactPhone ? 24 : 30;

  return {
    viewportWidth: w,
    dockWidth,
    horizontalMargin,
    bodyHeight,
    cornerRadius,
    outerDiameter,
    ringStroke,
    separationGap,
    coreDiameter,
    orbElevation,
    topOverhang,
    cradleHalfWidth,
    cradleDepth,
    iconSize,
    posIconSize,
    labelSize,
    labelLineHeight,
    edgeIndicatorWidth,
    haloPad,
  };
}

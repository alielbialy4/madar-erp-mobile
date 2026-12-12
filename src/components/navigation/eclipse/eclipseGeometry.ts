import { resolveEclipseDockMetrics, type EclipseDockMetrics } from '@/constants/tabBar';

export type SculptedDockPaths = {
  metrics: EclipseDockMetrics;
  svgWidth: number;
  svgHeight: number;
  deckTop: number;
  deckBottom: number;
  cradleCenterX: number;
  orbCy: number;
  cradleRadius: number;
  cradleLeftX: number;
  cradleRightX: number;
  bodyPath: string;
  innerPlatePath: string;
  topRimPath: string;
};

export type EclipseSlotMetric = {
  key: string;
  logicalIndex: number;
  visualIndex: number;
  centerX: number;
  slotWidth: number;
  isCenterPos: boolean;
};

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

/**
 * Computes physical slot layout metrics (left -> right SVG coordinates) honoring RTL mirroring.
 * Works identically for 2..5 authorized destinations and centers POSTab when present.
 */
export function resolveEclipseSlotMetrics<K extends string>(
  orderedKeys: readonly K[],
  posKey: K,
  dockWidth: number,
  isRtl: boolean,
): { slots: EclipseSlotMetric[]; posVisualIndex: number | null; cradleCenterX: number } {
  const count = Math.max(1, orderedKeys.length);
  const slotWidth = dockWidth / count;

  const slots: EclipseSlotMetric[] = orderedKeys.map((key, logicalIndex) => {
    const visualIndex = isRtl ? count - 1 - logicalIndex : logicalIndex;
    const centerX = slotWidth * (visualIndex + 0.5);
    return {
      key,
      logicalIndex,
      visualIndex,
      centerX,
      slotWidth,
      isCenterPos: key === posKey,
    };
  });

  const posSlot = slots.find((s) => s.isCenterPos);
  return {
    slots,
    posVisualIndex: posSlot ? posSlot.visualIndex : null,
    cradleCenterX: posSlot ? posSlot.centerX : dockWidth / 2,
  };
}

/**
 * Generates tangent-continuous cubic Bézier SVG geometry for MADAR ECLIPSE HALO X.
 * - Outer contour forms a solid opaque architectural dock with a circular-hugging central cradle.
 * - Left & right S-shoulders transition smoothly (`dy/dx = 0` at deck join, circle tangent at rim join)
 *   into a true circular arc concentric with the elevated POS medallion (`R = outerRadius + airGap`).
 * - Adapts seamlessly to flat architectural top edge when POS is unauthorized for a role.
 */
export function buildSculptedDockPaths(
  availableWidth: number,
  hasCenterPos: boolean,
  cradleCenterXOverride?: number,
): SculptedDockPaths {
  const metrics = resolveEclipseDockMetrics(availableWidth, hasCenterPos);
  const {
    dockWidth: W,
    bodyHeight: H,
    cornerRadius: R,
    outerDiameter,
    orbElevation,
    topOverhang,
    cradleHalfWidth,
  } = metrics;

  const shadowPadBottom = 10;
  const svgWidth = W;
  const svgHeight = topOverhang + H + shadowPadBottom;
  const deckTop = topOverhang;
  const deckBottom = deckTop + H;
  const outerRadius = outerDiameter / 2;

  const cx = Math.min(W - R - cradleHalfWidth - 6, Math.max(R + cradleHalfWidth + 6, cradleCenterXOverride ?? W / 2));
  const orbTop = deckTop - orbElevation;
  const orbCy = orbTop + outerRadius;
  const airGap = metrics.viewportWidth <= 350 ? 4 : 4.5;
  const cradleRadius = outerRadius + airGap;

  if (!hasCenterPos) {
    const bodyPath = [
      `M ${fmt(R)} ${fmt(deckTop)}`,
      `L ${fmt(W - R)} ${fmt(deckTop)}`,
      `A ${fmt(R)} ${fmt(R)} 0 0 1 ${fmt(W)} ${fmt(deckTop + R)}`,
      `L ${fmt(W)} ${fmt(deckBottom - R)}`,
      `A ${fmt(R)} ${fmt(R)} 0 0 1 ${fmt(W - R)} ${fmt(deckBottom)}`,
      `L ${fmt(R)} ${fmt(deckBottom)}`,
      `A ${fmt(R)} ${fmt(R)} 0 0 1 0 ${fmt(deckBottom - R)}`,
      `L 0 ${fmt(deckTop + R)}`,
      `A ${fmt(R)} ${fmt(R)} 0 0 1 ${fmt(R)} ${fmt(deckTop)}`,
      'Z',
    ].join(' ');

    const topRimPath = [
      `M ${fmt(R * 0.6)} ${fmt(deckTop + 0.5)}`,
      `L ${fmt(W - R * 0.6)} ${fmt(deckTop + 0.5)}`,
    ].join(' ');

    const inset = 1.5;
    const ri = Math.max(6, R - inset);
    const innerPlatePath = [
      `M ${fmt(ri + inset)} ${fmt(deckTop + inset)}`,
      `L ${fmt(W - ri - inset)} ${fmt(deckTop + inset)}`,
      `A ${fmt(ri)} ${fmt(ri)} 0 0 1 ${fmt(W - inset)} ${fmt(deckTop + inset + ri)}`,
      `L ${fmt(W - inset)} ${fmt(deckBottom - inset - ri)}`,
      `A ${fmt(ri)} ${fmt(ri)} 0 0 1 ${fmt(W - ri - inset)} ${fmt(deckBottom - inset)}`,
      `L ${fmt(ri + inset)} ${fmt(deckBottom - inset)}`,
      `A ${fmt(ri)} ${fmt(ri)} 0 0 1 ${fmt(inset)} ${fmt(deckBottom - inset - ri)}`,
      `L ${fmt(inset)} ${fmt(deckTop + inset + ri)}`,
      `A ${fmt(ri)} ${fmt(ri)} 0 0 1 ${fmt(ri + inset)} ${fmt(deckTop + inset)}`,
      'Z',
    ].join(' ');

    return {
      metrics,
      svgWidth,
      svgHeight,
      deckTop,
      deckBottom,
      cradleCenterX: W / 2,
      orbCy,
      cradleRadius,
      cradleLeftX: W / 2,
      cradleRightX: W / 2,
      bodyPath,
      innerPlatePath,
      topRimPath,
    };
  }

  // Circle join angle below orb horizontal midline: 16 deg gives an open, sculptural concave cradle.
  const theta = (16 * Math.PI) / 180;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  const joinLeftX = cx - cradleRadius * cosT;
  const joinRightX = cx + cradleRadius * cosT;
  const joinY = orbCy + cradleRadius * sinT;
  const troughY = orbCy + cradleRadius;

  // Shoulder starts far enough outside joinX for a shallow, fluid S-curve tangent transition.
  const cradleLeftX = Math.max(R + 4, Math.min(cx - cradleHalfWidth, joinLeftX - 16));
  const cradleRightX = Math.min(W - R - 4, Math.max(cx + cradleHalfWidth, joinRightX + 16));

  // Tangent handle at deck corner (horizontal) & join point (perpendicular to radial direction).
  const deckHandleDx = Math.max(10, (joinLeftX - cradleLeftX) * 0.62);
  const joinTangentLen = 11.5;

  // Quarter-arc style cubic factor for angle sweep (90 - 16 = 74 deg): (4/3) * tan(74deg / 4) * R
  const arcHandle = (4 / 3) * Math.tan(((90 - 16) * Math.PI) / 180 / 4) * cradleRadius;
  const jxHandle = arcHandle * sinT;
  const jyHandle = arcHandle * cosT;

  const lShoulderCp1X = cradleLeftX + deckHandleDx;
  const lShoulderCp1Y = deckTop;
  const lShoulderCp2X = joinLeftX - joinTangentLen * sinT;
  const lShoulderCp2Y = joinY - joinTangentLen * cosT;

  const rShoulderCp1X = joinRightX + joinTangentLen * sinT;
  const rShoulderCp1Y = joinY - joinTangentLen * cosT;
  const rShoulderCp2X = cradleRightX - deckHandleDx;
  const rShoulderCp2Y = deckTop;

  const cradleCommands = [
    `M ${fmt(R)} ${fmt(deckTop)}`,
    `L ${fmt(cradleLeftX)} ${fmt(deckTop)}`,
    `C ${fmt(lShoulderCp1X)} ${fmt(lShoulderCp1Y)} ${fmt(lShoulderCp2X)} ${fmt(lShoulderCp2Y)} ${fmt(joinLeftX)} ${fmt(joinY)}`,
    `C ${fmt(joinLeftX + jxHandle)} ${fmt(joinY + jyHandle)} ${fmt(cx - arcHandle)} ${fmt(troughY)} ${fmt(cx)} ${fmt(troughY)}`,
    `C ${fmt(cx + arcHandle)} ${fmt(troughY)} ${fmt(joinRightX - jxHandle)} ${fmt(joinY + jyHandle)} ${fmt(joinRightX)} ${fmt(joinY)}`,
    `C ${fmt(rShoulderCp1X)} ${fmt(rShoulderCp1Y)} ${fmt(rShoulderCp2X)} ${fmt(rShoulderCp2Y)} ${fmt(cradleRightX)} ${fmt(deckTop)}`,
    `L ${fmt(W - R)} ${fmt(deckTop)}`,
  ];

  const bodyPath = [
    ...cradleCommands,
    `A ${fmt(R)} ${fmt(R)} 0 0 1 ${fmt(W)} ${fmt(deckTop + R)}`,
    `L ${fmt(W)} ${fmt(deckBottom - R)}`,
    `A ${fmt(R)} ${fmt(R)} 0 0 1 ${fmt(W - R)} ${fmt(deckBottom)}`,
    `L ${fmt(R)} ${fmt(deckBottom)}`,
    `A ${fmt(R)} ${fmt(R)} 0 0 1 0 ${fmt(deckBottom - R)}`,
    `L 0 ${fmt(deckTop + R)}`,
    `A ${fmt(R)} ${fmt(R)} 0 0 1 ${fmt(R)} ${fmt(deckTop)}`,
    'Z',
  ].join(' ');

  // Crisp upper metallic bevel highlight along top edge and sculpted cradle rim only.
  const rimY = deckTop + 0.6;
  const topRimPath = [
    `M ${fmt(R * 0.45)} ${fmt(rimY + (R * 0.14))}`,
    `Q ${fmt(R * 0.68)} ${fmt(rimY)} ${fmt(R)} ${fmt(rimY)}`,
    `L ${fmt(cradleLeftX)} ${fmt(rimY)}`,
    `C ${fmt(lShoulderCp1X)} ${fmt(lShoulderCp1Y + 0.6)} ${fmt(lShoulderCp2X)} ${fmt(lShoulderCp2Y + 0.6)} ${fmt(joinLeftX)} ${fmt(joinY + 0.6)}`,
    `C ${fmt(joinLeftX + jxHandle)} ${fmt(joinY + jyHandle + 0.6)} ${fmt(cx - arcHandle)} ${fmt(troughY + 0.6)} ${fmt(cx)} ${fmt(troughY + 0.6)}`,
    `C ${fmt(cx + arcHandle)} ${fmt(troughY + 0.6)} ${fmt(joinRightX - jxHandle)} ${fmt(joinY + jyHandle + 0.6)} ${fmt(joinRightX)} ${fmt(joinY + 0.6)}`,
    `C ${fmt(rShoulderCp1X)} ${fmt(rShoulderCp1Y + 0.6)} ${fmt(rShoulderCp2X)} ${fmt(rShoulderCp2Y + 0.6)} ${fmt(cradleRightX)} ${fmt(rimY)}`,
    `L ${fmt(W - R)} ${fmt(rimY)}`,
    `Q ${fmt(W - R * 0.68)} ${fmt(rimY)} ${fmt(W - R * 0.45)} ${fmt(rimY + (R * 0.14))}`,
  ].join(' ');

  // Subtle recessed inner bevel frame tracing the upper body for machined depth in dark & light modes.
  const innerPlatePath = bodyPath;

  return {
    metrics,
    svgWidth,
    svgHeight,
    deckTop,
    deckBottom,
    cradleCenterX: cx,
    orbCy,
    cradleRadius,
    cradleLeftX,
    cradleRightX,
    bodyPath,
    innerPlatePath,
    topRimPath,
  };
}

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { AppColors } from '@/constants/colors';
import { buildSculptedDockPaths, resolveEclipseSlotMetrics } from './eclipseGeometry';
import { EclipseBodySvg } from './EclipseBodySvg';
import { EclipseEdgeIndicator } from './EclipseEdgeIndicator';
import { EclipseOrbitalPosControl } from './EclipseOrbitalPosControl';
import { EclipseTabItem, type EclipseVariantMode } from './EclipseTabItem';

export type EclipseDestinationItem = {
  key: string;
  label: string;
  icon: string;
  focused: boolean;
  isCenterPos?: boolean;
  attentionDot?: boolean;
  onPress: () => void;
};

type Props = {
  c: AppColors;
  isDark: boolean;
  availableWidth: number;
  items: EclipseDestinationItem[];
  isRtlDirection: boolean;
  variant?: EclipseVariantMode;
  forceReducedMotion?: boolean;
};

/**
 * Shared interactive host for MADAR ECLIPSE HALO X navigation.
 * Renders identical sculpted geometry & orbital motion in both Design Lab and production `PremiumBottomNav`.
 */
export function EclipseHaloNav({
  c,
  isDark,
  availableWidth,
  items,
  isRtlDirection,
  variant = 'hybrid',
  forceReducedMotion,
}: Props) {
  const systemReduced = useReducedMotion();
  const reducedMotion = forceReducedMotion ?? systemReduced;

  const posItem = items.find((i) => i.isCenterPos);
  const hasCenterPos = Boolean(posItem);

  const preliminaryMetrics = useMemo(
    () => buildSculptedDockPaths(availableWidth, hasCenterPos),
    [availableWidth, hasCenterPos],
  );

  const orderedKeys = useMemo(() => items.map((i) => i.key), [items]);

  const slotLayout = useMemo(
    () =>
      resolveEclipseSlotMetrics(
        orderedKeys,
        posItem?.key ?? '__none__',
        preliminaryMetrics.svgWidth,
        isRtlDirection,
      ),
    [orderedKeys, posItem?.key, preliminaryMetrics.svgWidth, isRtlDirection],
  );

  const paths = useMemo(
    () =>
      buildSculptedDockPaths(
        availableWidth,
        hasCenterPos,
        hasCenterPos ? slotLayout.cradleCenterX : undefined,
      ),
    [availableWidth, hasCenterPos, slotLayout.cradleCenterX],
  );

  const activeItem = items.find((i) => i.focused) ?? null;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.root,
        {
          width: paths.svgWidth,
          height: paths.deckBottom,
        },
      ]}
    >
      {/* Opaque Signature Navy Sculpted Silhouette */}
      <View
        pointerEvents="none"
        style={[
          styles.svgStage,
          {
            width: paths.svgWidth,
            height: paths.svgHeight,
          },
        ]}
      >
        <EclipseBodySvg c={c} paths={paths} isDark={isDark} />
      </View>

      {/* Upper Edge Luminous Active Indicator */}
      <EclipseEdgeIndicator
        c={c}
        slots={slotLayout.slots}
        activeKey={activeItem?.key ?? null}
        deckTop={paths.deckTop}
        indicatorWidth={paths.metrics.edgeIndicatorWidth}
        reducedMotion={reducedMotion}
        elevatedHighlight={variant !== 'precision_metal'}
      />

      {/* Physical Slot-Aligned Interactive Tabs (direction-agnostic coordinates matching SVG & indicator) */}
      <View
        pointerEvents="box-none"
        style={[
          styles.tabsRow,
          {
            top: paths.deckTop,
            width: paths.svgWidth,
            height: paths.metrics.bodyHeight,
          },
        ]}
      >
        {items.map((item, idx) => {
          if (item.isCenterPos) return null;
          const slot = slotLayout.slots[idx];
          if (!slot) return null;
          const slotLeft = slot.visualIndex * slot.slotWidth;
          return (
            <EclipseTabItem
              key={item.key}
              c={c}
              label={item.label}
              icon={item.icon}
              focused={item.focused}
              iconSize={paths.metrics.iconSize}
              labelSize={paths.metrics.labelSize}
              labelLineHeight={paths.metrics.labelLineHeight}
              attentionDot={item.attentionDot}
              reducedMotion={reducedMotion}
              slotLeft={slotLeft}
              slotWidth={slot.slotWidth}
              onPress={item.onPress}
            />
          );
        })}
      </View>

      {/* Elevated 5-Layer Multilayered POS Orbital Control */}
      {posItem ? (
        <EclipseOrbitalPosControl
          c={c}
          metrics={paths.metrics}
          centerX={paths.cradleCenterX}
          orbCy={paths.orbCy}
          deckBottom={paths.deckBottom}
          slotWidth={paths.svgWidth / Math.max(1, items.length)}
          label={posItem.label}
          focused={posItem.focused}
          attentionDot={posItem.attentionDot}
          reducedMotion={reducedMotion}
          variant={variant}
          onPress={posItem.onPress}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'relative',
    alignSelf: 'center',
  },
  svgStage: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  tabsRow: {
    position: 'absolute',
    left: 0,
    zIndex: 6,
  },
});

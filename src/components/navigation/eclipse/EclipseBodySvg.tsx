import React, { useId } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import type { AppColors } from '@/constants/colors';
import type { SculptedDockPaths } from './eclipseGeometry';

type Props = {
  c: AppColors;
  paths: SculptedDockPaths;
  isDark: boolean;
};

/**
 * Memoized opaque Signature Navy dock silhouette with subtle chamfer rim highlight.
 * Re-renders strictly on geometry or theme changes, never on active tab transitions.
 */
export const EclipseBodySvg = React.memo(function EclipseBodySvg({ c, paths, isDark }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const rimGradId = `eclipse-rim-${uid}`;
  const bodyGradId = `eclipse-body-${uid}`;

  const shadowStyle =
    Platform.OS === 'web'
      ? ({
          filter: `drop-shadow(0px 10px 22px ${c.shadowMd}) drop-shadow(0px 3px 8px ${c.shadow})`,
        } as object)
      : {
          shadowColor: c.shadowMd,
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: isDark ? 0.45 : 0.24,
          shadowRadius: 18,
          elevation: 10,
        };

  return (
    <View
      pointerEvents="none"
      style={[
        {
          width: paths.svgWidth,
          height: paths.svgHeight,
        },
        shadowStyle,
      ]}
    >
      <Svg width={paths.svgWidth} height={paths.svgHeight} viewBox={`0 0 ${paths.svgWidth} ${paths.svgHeight}`}>
        <Defs>
          <LinearGradient id={bodyGradId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={c.eclipseBodyBg} stopOpacity={1} />
            <Stop offset="100%" stopColor={isDark ? c.eclipseOuterHousing : c.eclipseBodyBg} stopOpacity={1} />
          </LinearGradient>
          <LinearGradient id={rimGradId} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor={c.eclipseBodyBorder} stopOpacity={0.65} />
            <Stop offset="26%" stopColor={c.eclipseRimMid} stopOpacity={0.8} />
            <Stop offset="50%" stopColor={c.eclipseRimLight} stopOpacity={0.95} />
            <Stop offset="74%" stopColor={c.eclipseRimMid} stopOpacity={0.8} />
            <Stop offset="100%" stopColor={c.eclipseBodyBorder} stopOpacity={0.65} />
          </LinearGradient>
        </Defs>

        {/* Solid opaque architectural dock silhouette */}
        <Path
          d={paths.bodyPath}
          fill={`url(#${bodyGradId})`}
          stroke={c.eclipseBodyBorder}
          strokeWidth={1.15}
        />

        {/* Restrained machined upper chamfer highlight across deck & cradle shoulders */}
        <Path
          d={paths.topRimPath}
          fill="none"
          stroke={`url(#${rimGradId})`}
          strokeWidth={1.15}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
});

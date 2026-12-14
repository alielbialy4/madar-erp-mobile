import React from 'react';
import Svg, { G, Path, Rect } from 'react-native-svg';

type Props = {
  size?: number;
  color: string;
  accentColor: string;
  focused?: boolean;
};

/**
 * Custom optical-centered POS Terminal vector icon crafted on a 32x32 grid
 * to match MADAR Phosphor stroke harmony while keeping display, keypad, and till crisp at 26-30px.
 */
export const EclipsePosIcon = React.memo(function EclipsePosIcon({
  size = 28,
  color,
  accentColor,
  focused = false,
}: Props) {
  const screenOpacity = focused ? 0.42 : 0.24;
  const tillOpacity = focused ? 0.34 : 0.16;

  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {/* Display pole + customer price turret */}
      <Path
        d="M11 8.5V11.2"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Rect
        x={7.5}
        y={4}
        width={11}
        height={4.8}
        rx={1.5}
        fill={accentColor}
        fillOpacity={focused ? 0.55 : 0.26}
        stroke={color}
        strokeWidth={1.9}
      />

      {/* Angled POS terminal body with duotone keypad screen */}
      <G>
        <Path
          d="M7.2 11.4H24.8C25.55 11.4 26.22 11.9 26.42 12.62L28.2 19.8H3.8L5.58 12.62C5.78 11.9 6.45 11.4 7.2 11.4Z"
          fill={accentColor}
          fillOpacity={screenOpacity}
          stroke={color}
          strokeWidth={1.95}
          strokeLinejoin="round"
        />

        {/* Crisp optical keypad matrix */}
        <Rect x={8} y={13.7} width={2.5} height={2} rx={0.9} fill={color} />
        <Rect x={12.4} y={13.7} width={2.5} height={2} rx={0.9} fill={color} />
        <Rect x={16.8} y={13.7} width={2.5} height={2} rx={0.9} fill={color} />
        <Rect x={21.2} y={13.7} width={2.8} height={4.5} rx={1.1} fill={focused ? accentColor : color} />
        <Rect x={8} y={16.7} width={2.5} height={1.8} rx={0.9} fill={color} />
        <Rect x={12.4} y={16.7} width={6.9} height={1.8} rx={0.9} fill={color} />
      </G>

      {/* Cash till drawer base + pull slot */}
      <Rect
        x={3.6}
        y={20.6}
        width={24.8}
        height={6.6}
        rx={2.1}
        fill={accentColor}
        fillOpacity={tillOpacity}
        stroke={color}
        strokeWidth={2}
      />
      <Path
        d="M12.5 23.9H19.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
});

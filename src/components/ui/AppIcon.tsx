import React from 'react';
import { StyleProp, TextStyle } from 'react-native';
import * as PhosphorIcons from 'phosphor-react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useColors } from '@/hooks/useColors';
import { phosphorIconMap } from '@/constants/iconMap';

export type IconWeight = 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone';

export interface AppIconProps {
  name: string;
  size?: number;
  color?: string;
  weight?: IconWeight;
  style?: StyleProp<TextStyle>;
}

const phosphorRegistry = PhosphorIcons as unknown as Record<
  string,
  React.ComponentType<{ size?: number; color?: string; weight?: IconWeight; style?: StyleProp<TextStyle> }> | undefined
>;

function kebabToPascal(str: string): string {
  return str
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

/**
 * MADAR SIGNATURE Unified Icon Primitive
 * Resolves all semantic, Phosphor, and legacy Material icon names through Phosphor React Native
 * so stroke weight, optical balance, and regular/duotone/fill states remain 100% consistent.
 */
export function AppIcon({ name, size = 20, color, weight = 'regular', style }: AppIconProps) {
  const c = useColors();
  const iconColor = color ?? c.icon;

  const pascalName = phosphorIconMap[name] ?? (phosphorRegistry[name] ? name : kebabToPascal(name));
  const IconComp = phosphorRegistry[pascalName];
  if (IconComp) {
    return <IconComp size={size} color={iconColor} weight={weight} style={style} />;
  }

  const glyphMap = MaterialIcons.glyphMap as Record<string, number>;
  const miName = (name in glyphMap ? name : 'circle') as keyof typeof MaterialIcons.glyphMap;
  return <MaterialIcons name={miName} size={size} color={iconColor} style={style} />;
}

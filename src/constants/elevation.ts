import { Platform, ViewStyle } from 'react-native';
import type { AppColors } from '@/constants/colors';

export type ElevationTier = 'none' | 'sm' | 'md' | 'lg' | 'xl';

export function elevation(c: AppColors, tier: ElevationTier): ViewStyle {
  if (tier === 'none') return {};

  if (Platform.OS === 'web') {
    const webShadows: Record<Exclude<ElevationTier, 'none'>, ViewStyle> = {
      sm: { boxShadow: `0 1px 2px ${c.shadow}` } as unknown as ViewStyle,
      md: { boxShadow: `0 2px 8px -2px ${c.shadow}, 0 6px 16px -8px ${c.shadowMd}` } as unknown as ViewStyle,
      lg: { boxShadow: `0 8px 24px -8px ${c.shadowMd}` } as unknown as ViewStyle,
      xl: { boxShadow: `0 20px 48px -12px ${c.shadowMd}` } as unknown as ViewStyle,
    };
    return webShadows[tier];
  }

  const ios = {
    sm: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 1, shadowRadius: 2 },
    md: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 8 },
    lg: { shadowColor: c.shadowMd, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.12, shadowRadius: 16 },
    xl: { shadowColor: c.shadowMd, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.16, shadowRadius: 24 },
  } as const;

  const android = {
    sm: { elevation: 1 },
    md: { elevation: 2 },
    lg: { elevation: 4 },
    xl: { elevation: 8 },
  } as const;

  return Platform.OS === 'ios' ? ios[tier] : android[tier];
}

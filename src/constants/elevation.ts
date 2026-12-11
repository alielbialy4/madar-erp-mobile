import { Platform, ViewStyle } from 'react-native';
import type { AppColors } from '@/constants/colors';

export type ElevationTier = 'none' | 'sm' | 'md' | 'lg' | 'xl';

/**
 * Disciplined MADAR SIGNATURE Surface Elevation:
 * - Cards rely primarily on tonal contrast + 1px hairline border (`none` or `sm`).
 * - Stronger shadows (`lg`, `xl`) are reserved for floating docks, FABs, bottom sheets, and modals.
 */
export function elevation(c: AppColors, tier: ElevationTier): ViewStyle {
  if (tier === 'none') return {};

  if (Platform.OS === 'web') {
    const webShadows: Record<Exclude<ElevationTier, 'none'>, ViewStyle> = {
      sm: { boxShadow: `0 1px 2px 0 ${c.shadow}` } as unknown as ViewStyle,
      md: { boxShadow: `0 3px 10px -2px ${c.shadow}, 0 6px 16px -8px ${c.shadowMd}` } as unknown as ViewStyle,
      lg: { boxShadow: `0 12px 28px -8px ${c.shadowMd}, 0 4px 10px -3px ${c.shadow}` } as unknown as ViewStyle,
      xl: { boxShadow: `0 22px 48px -12px ${c.shadowMd}, 0 8px 18px -6px ${c.shadow}` } as unknown as ViewStyle,
    };
    return webShadows[tier];
  }

  const ios = {
    sm: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 1, shadowRadius: 2 },
    md: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 1, shadowRadius: 8 },
    lg: { shadowColor: c.shadowMd, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.16, shadowRadius: 18 },
    xl: { shadowColor: c.shadowMd, shadowOffset: { width: 0, height: 14 }, shadowOpacity: 0.22, shadowRadius: 28 },
  } as const;

  const android = {
    sm: { elevation: 1 },
    md: { elevation: 2 },
    lg: { elevation: 6 },
    xl: { elevation: 10 },
  } as const;

  return Platform.OS === 'ios' ? ios[tier] : android[tier];
}

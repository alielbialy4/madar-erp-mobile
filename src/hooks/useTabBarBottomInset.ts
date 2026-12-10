import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '@/constants/spacing';

/**
 * Bottom padding inside MainTabs scenes.
 * Since PremiumBottomNav is docked in flex flow below the navigator on phones,
 * scenes only need `extra` spacing on phones and safe-area padding on tablets.
 */
export function useTabBarBottomInset(extra = 0): number {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTablet = width >= 900;
  return isTablet ? Math.max(insets.bottom, spacing.xs) + extra : extra;
}

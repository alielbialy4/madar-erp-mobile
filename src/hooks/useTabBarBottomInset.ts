import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '@/constants/spacing';

/**
 * Bottom padding inside MainTabs scenes.
 * Since PremiumBottomNav is framed in flex flow below the navigator on phones (< 768),
 * scenes only need `extra` spacing on phones and safe-area padding on tablet rail/sidebar layouts.
 */
export function useTabBarBottomInset(extra = 0): number {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const usesSideNav = width >= 768;
  return usesSideNav ? Math.max(insets.bottom, spacing.xs) + extra : extra;
}

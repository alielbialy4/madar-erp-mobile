import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '@/constants/spacing';
import { TAB_BAR_POS_LIFT } from '@/constants/tabBar';

/**
 * Bottom padding inside MainTabs scenes.
 * Eclipse Halo X overlaps the viewport's bottom strip solely by its central POS orb
 * elevation (`TAB_BAR_POS_LIFT`), so phone scenes reserve that clearance cleanly while
 * tablet rail/sidebar layouts only reserve safe-area bottom + extra.
 */
export function useTabBarBottomInset(extra = 0): number {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const usesSideNav = width >= 768;
  return usesSideNav
    ? Math.max(insets.bottom, spacing.xs) + extra
    : TAB_BAR_POS_LIFT + spacing.md + extra;
}

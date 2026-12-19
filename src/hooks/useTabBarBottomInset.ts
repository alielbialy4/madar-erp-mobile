import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TAB_BAR_MIN_BOTTOM_INSET } from '@/constants/tabBar';

/**
 * Safe bottom padding inside screens.
 * MainTabs already reserves sceneBottomPad on phones and hides the dock on tablets (width >= 900),
 * so inner screens only need system bottom-inset clearance without double-counting the tab dock.
 */
export function useTabBarBottomInset(extra = 0): number {
  const insets = useSafeAreaInsets();
  const safeBottom = Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM_INSET);
  return safeBottom + extra;
}

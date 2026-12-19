import { spacing } from './spacing';

/** Static phone floating dock dimensions; tablet visibility is computed reactively via useWindowDimensions(). */
export const TAB_BAR_TABLET_BREAKPOINT = 900;
export const TAB_BAR_DOCK_HEIGHT = 64;
export const TAB_BAR_HORIZONTAL_MARGIN = 14;
export const TAB_BAR_FLOAT_GAP = 10;
export const TAB_BAR_POS_LIFT = 6;
export const TAB_BAR_MIN_BOTTOM_INSET = spacing.sm;
export const BOTTOM_NAV_HEIGHT = TAB_BAR_DOCK_HEIGHT + TAB_BAR_FLOAT_GAP + TAB_BAR_POS_LIFT;
export const TAB_BAR_BASE_INSET = BOTTOM_NAV_HEIGHT;

export function getTabBarBottomClearance(windowWidth: number, bottomSafeInset: number): number {
  const safeBottom = Math.max(bottomSafeInset, TAB_BAR_MIN_BOTTOM_INSET);
  if (windowWidth >= TAB_BAR_TABLET_BREAKPOINT) {
    return safeBottom;
  }
  return BOTTOM_NAV_HEIGHT + TAB_BAR_FLOAT_GAP + safeBottom;
}

export const SIDEBAR_WIDTH = 256;
export const NAVIGATION_RAIL_WIDTH = 76;

/** Keep a peek of the app behind the mobile drawer. */
export const SIDEBAR_DRAWER_PEEK = 56;

export function drawerWidthForScreen(screenWidth: number): number {
  return Math.min(288, Math.max(252, screenWidth - SIDEBAR_DRAWER_PEEK));
}

import { designColors } from '@/constants/colors';

export const SIDEBAR_MUTED = designColors.mutedLight;

export const SIDEBAR_BORDER = designColors.darkSurfaceDivider;

export const SIDEBAR_FOOTER_BTN_BG = designColors.deepRoyalNavy;

export const SIDEBAR_ICON_ACTIVE_BG = designColors.cobalt;

export const SIDEBAR_ICON_IDLE_BG = designColors.elevated;

export const SIDEBAR_ITEM_ACTIVE_BG = designColors.elevated;

export const SIDEBAR_ITEM_PRESSED_BG = designColors.interactive;

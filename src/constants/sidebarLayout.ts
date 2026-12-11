export const SIDEBAR_WIDTH = 256;
export const NAVIGATION_RAIL_WIDTH = 76;

/** Keep a peek of the app behind the mobile drawer. */
export const SIDEBAR_DRAWER_PEEK = 56;

export function drawerWidthForScreen(screenWidth: number): number {
  return Math.min(288, Math.max(252, screenWidth - SIDEBAR_DRAWER_PEEK));
}

export const SIDEBAR_MUTED = 'rgba(248, 250, 252, 0.66)';

export const SIDEBAR_BORDER = 'rgba(255, 255, 255, 0.09)';

export const SIDEBAR_FOOTER_BTN_BG = 'rgba(255, 255, 255, 0.06)';

export const SIDEBAR_ICON_ACTIVE_BG = 'rgba(22, 119, 237, 0.24)';

export const SIDEBAR_ICON_IDLE_BG = 'rgba(255, 255, 255, 0.04)';

export const SIDEBAR_ITEM_ACTIVE_BG = 'rgba(22, 119, 237, 0.16)';

export const SIDEBAR_ITEM_PRESSED_BG = 'rgba(255, 255, 255, 0.07)';

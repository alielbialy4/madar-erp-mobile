export const SIDEBAR_WIDTH = 264;

/** Keep a peek of the app behind the mobile drawer. */
export const SIDEBAR_DRAWER_PEEK = 64;

export function drawerWidthForScreen(screenWidth: number): number {
  return Math.min(284, Math.max(252, screenWidth - SIDEBAR_DRAWER_PEEK));
}

export const SIDEBAR_MUTED = 'rgba(248, 250, 252, 0.62)';

export const SIDEBAR_BORDER = 'rgba(255, 255, 255, 0.08)';

export const SIDEBAR_FOOTER_BTN_BG = 'rgba(255, 255, 255, 0.06)';

export const SIDEBAR_ICON_ACTIVE_BG = 'rgba(59, 130, 246, 0.24)';

export const SIDEBAR_ICON_IDLE_BG = 'rgba(255, 255, 255, 0.04)';

export const SIDEBAR_ITEM_ACTIVE_BG = 'rgba(255, 255, 255, 0.10)';

export const SIDEBAR_ITEM_PRESSED_BG = 'rgba(255, 255, 255, 0.06)';

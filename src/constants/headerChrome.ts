import { radius, spacing } from '@/constants/spacing';

/** Shared chrome for web-like app header (Navbar + BranchSwitcher + POS bars). */
export const HEADER_CHROME = {
  /** Content row height (web h-14). */
  rowHeight: 56,
  horizontalPaddingPhone: spacing.md,
  horizontalPaddingTablet: spacing.lg,
  gapPhone: spacing.xs,
  gapTablet: spacing.sm,

  actionSize: 36,
  actionIconSize: 20,
  actionRadius: radius.button,

  pillMaxWidth: 232,
  /** Comfortable default width so text doesn't clip end tools at 1024-1280px. */
  pillPreferWidth: 172,
  pillMinHeight: 36,
  pillHeight: 36,
  pillRadius: radius.button,
  pillPaddingX: 10,
  pillPaddingY: 4,
  pillIconWell: 26,
  pillIconSize: 14,
  pillCodeFontSize: 10,
  iconOnlySize: 36,

  syncCardRadius: radius.button,
  syncCardMinHeight: 36,
  statusDot: 8,

  sheetIconWell: 32,
  sheetIconSize: 16,
  sheetRowRadius: radius.lg,

  separatorHeight: 20,
  avatarSize: 28,
  immersiveChipSize: 40,
} as const;

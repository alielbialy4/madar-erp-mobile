import { APP_IS_RTL } from '@/bootstrap/rtl';
import type MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { i18n } from '@/i18n';
import { isRtlLanguage, normalizeAppLanguage } from '@/i18n/locale';

/** App direction follows locale hydrate/reload — use APP_IS_RTL, not live I18nManager flips mid-session. */
export const isRtl = APP_IS_RTL;

function liveIsRtl(): boolean {
  const active = i18n.resolvedLanguage ?? i18n.language;
  return active ? isRtlLanguage(normalizeAppLanguage(active)) : APP_IS_RTL;
}

/** Off-screen X inside drawerShellLtr — positive slides panel past the right edge. */
export function drawerClosedTranslateX(width: number): number {
  return width;
}

export function drawerOpenTranslateX(): number {
  return 0;
}

export function chevronForwardIcon(): keyof typeof MaterialIcons.glyphMap {
  return liveIsRtl() ? 'chevron-left' : 'chevron-right';
}

export function chevronBackwardIcon(): keyof typeof MaterialIcons.glyphMap {
  return liveIsRtl() ? 'chevron-right' : 'chevron-left';
}

export function backArrowIcon(): keyof typeof MaterialIcons.glyphMap {
  return liveIsRtl() ? 'arrow-forward' : 'arrow-back';
}

export {
  flexRow,
  flexRowReverse,
  flexCol,
  rootRtl,
  screenRtl,
  rtlDirection,
  appWritingDirection,
  appContentDirection,
  appTextAlignStart,
  appTextAlignEnd,
  textRtlBase,
  textStart,
  textAlignStart,
  textCenter,
  textEnd,
  textAlignEnd,
  textLtr,
  inputTextAlign,
  alignStart,
  alignEnd,
  edgeHorizontal,
  insetHorizontal,
  rtlMargin,
  rtlPadding,
  modalRtl,
  drawerShellLtr,
  contentAreaRtl,
  sidebarAreaRtl,
  tabletShellRow,
} from '@/constants/layout';

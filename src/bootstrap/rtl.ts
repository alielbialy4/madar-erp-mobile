/**
 * RTL bootstrap — must load before any UI (imported first from App.tsx).
 * Direction follows the persisted app language (ar → RTL, en/fr → LTR).
 * Locale hydration may call forceRTL + reload when direction must change.
 */
import { I18nManager, Platform } from 'react-native';

function readInitialWebLanguage(): string {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'ar';
  try {
    const raw = String(window.localStorage?.getItem('i18nextLng') ?? 'ar').trim().toLowerCase();
    return raw || 'ar';
  } catch {
    return 'ar';
  }
}

const initialWebLanguage = readInitialWebLanguage();
const initialWebRtl = !(initialWebLanguage.startsWith('en') || initialWebLanguage.startsWith('fr'));

I18nManager?.allowRTL?.(true);
if (Platform?.OS === 'web') {
  I18nManager?.forceRTL?.(initialWebRtl);
  applyWebDocumentDirection(initialWebLanguage, initialWebRtl);
}

/** After reload, mirrors stored locale on web and I18nManager on native. */
export const APP_IS_RTL = Platform?.OS === 'web' ? initialWebRtl : Boolean(I18nManager?.isRTL ?? true);

export function getAppIsRtl(): boolean {
  if (Platform?.OS === 'web' && typeof document !== 'undefined') {
    const dir = document.documentElement?.getAttribute('dir');
    if (dir === 'ltr') return false;
    return true;
  }
  return Boolean(I18nManager?.isRTL ?? true);
}

export function applyWebDocumentDirection(language: string, rtl: boolean) {
  if (Platform?.OS !== 'web' || typeof document === 'undefined') return;
  const html = document.documentElement;
  const body = document.body;
  const dir = rtl ? 'rtl' : 'ltr';
  html.setAttribute('dir', dir);
  html.setAttribute('lang', language);
  body?.setAttribute('dir', dir);
  const root = document.getElementById('root');
  root?.setAttribute('dir', dir);
}

/** Ensure native/web RTL flag matches language; returns true if a reload is required. */
export function ensureNativeRtl(rtl: boolean): boolean {
  I18nManager?.allowRTL?.(true);
  if (Platform?.OS === 'web') {
    I18nManager?.forceRTL?.(rtl);
    return APP_IS_RTL !== rtl;
  }
  if (I18nManager?.isRTL === rtl) return false;
  I18nManager?.forceRTL?.(rtl);
  return true;
}

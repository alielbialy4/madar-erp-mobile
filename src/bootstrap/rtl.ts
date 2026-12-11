/**
 * RTL bootstrap — must load before any UI (imported first from App.tsx).
 * Direction follows the persisted app language (ar → RTL, en/fr → LTR).
 * Locale hydration may call forceRTL + reload when direction must change.
 */
import { I18nManager, Platform } from 'react-native';
import { I18N_LANGUAGE_STORAGE_KEY, isRtlLanguage, normalizeAppLanguage, type AppLanguage } from '@/i18n/locale';

I18nManager.allowRTL(true);

function readInitialWebLanguage(): AppLanguage {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'ar';
  try {
    const raw = window.localStorage?.getItem(I18N_LANGUAGE_STORAGE_KEY);
    return normalizeAppLanguage(raw);
  } catch {
    return 'ar';
  }
}

export function applyWebDocumentDirection(language: string, rtl: boolean) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const html = document.documentElement;
  const body = document.body;
  const dir = rtl ? 'rtl' : 'ltr';
  html.setAttribute('dir', dir);
  html.setAttribute('lang', language);
  html.style.direction = dir;
  if (body) {
    body.setAttribute('dir', dir);
    body.style.direction = dir;
  }
  const root = document.getElementById('root');
  if (root) {
    root.setAttribute('dir', dir);
    root.style.direction = dir;
  }
}

const initialWebLanguage = readInitialWebLanguage();
const initialWebRtl = isRtlLanguage(initialWebLanguage);

if (Platform.OS === 'web') {
  applyWebDocumentDirection(initialWebLanguage, initialWebRtl);
  if (typeof window !== 'undefined' && window.visualViewport) {
    window.addEventListener('resize', () => {
      window.visualViewport?.dispatchEvent(new Event('resize'));
    });
  }
}

/**
 * On native, mirrors I18nManager after reload; on Web, react-native-web stubs
 * I18nManager.isRTL = false, so resolve synchronously from persisted web language.
 */
export const APP_IS_RTL = Platform.OS === 'web' ? initialWebRtl : I18nManager.isRTL;

export function getAppIsRtl(): boolean {
  return APP_IS_RTL;
}

/** Ensure direction matches language; returns true when a reload is required to re-apply APP_IS_RTL. */
export function ensureNativeRtl(rtl: boolean): boolean {
  I18nManager.allowRTL(true);
  if (Platform.OS === 'web') {
    return APP_IS_RTL !== rtl;
  }
  if (I18nManager.isRTL === rtl) return false;
  I18nManager.forceRTL(rtl);
  return true;
}

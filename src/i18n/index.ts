import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { normalizeAppLanguage, type AppLanguage } from '@/i18n/locale';

type LocaleDict = Record<string, string>;

const loadedLocales = new Set<AppLanguage>();

/**
 * PERF-005: Load only the active locale JSON synchronously on cold boot instead of
 * eagerly parsing all 2.22 MB (ar + en + fr) into Hermes heap.
 */
function requireLocaleDict(lng: AppLanguage): LocaleDict {
  if (lng === 'en') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('./locales/en.json') as LocaleDict;
  }
  if (lng === 'fr') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('./locales/fr.json') as LocaleDict;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('./locales/ar.json') as LocaleDict;
}

export function ensureLocaleLoaded(lng: AppLanguage): void {
  if (loadedLocales.has(lng)) return;
  loadedLocales.add(lng);
  const dict = requireLocaleDict(lng);
  if (initialized) {
    i18n.addResourceBundle(lng, 'translation', dict, true, true);
  }
}

let initialized = false;

export async function initI18n(language: AppLanguage = 'ar'): Promise<typeof i18n> {
  const lng = normalizeAppLanguage(language);
  if (initialized) {
    ensureLocaleLoaded(lng);
    if (lng === 'fr') ensureLocaleLoaded('en');
    if (lng !== 'ar') ensureLocaleLoaded('ar');
    if (i18n.language !== lng) {
      await i18n.changeLanguage(lng);
    }
    return i18n;
  }

  const initialResources: Record<string, { translation: LocaleDict }> = {
    [lng]: { translation: requireLocaleDict(lng) },
  };
  loadedLocales.add(lng);
  if (lng === 'fr') {
    initialResources.en = { translation: requireLocaleDict('en') };
    loadedLocales.add('en');
  }
  if (lng !== 'ar') {
    initialResources.ar = { translation: requireLocaleDict('ar') };
    loadedLocales.add('ar');
  }

  await i18n.use(initReactI18next).init({
    resources: initialResources,
    lng,
    fallbackLng: {
      fr: ['en', 'ar'],
      en: ['ar'],
      default: ['ar'],
    },
    supportedLngs: ['ar', 'en', 'fr'],
    /** Match web — keys are flat strings, including dotted names like `header.syncNow`. */
    keySeparator: false,
    interpolation: { escapeValue: false },
    compatibilityJSON: 'v4',
    returnNull: false,
  });

  initialized = true;
  return i18n;
}

export { i18n };
export default i18n;

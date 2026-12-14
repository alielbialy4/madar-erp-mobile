import i18nextInstance from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from './locales/ar.json';
import en from './locales/en.json';
import fr from './locales/fr.json';
import { normalizeAppLanguage, type AppLanguage } from '@/i18n/locale';

const i18n = i18nextInstance;

export const i18nResources = {
  ar: { translation: ar },
  en: { translation: en },
  fr: { translation: fr },
} as const;

let initialized = false;
let initialization: Promise<void> | null = null;

export async function initI18n(language: AppLanguage = 'ar'): Promise<typeof i18n> {
  const lng = normalizeAppLanguage(language);
  if (initialized || i18n.isInitialized) {
    initialized = true;
    if (i18n.language !== lng) {
      await i18n.changeLanguage(lng);
    }
    return i18n;
  }

  if (!initialization) {
    initialization = i18n.use(initReactI18next).init({
      resources: i18nResources,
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
      react: { useSuspense: false },
    }).then(() => {
      initialized = true;
    }).catch((error: unknown) => {
      initialization = null;
      throw error;
    });
  }
  await initialization;
  if (i18n.language !== lng) await i18n.changeLanguage(lng);
  return i18n;
}

export { i18n };
export default i18n;

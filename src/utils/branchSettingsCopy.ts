import { useLocaleStore } from '@/store/localeStore';

export function useBranchSettingsLocale() {
  const locale = useLocaleStore((s) => s.language);
  const isEn = locale === 'en';
  return {
    locale,
    isEn,
    t: (ar: string, en: string) => (isEn ? en : ar),
  };
}

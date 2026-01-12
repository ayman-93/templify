import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enTranslation from './locales/en/translation.json';
import arTranslation from './locales/ar/translation.json';

// Supported languages
export const languages = {
  en: { name: 'English', nativeName: 'English', dir: 'ltr' },
  ar: { name: 'Arabic', nativeName: 'العربية', dir: 'rtl' },
} as const;

export type LanguageCode = keyof typeof languages;

// Read persisted language from Zustand store (which uses JSON format)
const getPersistedLanguage = (): LanguageCode => {
  try {
    const stored = localStorage.getItem('templify-language');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed?.state?.language && parsed.state.language in languages) {
        return parsed.state.language as LanguageCode;
      }
    }
  } catch {
    // Invalid JSON or missing - use default
  }
  return 'en';
};

// Initialize i18next (Zustand handles persistence, not i18next)
i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: enTranslation },
      ar: { translation: arTranslation },
    },
    lng: getPersistedLanguage(),
    fallbackLng: 'en',
    supportedLngs: Object.keys(languages),
    interpolation: {
      escapeValue: false, // React already handles escaping
    },
  });

// Update document direction when language changes
i18n.on('languageChanged', (lng) => {
  const lang = lng as LanguageCode;
  const dir = languages[lang]?.dir || 'ltr';
  document.documentElement.setAttribute('dir', dir);
  document.documentElement.setAttribute('lang', lng);
});

// Set initial direction
const initialLang = (i18n.language || 'en') as LanguageCode;
const initialDir = languages[initialLang]?.dir || 'ltr';
document.documentElement.setAttribute('dir', initialDir);
document.documentElement.setAttribute('lang', initialLang);

export default i18n;

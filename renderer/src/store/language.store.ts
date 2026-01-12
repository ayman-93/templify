import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import i18n, { type LanguageCode, languages } from '@/i18n';

interface LanguageState {
  language: LanguageCode;
  direction: 'ltr' | 'rtl';
  setLanguage: (lang: LanguageCode) => void;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      language: (i18n.language as LanguageCode) || 'en',
      direction: languages[(i18n.language as LanguageCode) || 'en']?.dir || 'ltr',
      setLanguage: (lang: LanguageCode) => {
        i18n.changeLanguage(lang);
        set({
          language: lang,
          direction: languages[lang]?.dir || 'ltr',
        });
      },
    }),
    {
      name: 'templify-language',
      partialize: (state) => ({ language: state.language }),
    }
  )
);

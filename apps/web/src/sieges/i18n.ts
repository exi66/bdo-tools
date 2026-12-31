// The map has its own strings, many of them: they are loaded with its page only, into i18next's default instance,
// which the site leaves alone.
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_LANGUAGE, type Language } from '@/lib/i18n';
import en from './messages/en.json';
import ru from './messages/ru.json';

export function siegesI18n(lng: Language) {
  if (!i18next.isInitialized) {
    void i18next.use(initReactI18next).init({
      lng,
      fallbackLng: DEFAULT_LANGUAGE,
      resources: { ru: { translation: ru }, en: { translation: en } },
      initAsync: false,
      interpolation: { escapeValue: false },
    });
  } else if (i18next.language !== lng) {
    void i18next.changeLanguage(lng);
  }
  return i18next;
}

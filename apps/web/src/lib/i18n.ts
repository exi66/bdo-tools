// Unlike the starter, the language is picked on the server (pages are rendered there), so it lives in a cookie.
import i18next, { type i18n } from 'i18next';
import en from '@/messages/en.json';
import ru from '@/messages/ru.json';

export const MESSAGES = { ru, en };
export type Language = keyof typeof MESSAGES;
export const LANGUAGES = Object.keys(MESSAGES) as Language[];
export const DEFAULT_LANGUAGE: Language = 'ru';
/** The same name as the key the other exi.moe projects keep in localStorage. */
export const LANGUAGE_KEY = 'i18nextLng';

export const isLanguage = (value: unknown): value is Language => LANGUAGES.includes(value as Language);

export function initOptions(lng: Language) {
  return {
    lng,
    fallbackLng: DEFAULT_LANGUAGE,
    resources: { ru: { translation: ru }, en: { translation: en } },
    initAsync: false,
    interpolation: { escapeValue: false },
  };
}

export function createI18n(lng: Language): i18n {
  const instance = i18next.createInstance();
  void instance.init(initOptions(lng));
  return instance;
}

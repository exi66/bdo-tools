// The language is the first segment of the address (/ru/classes). The cookie only picks it for an address without one.
import i18next, { type i18n } from 'i18next';
import en from '@/messages/en.json';
import ru from '@/messages/ru.json';

export const MESSAGES = { ru, en };
export type Language = keyof typeof MESSAGES;
export const LANGUAGES = Object.keys(MESSAGES) as Language[];
export const DEFAULT_LANGUAGE: Language = 'ru';
/** The same name as the key the other exi.moe projects keep in localStorage. */
export const LANGUAGE_KEY = 'i18nextLng';

/** The request header in which the proxy hands the language of the address to server components. */
export const LANGUAGE_HEADER = 'x-language';

export const isLanguage = (value: unknown): value is Language => LANGUAGES.includes(value as Language);

/** The address without its language segment. */
export function stripLanguage(pathname: string): string {
  const first = pathname.split('/')[1];
  return isLanguage(first) ? pathname.slice(first.length + 1) || '/' : pathname;
}

/** An address of the site (`/classes?x=1`) in the given language. */
export function languagePath(lng: string, href: string): string {
  return `/${lng}${href === '/' ? '' : href.replace(/^\/(?=\?)/, '')}`;
}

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

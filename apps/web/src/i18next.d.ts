import 'i18next';
import type ru from '@/messages/ru.json';
import type sieges from '@/sieges/messages/ru.json';

// Typed keys: t('...') is checked against ru.json (the source language).
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    // The map's strings are loaded on its page only, but typed everywhere.
    resources: { translation: typeof ru & typeof sieges };
  }
}

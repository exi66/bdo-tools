// Read on every request, so one built image works with any addresses.
import { cookies, headers } from 'next/headers';
import { REGION_KEY } from './region';
import { createI18n, DEFAULT_LANGUAGE, isLanguage, LANGUAGE_KEY, type Language } from './i18n';

export function env() {
  const apiUrl = process.env.API_URL || 'http://localhost:3000';
  return {
    /** PostgREST as browsers reach it, and as this server does. */
    apiUrl,
    apiInternalUrl: process.env.API_INTERNAL_URL || apiUrl,
    authUrl: process.env.AUTH_URL || 'http://localhost:3001',
    authInternalUrl: process.env.AUTH_INTERNAL_URL || process.env.AUTH_URL || 'http://localhost:3001',
    siteUrl: process.env.SITE_URL || 'http://localhost:5173',
    regions: (process.env.REGIONS || 'RU,EU')
      .split(',')
      .map((r) => r.trim().toUpperCase())
      .filter(Boolean),
  };
}

export async function getLanguage(): Promise<Language> {
  const saved = (await cookies()).get(LANGUAGE_KEY)?.value;
  if (isLanguage(saved)) return saved;
  const preferred = (await headers()).get('accept-language')?.slice(0, 2);
  return isLanguage(preferred) ? preferred : DEFAULT_LANGUAGE;
}

/** The region of a page: the one in its address, else the one chosen last, else the first. */
export async function getRegion(asked: string | string[] | undefined): Promise<string> {
  const { regions } = env();
  const saved = (await cookies()).get(REGION_KEY)?.value;
  return regions.find((r) => r === asked) ?? regions.find((r) => r === saved) ?? regions[0]!;
}

export async function getTranslation() {
  const lng = await getLanguage();
  return { lng, t: createI18n(lng).t };
}

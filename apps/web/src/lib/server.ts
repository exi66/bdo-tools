// Read on every request, so one built image works with any addresses.
import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { configuredRegions, REGION_KEY } from './region';
import { createI18n, DEFAULT_LANGUAGE, isLanguage, LANGUAGE_HEADER, type Language } from './i18n';

export function env() {
  const apiUrl = process.env.API_URL || 'http://localhost:3000';
  return {
    /** PostgREST as browsers reach it, and as this server does. */
    apiUrl,
    apiInternalUrl: process.env.API_INTERNAL_URL || apiUrl,
    authUrl: process.env.AUTH_URL || 'http://localhost:3001',
    authInternalUrl: process.env.AUTH_INTERNAL_URL || process.env.AUTH_URL || 'http://localhost:3001',
    siteUrl: process.env.SITE_URL || 'http://localhost:5173',
    /** For the link that adds the bot to a server. */
    discordClientId: process.env.DISCORD_CLIENT_ID || '',
    regions: configuredRegions(),
  };
}

export async function getLanguage(): Promise<Language> {
  const lng = (await headers()).get(LANGUAGE_HEADER);
  return isLanguage(lng) ? lng : DEFAULT_LANGUAGE;
}

/** The region chosen last, else the first: for pages whose address names none. */
export async function getRegion(): Promise<string> {
  const { regions } = env();
  const saved = (await cookies()).get(REGION_KEY)?.value;
  return regions.find((r) => r === saved) ?? regions[0]!;
}

/** The region named by the address of a page; there is no such page for one the site does not collect. */
export function regionOf(slug: string): string {
  return env().regions.find((r) => r === slug.toUpperCase()) ?? notFound();
}

export async function getTranslation() {
  const lng = await getLanguage();
  return { lng, t: createI18n(lng).t };
}

import type { Metadata } from 'next';
import { ShielHome } from '@/components/shiel/home';
import { env, getTranslation } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return { title: `${t('nav.home')} | ${t('nav.shiel')}`, description: t('shiel.description') };
}

export default function ShielPage() {
  return <ShielHome clientId={env().discordClientId} />;
}

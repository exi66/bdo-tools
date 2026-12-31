import type { Metadata } from 'next';
import { UmaruHome } from '@/components/umaru/home';
import { env, getTranslation } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return { title: `${t('nav.home')} | ${t('nav.umaru')}`, description: t('umaru.description') };
}

export default function UmaruPage() {
  return <UmaruHome clientId={env().discordClientId} />;
}

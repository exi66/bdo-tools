import type { Metadata } from 'next';
import { SiegesPage } from '@/components/sieges-page';
import { env, getTranslation } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return { title: `${t('nav.map')} | ${t('nav.sieges')}`, description: t('sieges.map') };
}

export default async function Page() {
  const { lng } = await getTranslation();
  return <SiegesPage lng={lng} authUrl={env().authUrl} />;
}

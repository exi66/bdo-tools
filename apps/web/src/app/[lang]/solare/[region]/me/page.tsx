import type { Metadata } from 'next';
import { AccountPanel } from '@/components/account-panel';
import { PageHeader } from '@/components/page-header';
import { env, getTranslation, regionOf } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return { title: `${t('nav.myPlayer')} | ${t('nav.solare')}`, description: t('solare.me') };
}

/** Links the signed-in user to their player, one in every region. */
export default async function MyPlayerPage({ params }: { params: Promise<{ region: string }> }) {
  const { t } = await getTranslation();
  const { apiUrl } = env();
  const region = regionOf((await params).region);
  return (
    <>
      <PageHeader title={t('nav.myPlayer')} description={t('solare.me')} />
      <AccountPanel apiUrl={apiUrl} region={region} />
    </>
  );
}

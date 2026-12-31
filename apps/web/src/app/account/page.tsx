import type { Metadata } from 'next';
import { AccountPanel } from '@/components/account-panel';
import { env, getTranslation } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslation()).t('account.profile') };
}

export default async function AccountPage() {
  const { lng } = await getTranslation();
  const { authUrl, apiUrl, regions } = env();
  return <AccountPanel authUrl={authUrl} apiUrl={apiUrl} regions={regions} lng={lng} />;
}

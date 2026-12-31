import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { AdminPanel } from '@/components/admin/panel';
import { Me } from '@/lib/api/schemas';
import { hasAdminPage } from '@/lib/permissions';
import { env, getRegion, getTranslation } from '@/lib/server';

/** To everybody with nothing to manage there is no such page. The sign-in service says who is asking. */
const requireAdmin = cache(async () => {
  const response = await fetch(`${env().authInternalUrl}/api/me`, {
    headers: { cookie: (await cookies()).toString() },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 401) notFound();
  if (!response.ok) throw new Error(`/api/me: HTTP ${response.status}`);
  const { permissions } = Me.pick({ permissions: true }).parse(await response.json());
  if (!hasAdminPage(permissions)) notFound();
  return permissions;
});

export async function generateMetadata(): Promise<Metadata> {
  await requireAdmin();
  return { title: (await getTranslation()).t('nav.admin'), robots: { index: false } };
}

export default async function AdminPage() {
  const permissions = await requireAdmin();
  const { t } = await getTranslation();
  return (
    <>
      <PageHeader title={t('nav.admin')} description={t('admin.description')} />
      <AdminPanel permissions={permissions} region={await getRegion()} />
    </>
  );
}

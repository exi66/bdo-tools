import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';
import { AdminPanel } from '@/components/admin-panel';
import { env, getTranslation } from '@/lib/server';

/** To everybody but an admin there is no such page. The sign-in service says who is asking. */
const requireAdmin = cache(async () => {
  const response = await fetch(`${env().authInternalUrl}/api/me`, {
    headers: { cookie: (await cookies()).toString() },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 401) notFound();
  if (!response.ok) throw new Error(`/api/me: HTTP ${response.status}`);
  if (!z.object({ admin: z.boolean() }).parse(await response.json()).admin) notFound();
});

export async function generateMetadata(): Promise<Metadata> {
  await requireAdmin();
  return { title: (await getTranslation()).t('nav.admin'), robots: { index: false } };
}

export default async function AdminPage() {
  await requireAdmin();
  return <AdminPanel authUrl={env().authUrl} />;
}

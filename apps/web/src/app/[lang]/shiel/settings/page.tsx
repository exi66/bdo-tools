import type { Metadata } from 'next';
import { ShielSettingsPanel } from '@/components/shiel/settings';
import { getTranslation } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return { title: `${t('nav.settings')} | ${t('nav.shiel')}`, description: t('shiel.menuSettings') };
}

export default function ShielSettingsPage() {
  return <ShielSettingsPanel />;
}

import type { Metadata } from 'next';
import { UmaruSettingsPanel } from '@/components/umaru/settings';
import { getTranslation } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return { title: `${t('nav.settings')} | ${t('nav.umaru')}`, description: t('umaru.menuSettings') };
}

export default function UmaruSettingsPage() {
  return <UmaruSettingsPanel />;
}

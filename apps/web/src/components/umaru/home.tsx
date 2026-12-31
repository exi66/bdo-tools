'use client';

import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/page-header';
import { Market } from '@/components/umaru/market';
import { buttonVariants } from '@/components/ui/button';

/** What the bot sees now, open to everyone. */
export function UmaruHome({ clientId }: { clientId: string }) {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        title={t('umaru.title')}
        description={t('umaru.description')}
        action={
          clientId && (
            <a
              className={buttonVariants()}
              href={`https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(clientId)}&permissions=2147551232&integration_type=0&scope=bot`}
              target="_blank"
              rel="noreferrer"
            >
              {t('umaru.invite')}
            </a>
          )
        }
      />
      <Market />
    </>
  );
}

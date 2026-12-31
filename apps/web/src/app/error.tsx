'use client';

import { startTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  // The data is read on the server, so trying again has to ask it for the page anew.
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });
  return (
    // Looks like the 404 page.
    <div className="flex flex-1 flex-col items-center justify-center gap-4 pb-24">
      <p className="text-8xl font-bold text-foreground/15">500</p>
      <h1 className="font-medium">{t('common.error')}</h1>
      <Button variant="outline" size="sm" onClick={retry}>
        {t('common.retry')}
      </Button>
    </div>
  );
}

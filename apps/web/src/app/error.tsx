'use client';

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toastError } from '@/lib/toast';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = useTranslation();
  useEffect(() => void toastError(t('common.error')), [t]);
  return (
    <Button variant="outline" className="self-start" onClick={reset}>
      {t('common.retry')}
    </Button>
  );
}

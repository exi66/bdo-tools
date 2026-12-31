'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toastError } from '@/lib/toast';

/** What `load` answers, and a way to ask again. `load` must keep its identity between renders. */
export function useLoad<T>(load: () => Promise<T>): [T | undefined, () => Promise<void>] {
  const { t } = useTranslation();
  const [data, setData] = useState<T>();
  const reload = useCallback(async () => {
    try {
      setData(await load());
    } catch {
      toastError(t('common.error'));
    }
  }, [load, t]);
  useEffect(() => void reload(), [reload]);
  return [data, reload];
}

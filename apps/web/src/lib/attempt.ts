'use client';

import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { toastError } from './toast';

/** Runs a request and says why it failed, if it did. Null when it got no answer at all. */
export function useAttempt() {
  const { t } = useTranslation();
  return useCallback(
    async (run: () => Promise<Response>): Promise<Response | null> => {
      try {
        const response = await run();
        if (!response.ok) toastError(t(response.status === 409 ? 'account.taken' : 'account.failed'));
        return response;
      } catch {
        toastError(t('account.failed'));
        return null;
      }
    },
    [t],
  );
}

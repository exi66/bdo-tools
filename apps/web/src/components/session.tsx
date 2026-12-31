'use client';

// Who is signed in, asked once for the whole page and shared by everything that depends on it.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Me } from '@/lib/api/schemas';
import { call, signIn } from '@/lib/auth';
import { toastError } from '@/lib/toast';

export type Session =
  { state: 'loading' } | { state: 'guest' } | { state: 'unavailable' } | { state: 'user'; me: z.infer<typeof Me> };

type Value = {
  /** The address of the sign-in service. */
  authUrl: string;
  session: Session;
  reload: () => Promise<void>;
};

const Context = createContext<Value | null>(null);

export function SessionProvider({ authUrl, children }: { authUrl: string; children: ReactNode }) {
  const [session, setSession] = useState<Session>({ state: 'loading' });
  const running = useRef<Promise<void> | null>(null);
  // Those who ask while a request is on its way get its answer.
  const reload = useCallback(() => {
    running.current ??= (async () => {
      try {
        const response = await call(authUrl, '/api/me');
        if (response.status === 401) return setSession({ state: 'guest' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        setSession({ state: 'user', me: Me.parse(await response.json()) });
      } catch {
        setSession({ state: 'unavailable' });
      } finally {
        running.current = null;
      }
    })();
    return running.current;
  }, [authUrl]);
  useEffect(() => void reload(), [reload]);
  return <Context value={{ authUrl, session, reload }}>{children}</Context>;
}

export function useSession(): Value {
  const value = useContext(Context);
  if (!value) throw new Error('useSession outside SessionProvider');
  return value;
}

/** For pages that are nothing without the sign-in service: says that it cannot be reached. */
export function useReportUnavailable() {
  const { t } = useTranslation();
  const { state } = useSession().session;
  useEffect(() => {
    if (state === 'unavailable') toastError(t('account.unavailable'));
  }, [state, t]);
}

export function SignInButton({ label, ...props }: { label?: string } & React.ComponentProps<typeof Button>) {
  const { t } = useTranslation();
  const { authUrl } = useSession();
  const enter = async () => {
    if (!(await signIn(authUrl))) toastError(t('account.unavailable'));
  };
  return (
    <Button {...props} onClick={enter}>
      {label ?? t('account.signIn')}
    </Button>
  );
}

// The sign-in service of apps/api, called from the browser with the session cookie.
'use client';

import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Me } from './api/schemas';

export { Link } from './api/schemas';

export function call(authUrl: string, path: string, method = 'GET', body?: unknown): Promise<Response> {
  return fetch(`${authUrl}${path}`, {
    method,
    credentials: 'include',
    signal: AbortSignal.timeout(15_000),
    ...(body !== undefined && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
}

/** Leaves for Discord and comes back to the same page. False when that could not be started. */
export async function signIn(authUrl: string): Promise<boolean> {
  try {
    const response = await call(authUrl, '/api/auth/sign-in/social', 'POST', {
      provider: 'discord',
      callbackURL: window.location.href,
    });
    if (!response.ok) return false;
    window.location.assign(z.object({ url: z.url() }).parse(await response.json()).url);
    return true;
  } catch {
    return false;
  }
}

export type Session =
  { state: 'loading' } | { state: 'guest' } | { state: 'unavailable' } | { state: 'user'; me: z.infer<typeof Me> };

export function useSession(authUrl: string) {
  const [session, setSession] = useState<Session>({ state: 'loading' });
  const reload = useCallback(async () => {
    try {
      const response = await call(authUrl, '/api/me');
      if (response.status === 401) return setSession({ state: 'guest' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setSession({ state: 'user', me: Me.parse(await response.json()) });
    } catch {
      setSession({ state: 'unavailable' });
    }
  }, [authUrl]);
  useEffect(() => void reload(), [reload]);
  return { session, reload };
}

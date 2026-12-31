// The sign-in service of apps/api, called from the browser with the session cookie.
'use client';

import { z } from 'zod';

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

/** A GET of the sign-in service, checked against its schema. */
export async function getJson<T extends z.ZodType>(authUrl: string, path: string, schema: T): Promise<z.infer<T>> {
  const response = await call(authUrl, path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return schema.parse(await response.json());
}

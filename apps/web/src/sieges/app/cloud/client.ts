// The API as the map uses it, and who is signed in.
import { z } from 'zod';
import { Me } from '@/lib/api/schemas';
import { call, signIn as signInWithDiscord } from '@/lib/auth';

let api = '';

/** The address of the API comes from the server that renders the page: called before the map is mounted. */
export function configure(url: string) {
  api = url;
}

export const apiUrl = () => api;

export class RequestError extends Error {
  readonly status: number;
  /** The "error" the server gave. */
  readonly code: string;

  constructor(status: number, code: string) {
    super(`HTTP ${status} ${code}`);
    this.status = status;
    this.code = code;
  }
}

/** A request with the session cookie; throws `RequestError` for an answer that is not a success. */
export async function request(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`${api}${path}`, {
    credentials: 'include',
    signal: AbortSignal.timeout(30_000),
    ...init,
  });
  if (!response.ok) {
    const body = z.object({ error: z.string() }).safeParse(await response.json().catch(() => null));
    throw new RequestError(response.status, body.data?.error ?? '');
  }
  return response.status === 204 ? null : response.json();
}

export const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export interface User {
  id: string;
  name: string;
  /** The right to create maps, given by an admin. */
  canCreate: boolean;
  image: string | null;
}

let user: User | null = null;
let asked: Promise<void> | null = null;
const listeners = new Set<() => void>();

export const currentUser = () => user;

export function onUserChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function setUser(next: User | null) {
  user = next;
  for (const listener of listeners) listener();
}

/** Asks who is signed in and whether they may still create maps. */
export async function refreshAuth() {
  asked = call(api, '/api/me').then(
    async (response) => {
      if (response.status === 401) return setUser(null);
      if (!response.ok) return;
      const { user, permissions } = Me.parse(await response.json());
      setUser({ ...user, canCreate: permissions.includes('maps.create') });
    },
    // Unreachable: what is known stays.
    () => {},
  );
  await asked;
}

/** Settles once it is known who is signed in: whose map is being opened depends on it. */
export const authReady = () => asked ?? refreshAuth();

/** Leaves for Discord and comes back to this page. */
export async function signIn() {
  if (!(await signInWithDiscord(api))) throw new Error('sign-in did not start');
}

export async function signOut() {
  await request('/api/auth/sign-out', json('POST', {}));
  setUser(null);
}

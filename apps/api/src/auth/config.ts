function url(name: string, fallback: string): string {
  return new URL(process.env[name] || fallback).origin;
}

export function loadAuthConfig() {
  const secret = process.env.BETTER_AUTH_SECRET || '';
  if (secret.length < 32) throw new Error('BETTER_AUTH_SECRET must be at least 32 characters');
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  return {
    secret,
    /** Where this service is reached by browsers. */
    url: url('AUTH_URL', 'http://localhost:3001'),
    /** The only site allowed to call it from a browser. */
    frontUrl: url('FRONT_URL', 'http://localhost:5173'),
    discord: clientId && clientSecret ? { clientId, clientSecret } : null,
    /** Set when the site is on another subdomain and its server has to see the session cookie. */
    cookieDomain: process.env.COOKIE_DOMAIN || null,
    /** Discord user ids of those who confirm player links. */
    admins: new Set(
      (process.env.ADMIN_DISCORD_IDS || '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
    ),
    /** How long the collector keeps replay files, to tell until when one can be had. */
    replayKeepMs: Number(process.env.REPLAY_KEEP_DAYS || 1) * 86_400_000,
    port: Number(process.env.AUTH_PORT || 3001),
  };
}

export type AuthConfig = ReturnType<typeof loadAuthConfig>;

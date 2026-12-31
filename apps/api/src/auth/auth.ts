// Sign-in with Discord. Better Auth keeps its users and sessions in the "auth" schema.
import { betterAuth } from 'better-auth';
import pg from 'pg';
import type { AuthConfig } from './config.ts';

export function createPool(connectionString: string | undefined): pg.Pool {
  // Better Auth names its tables without a schema.
  return new pg.Pool({ connectionString, max: 10, options: '-c search_path=auth' });
}

export function createAuth(config: AuthConfig, pool: pg.Pool) {
  return betterAuth({
    database: pool,
    secret: config.secret,
    baseURL: config.url,
    trustedOrigins: [config.frontUrl],
    socialProviders: config.discord
      ? {
          discord: {
            ...config.discord,
            // The login is kept beside the display name, and both follow Discord on every sign-in.
            mapProfileToUser: (profile) => ({ username: profile.username }),
            overrideUserInfoOnSignIn: true,
          },
        }
      : {},
    user: { additionalFields: { username: { type: 'string', required: false } } },
    // Admins tell people apart by what Discord says about them, so users cannot rewrite it.
    disabledPaths: ['/update-user'],
    ...(config.cookieDomain && {
      advanced: { crossSubDomainCookies: { enabled: true, domain: config.cookieDomain } },
    }),
    // A failed sign-in ends on the site: the root of the API's domain is PostgREST, which cannot show it.
    onAPIError: { errorURL: config.frontUrl },
    telemetry: { enabled: false },
  });
}
